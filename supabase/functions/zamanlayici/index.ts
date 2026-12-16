// Femoria — zamanlayıcı (pg_cron birkaç dakikada bir çağırır; x-cron-secret ile korunur, JWT yok).
//   1) Yarım kalan ödemeler: iyzico'dan sonucu sorgular; ödenmediyse ayrılan stoğu geri ekler.
//   2) Kargo süresi: ödeme alındıktan SHIP_DAYS gün içinde gönderilmeyen sipariş iptal + iade
//      (bir gün önce satıcıya hatırlatma).
//   3) Otomatik onay: kargoya verildikten CONFIRM_DAYS gün sonra, alıcı sorun bildirmediyse ödeme
//      satıcıya aktarılır (iki gün önce alıcıya hatırlatma).
//   4) Ödeme hesabı hatırlatması: ürünü yayında, ödeme hesabı kapalı satıcıya bir kez (SQL: remind_payout_setup).
//   4b) Değerlendirme isteği: teslim edilen siparişin alıcısına bir kez "Siparişinizi değerlendirir misiniz?" (SQL: remind_review_prompts).
//   5) Web push: kuyruktaki bildirimleri abone cihazlara gönderir (VAPID_* yoksa atlanır; ortak kod _shared/push.ts;
//      anlık gönderim için ayrıca push-gonder işlevi vardır, bu adım 5 dakikalık güvence).
//   6) E-posta: bildirim kuyruğundaki iletileri gönderir (Resend); kullanıcının kategori tercihine uyar,
//      zorunlu (işlemsel) iletiler hariç; tek tıkla kapatma bağlantısı ve List-Unsubscribe başlığı ekler.
//   7) Ürün denetimi: 'incelemede' kalmış ürünleri (>2 dk) yapay zekâyla işler; 3 hatada ürün yönetici kuyruğuna düşer.
// Gizli değerler: ZAMANLAYICI_SECRET (zorunlu), SITE_URL, ADMIN_EMAIL, RESEND_API_KEY, MAIL_FROM,
//                 SHIP_DAYS (varsayılan 5), CONFIRM_DAYS (varsayılan 7) + iyzico anahtarları,
//                 VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (web push; yoksa push adımı atlanır).

import { createClient } from "jsr:@supabase/supabase-js@2";
import { json } from "../_shared/cors.ts";
import { secretEquals } from "../_shared/secure.ts";
import { iyzicoConfigured } from "../_shared/iyzico.ts";
import { approveOrder, finalizeCheckout, refundOrder, releaseCheckoutStock } from "../_shared/orders.ts";
import { mailConfigured, sendMail, type MailOpts } from "../_shared/mail.ts";
import { sendPendingPush } from "../_shared/push.ts";
import { vapidFromEnv } from "../_shared/webpush.ts";
import { makeUnsubToken, PREF_CATEGORIES, type PrefCategory } from "../_shared/unsub.ts";
import { moderationConfig, sweep as moderationSweep } from "../_shared/moderation.ts";

const SECRET = Deno.env.get("ZAMANLAYICI_SECRET") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/#.*$/, "");
const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL") ?? "";
const SHIP_DAYS = Math.max(1, Number(Deno.env.get("SHIP_DAYS") ?? "5"));
const CONFIRM_DAYS = Math.max(2, Number(Deno.env.get("CONFIRM_DAYS") ?? "7"));
const DAY = 864e5;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function title(o: Record<string, any>) {
  const { data } = await db.from("products").select("title").eq("id", o.product_id).maybeSingle();
  return data?.title ?? "Ürün";
}
const notify = (user: string | null, kind: string, subject: string, body: string, link: string | null) =>
  db.rpc("notify", { p_user: user, p_kind: kind, p_subject: subject, p_body: body, p_link: link });

// 1) Yarım kalan ödemeler (iyzico ödeme sayfası ~30 dk geçerli)
async function staleCheckouts(log: string[]) {
  const { data } = await db.from("checkouts").select("*").eq("status", "bekliyor").lt("created_at", ago(45 * 60e3)).limit(20);
  for (const co of data ?? []) {
    try {
      if (co.iyzico_token && iyzicoConfigured()) {
        const r = await finalizeCheckout(db, co);
        log.push(`ödeme ${co.id}: ${r.ok ? "ödendi" : "ödenmedi, stok geri eklendi"}`);
      } else {
        await db.from("checkouts").update({ status: "basarisiz", error: "Ödeme başlatılamadı" }).eq("id", co.id).eq("status", "bekliyor");
        await db.from("orders").update({ status: "iptal", payment_status: "basarisiz" }).eq("checkout_id", co.id).eq("payment_status", "bekliyor");
        await releaseCheckoutStock(db, co.id);
        log.push(`ödeme ${co.id}: başlatılamamış, stok geri eklendi`);
      }
    } catch (e) { log.push(`ödeme ${co.id}: HATA ${(e as Error).message}`); }
  }
}

// 1b) "Ödendi" işaretlenmiş ama siparişleri işlenmemiş ödemeler (işlem yarıda kalmış): kaldığı yerden tamamlanır
async function stuckPaidCheckouts(log: string[]) {
  const { data: pending } = await db.from("orders").select("checkout_id").eq("payment_status", "bekliyor")
    .not("checkout_id", "is", null).lt("created_at", ago(5 * 60e3)).limit(50);
  const ids = [...new Set((pending ?? []).map((o: Record<string, any>) => o.checkout_id as string))];
  if (!ids.length) return;
  const { data: cos } = await db.from("checkouts").select("*").in("id", ids).eq("status", "odendi").limit(20);
  for (const co of cos ?? []) {
    try { const r = await finalizeCheckout(db, co); log.push(`ödeme ${co.id}: yarım kalan işlem ${r.ok ? "tamamlandı" : "tamamlanamadı"}`); }
    catch (e) { log.push(`ödeme ${co.id}: HATA ${(e as Error).message}`); }
  }
}

// 2) Kargo süresi
async function shipDeadline(log: string[]) {
  const base = () => db.from("orders").select("*").eq("payment_status", "odendi").eq("payout_status", "bekliyor")
    .eq("status", "anlasildi").eq("shipping_status", "hazirlaniyor");
  const { data: remind } = await base().is("ship_reminded_at", null).lt("paid_at", ago((SHIP_DAYS - 1) * DAY)).limit(50);
  for (const o of remind ?? []) {
    const t = await title(o);
    await notify(o.seller_id, "kargo_hatirlatma", `Yarın son gün: ${t}`,
      `"${t}" siparişini ${o.delivery === "kargo" ? "kargoya verip takip numarasını girmeniz" : "teslime hazırlamanız"} gerekiyor. ` +
      `Ödeme alındıktan ${SHIP_DAYS} gün içinde gönderilmeyen siparişler iptal edilir ve ödeme alıcıya iade edilir.`, "/siparislerim?sekme=satislarim");
    await db.from("orders").update({ ship_reminded_at: new Date().toISOString() }).eq("id", o.id);
    log.push(`kargo hatırlatma ${o.id}`);
  }
  const { data: late } = await base().lt("paid_at", ago(SHIP_DAYS * DAY)).limit(20);
  for (const o of late ?? []) {
    try { await refundOrder(db, o, { by: "auto" }); log.push(`süre doldu, iade ${o.id}`); }
    catch (e) { log.push(`iade ${o.id}: HATA ${(e as Error).message}`); }
  }
}

// 3) Otomatik onay
async function autoConfirm(log: string[]) {
  const base = () => db.from("orders").select("*").eq("payment_status", "odendi").eq("payout_status", "bekliyor")
    .eq("status", "anlasildi").eq("shipping_status", "kargoda").or("dispute_status.is.null,dispute_status.eq.kapandi");
  const { data: remind } = await base().is("reminded_at", null).lt("shipped_at", ago((CONFIRM_DAYS - 2) * DAY)).limit(50);
  for (const o of remind ?? []) {
    const t = await title(o);
    await notify(o.buyer_id, "onay_hatirlatma", `Siparişinizi teslim aldınız mı? ${t}`,
      `"${t}" ürününü teslim aldıysanız "Teslim aldım" deyin. Bir sorun varsa "Sorun bildir"e dokunun. ` +
      `Bildirim yapılmazsa sipariş 2 gün sonra kendiliğinden onaylanır ve ödeme satıcıya aktarılır.`, "/siparislerim");
    await db.from("orders").update({ reminded_at: new Date().toISOString() }).eq("id", o.id);
    log.push(`onay hatırlatma ${o.id}`);
  }
  const { data: due } = await base().lt("shipped_at", ago(CONFIRM_DAYS * DAY)).limit(20);
  for (const o of due ?? []) {
    try { await approveOrder(db, o, { auto: true }); log.push(`otomatik onay ${o.id}`); }
    catch (e) { log.push(`onay ${o.id}: HATA ${(e as Error).message}`); }
  }
}

// 4) Ödeme hesabı hatırlatması (en fazla bir kez; ilk ürününü yayınlayalı 3 gün geçmiş satıcılar)
async function payoutNudge(log: string[]) {
  const { data, error } = await db.rpc("remind_payout_setup", { p_limit: 100 });
  if (error) throw new Error(error.message);
  if (Number(data) > 0) log.push(`ödeme hesabı hatırlatması: ${data}`);
}

// 4b) Değerlendirme isteği: son 14 günde teslim edilmiş, henüz yorumlanmamış siparişin alıcısına, sipariş başına EN FAZLA BİR kez
//     (SQL: remind_review_prompts; orders.review_prompted_at işaretlenir, tekrar hatırlatma yok).
async function reviewPrompts(log: string[]) {
  const { data, error } = await db.rpc("remind_review_prompts", { p_limit: 100 });
  if (error) throw new Error(error.message);
  if (Number(data) > 0) log.push(`değerlendirme isteği: ${data}`);
}

// 5) Web push (en geç 5 dakikada; anlık gönderimi push-gonder yapar). VAPID yoksa sessizce atlanır.
async function sendPushes(log: string[]) {
  const vapid = vapidFromEnv((k) => Deno.env.get(k));
  if (!vapid) return;
  log.push(...(await sendPendingPush(db, vapid)));
}

// 6) E-postalar
// Tür → kategori: SQL'deki notification_category() ile aynı olmalı
const categoryOf = (kind: string) =>
  ({ mesaj: "mesaj", teklif: "teklif", ozel_teklif: "teklif", fiyat_dustu: "fiyat", oneri: "oneri", takip_urun: "oneri", hos_geldin: "hesap", davet_katildi: "hesap", yonetici_sorun: "yonetim", degerlendirme_istegi: "siparis", yorum_yaniti: "siparis" } as Record<string, string>)[kind] ?? "siparis";
// Kullanıcı kapatsa da giden işlemsel/güvenlik iletileri: SQL'deki notification_mandatory() ile aynı
const MANDATORY = new Set(["iptal", "sorun", "odeme_hesabi", "ilan", "yonetici_sorun"]);
// Doğrulanmamış adrese gönderilmeyenler (başkası adına kayıt yapılıp spam gönderilmesin)
const NEEDS_VERIFIED = new Set(["hos_geldin", "oneri"]);
const FN_URL = `${Deno.env.get("SUPABASE_URL") ?? ""}/functions/v1/bildirim-tercih`;

async function mailOptions(n: Record<string, any>): Promise<MailOpts> {
  const cat = categoryOf(n.kind);
  const mandatory = MANDATORY.has(n.kind);
  const opts: MailOpts = { mandatory, commercial: cat === "oneri" };
  if (SITE_URL) opts.prefsUrl = `${SITE_URL}#/ayarlar?bolum=bildirim`;
  if (n.kind === "hos_geldin" && SITE_URL) {
    opts.actions = [{ label: "Alışverişe başla", url: `${SITE_URL}#/urunler` }, { label: "Mağazamı aç", url: `${SITE_URL}#/sat` }];
  }
  if (!mandatory && n.user_id && PREF_CATEGORIES.includes(cat as PrefCategory) && Deno.env.get("SUPABASE_URL")) {
    const t = await makeUnsubToken(SECRET, n.user_id, cat as PrefCategory);
    if (t) opts.unsubUrl = `${FN_URL}?t=${t}`;
  }
  return opts;
}

async function sendEmails(log: string[]) {
  if (!mailConfigured()) { log.push("e-posta: RESEND_API_KEY yok, gönderilmedi"); return; }
  // 3 günden eski gönderilmemiş bildirimler artık gönderilmez
  await db.from("notifications").update({ sent_at: new Date().toISOString(), error: "eskidi" }).is("sent_at", null).lt("created_at", ago(3 * DAY));
  const { data: list } = await db.from("notifications").select("*").is("sent_at", null).lt("attempts", 5).order("created_at").limit(120);
  let sent = 0; // doğrulama bekleyenler sırayı tıkamasın: 120 satır taranır, en fazla 40 gönderilir
  const userOf = new Map<string, { email: string | null; verified: boolean }>();
  const allowedOf = new Map<string, boolean>();
  for (const n of list ?? []) {
    if (sent >= 40) break;
    let to: string | null = null, skip: string | null = null;
    if (!n.user_id) {
      to = ADMIN_EMAIL || null;
      if (!to) skip = "ADMIN_EMAIL yok";
    } else {
      // Kategori tercihi gönderim anında yeniden denetlenir (kuyruğa girdikten sonra kapatmış olabilir)
      const key = `${n.user_id}:${n.kind}`;
      if (!allowedOf.has(key)) {
        const { data: ok, error } = await db.rpc("notification_email_allowed", { p_user: n.user_id, p_kind: n.kind });
        if (error) { // 0029 henüz uygulanmadıysa eski kural: yalnız ana anahtar
          const { data: prof } = await db.from("profiles").select("notifications_enabled").eq("id", n.user_id).maybeSingle();
          allowedOf.set(key, !(prof && prof.notifications_enabled === false) || MANDATORY.has(n.kind));
        } else allowedOf.set(key, ok === true);
      }
      if (!allowedOf.get(key)) skip = "kullanıcı kapattı";
      else {
        if (!userOf.has(n.user_id)) {
          const { data } = await db.auth.admin.getUserById(n.user_id);
          userOf.set(n.user_id, { email: data?.user?.email ?? null, verified: !!data?.user?.email_confirmed_at });
        }
        const u = userOf.get(n.user_id)!;
        to = u.email;
        if (!to) skip = "e-posta adresi yok";
        else if (NEEDS_VERIFIED.has(n.kind) && !u.verified) continue; // doğrulanınca gider; 3 gün içinde doğrulanmazsa eskir
      }
    }
    if (skip) { await db.from("notifications").update({ sent_at: new Date().toISOString(), error: skip }).eq("id", n.id); continue; }
    try {
      await sendMail(to!, n.subject, n.body, n.link && SITE_URL ? `${SITE_URL}#${n.link}` : SITE_URL || null, await mailOptions(n));
      await db.from("notifications").update({ sent_at: new Date().toISOString(), attempts: n.attempts + 1, error: null }).eq("id", n.id);
      log.push(`e-posta ${n.kind}`);
    } catch (e) {
      await db.from("notifications").update({ attempts: n.attempts + 1, error: String((e as Error).message).slice(0, 300) }).eq("id", n.id);
      log.push(`e-posta ${n.id}: HATA ${(e as Error).message}`);
    }
    sent++;
    await new Promise((r) => setTimeout(r, 600)); // Resend hız sınırı
  }
}

Deno.serve(async (req) => {
  if (!(await secretEquals(req.headers.get("x-cron-secret") ?? "", SECRET))) return json({ error: "Yetkisiz" }, 401);
  const log: string[] = [];
  const step = async (name: string, fn: (l: string[]) => Promise<void>) => {
    try { await fn(log); } catch (e) { log.push(`${name}: HATA ${(e as Error).message}`); }
  };
  await step("bakım", async (l) => {
    const { data: freed } = await db.rpc("release_stale_payout_claims");
    if (Number(freed) > 0) l.push(`takılı ödeme kilidi serbest bırakıldı: ${freed}`);
    await db.rpc("purge_rate_hits");
    await db.rpc("purge_old_notifications"); // 120 günden eski, gönderilmiş bildirimler (0029 yoksa sessizce atlanır)
    // Migration 40 ve öncesi bakım işlevleri (yoksa sessizce atlanır): kupon deneme kaydı + sızan rezerv, eski sayaç/hata satırları, reddedilen ürün fotoğrafları
    for (const fn of ["purge_coupon_attempts", "purge_product_views", "purge_old_client_errors", "purge_rejected_product_photos"]) {
      await db.rpc(fn).then(() => {}, () => {});
    }
  });
  if (iyzicoConfigured()) {
    await step("ödemeler", staleCheckouts);
    await step("yarım ödemeler", stuckPaidCheckouts);
    await step("kargo", shipDeadline);
    await step("onay", autoConfirm);
  } else {
    await step("ödemeler", staleCheckouts); // iyzico yoksa yalnız başlatılamamış ödemelerin stoğunu bırakır
  }
  await step("ödeme hesabı hatırlatma", payoutNudge);
  await step("değerlendirme isteği", reviewPrompts);
  await step("push", sendPushes);
  await step("ürün denetimi", (l) => moderationSweep(db, moderationConfig(), l));
  await step("e-posta", sendEmails);
  return json({ ok: true, log });
});
