// Bildirim kuyruğundan Web Push gönderir (zamanlayici adımı + push-gonder işlevi ortak kullanır).
// Kural özeti:
//   • Yalnız push_sent_at boş, user_id dolu, 1 saatten yeni bildirimler; satır önce "sahiplenilir" (çift gönderim yok).
//   • Tercih: SQL notification_push_allowed() (e-postadaki kategori tercihleri; zorunlu türler her zaman).
//   • Gizlilik: mesaj bildirimlerinde metin YOK ("X size yeni bir mesaj gönderdi"), kilit ekranında içerik görünmez.
//   • Aynı sohbet için 2 dakikada en çok 1 push. Aynı etiketli (tag/Topic) bildirimler cihazda birleşir.
//   • 404/410 → abonelik silinir; geçici hata → fail_count+1, 5 ardışık hatada silinir.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { b64uEncode, sendWebPush, type Vapid } from "./webpush.ts";

type Notif = { id: string; user_id: string; kind: string; subject: string; body: string; link: string | null; created_at: string };
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; fail_count: number };

const MAX_AGE_MS = 60 * 60e3;       // 1 saatten eski bildirim için push anlamsız
const MESSAGE_GAP_MS = 2 * 60e3;    // aynı sohbet için en az 2 dakika arayla
const MAX_FAILS = 5;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

/** Yalnız site içi yol: "/urun/ID"; "//", şema ve satır sonu reddedilir (istemci sw.js de aynı kuralı uygular). */
export const safePath = (l: unknown): string | null =>
  typeof l === "string" && l.length <= 200 && /^\/[\w\-/?=&%.]*$/.test(l) && !l.startsWith("//") ? l : null;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export function buildPayload(n: Pick<Notif, "kind" | "subject" | "body" | "link">) {
  const link = safePath(n.link);
  const isMsg = n.kind === "mesaj";
  const tag = isMsg && link ? `m${link.replace(/[^\w-]/g, "-")}` : link ? `n${link.replace(/[^\w-]/g, "-")}` : `k-${n.kind}`;
  return {
    title: clip(n.subject, 90),
    body: isMsg ? "Okumak için dokunun." : clip(n.body.replace(/\s+/g, " ").trim(), 120),
    link,
    tag: tag.slice(0, 60),
    kind: n.kind,
  };
}

async function topicOf(tag: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tag));
  return b64uEncode(h).slice(0, 32);
}

/** Beklemedeki bildirimleri gönderir. onlyId verilirse yalnız o bildirim (tetikleyiciden anlık çağrı). */
export async function sendPendingPush(
  db: SupabaseClient, vapid: Vapid, opts: { onlyId?: string; limit?: number; budgetMs?: number } = {},
): Promise<string[]> {
  const log: string[] = [];
  const started = Date.now();
  const budget = opts.budgetMs ?? 45_000;
  const mark = (id: string, note: string, extra: Record<string, unknown> = {}) =>
    db.from("notifications").update({ push_sent_at: new Date().toISOString(), push_note: note, ...extra }).eq("id", id);

  // Eskiyenler ve yöneticiye giden (kullanıcısız) kayıtlar push için kapatılır
  await db.from("notifications").update({ push_sent_at: new Date().toISOString(), push_note: "eskidi" }).is("push_sent_at", null).lt("created_at", ago(MAX_AGE_MS));
  await db.from("notifications").update({ push_sent_at: new Date().toISOString(), push_note: "kullanıcısız" }).is("push_sent_at", null).is("user_id", null);

  let q = db.from("notifications").select("id,user_id,kind,subject,body,link,created_at")
    .is("push_sent_at", null).not("user_id", "is", null).order("created_at").limit(Math.min(opts.limit ?? 60, 100));
  if (opts.onlyId) q = q.eq("id", opts.onlyId);
  const { data: list, error } = await q;
  if (error) throw new Error(error.message);
  const items = (list ?? []) as Notif[];
  if (!items.length) return log;

  const userIds = [...new Set(items.map((n) => n.user_id))];
  const { data: subRows } = await db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth,fail_count").in("user_id", userIds);
  const subsOf = new Map<string, Sub[]>();
  for (const s of (subRows ?? []) as Sub[]) subsOf.set(s.user_id, [...(subsOf.get(s.user_id) ?? []), s]);
  const allowed = new Map<string, boolean>();
  let sent = 0, skipped = 0;

  for (const n of items) {
    if (Date.now() - started > budget) { log.push("push: süre doldu, kalanlar sonraki turda"); break; }
    const subs = subsOf.get(n.user_id) ?? [];
    if (!subs.length) { await mark(n.id, "abonelik yok", {}); skipped++; continue; }

    // Satırı sahiplen: eşzamanlı iki çağrı (cron + anlık) aynı bildirimi iki kez göndermesin
    const { data: claimed } = await db.from("notifications").update({ push_sent_at: new Date().toISOString(), push_note: "gonderiliyor" })
      .eq("id", n.id).is("push_sent_at", null).select("id");
    if (!claimed?.length) continue;

    const key = `${n.user_id}:${n.kind}`;
    if (!allowed.has(key)) {
      const { data: ok, error: e } = await db.rpc("notification_push_allowed", { p_user: n.user_id, p_kind: n.kind });
      allowed.set(key, !e && ok === true);
    }
    if (!allowed.get(key)) { await db.from("notifications").update({ push_note: "kullanıcı kapattı" }).eq("id", n.id); skipped++; continue; }

    if (n.kind === "mesaj" && n.link) {
      const { data: recent } = await db.from("notifications").select("id").eq("user_id", n.user_id).eq("link", n.link)
        .eq("push_note", "gonderildi").gt("push_sent_at", ago(MESSAGE_GAP_MS)).limit(1);
      if (recent?.length) { await db.from("notifications").update({ push_note: "sınır" }).eq("id", n.id); skipped++; continue; }
    }

    const payload = buildPayload(n);
    const topic = await topicOf(payload.tag);
    const results = await Promise.all(subs.map(async (s) => ({
      s, r: await sendWebPush(s, payload, vapid, { ttl: n.kind === "mesaj" ? 3600 : 4 * 3600, urgency: "normal", topic }),
    })));
    let okCount = 0, temp = 0;
    for (const { s, r } of results) {
      if (r.ok) { okCount++; await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq("id", s.id); }
      else if (r.gone || s.fail_count + 1 >= MAX_FAILS) { await db.from("push_subscriptions").delete().eq("id", s.id); log.push(`push: abonelik silindi (${r.status || r.error || "hata"})`); }
      else { temp++; await db.from("push_subscriptions").update({ fail_count: s.fail_count + 1 }).eq("id", s.id); }
    }
    if (okCount) { await db.from("notifications").update({ push_note: "gonderildi" }).eq("id", n.id); sent++; }
    else if (temp) { await db.from("notifications").update({ push_sent_at: null, push_note: "yeniden denenecek" }).eq("id", n.id); } // geçici hata: sonraki turda (1 saate kadar)
    else await db.from("notifications").update({ push_note: "gönderilemedi" }).eq("id", n.id);
  }
  if (sent || skipped) log.push(`push: ${sent} gönderildi, ${skipped} atlandı`);
  return log;
}
