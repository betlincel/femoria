// Femoria — Web Push gönderici.
//   Dağıtım: supabase functions deploy push-gonder --no-verify-jwt   (pg_cron / veritabanı tetikleyicisi çağırır, JWT yok)
//   Kimlik: x-cron-secret başlığı = ZAMANLAYICI_SECRET (zamanlayici ile aynı değer; yeni gizli değer yok).
//   POST {}                         → bekleyen bildirimlerin push'unu gönderir
//   POST { "notification_id": "…" } → yalnız o bildirim (anlık tetikleyici: supabase/cron/push-anlik.sql)
//   zamanlayici işlevi de her 5 dakikada aynı işi yapar; bu işlev anlık gönderim içindir.
// Gizli değerler: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, ZAMANLAYICI_SECRET (değerler repoya yazılmaz).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { json } from "../_shared/cors.ts";
import { secretEquals } from "../_shared/secure.ts";
import { sendPendingPush } from "../_shared/push.ts";
import { vapidFromEnv } from "../_shared/webpush.ts";

const SECRET = Deno.env.get("ZAMANLAYICI_SECRET") ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Yalnız POST" }, 405);
  if (!(await secretEquals(req.headers.get("x-cron-secret") ?? "", SECRET))) return json({ error: "Yetkisiz" }, 401);
  const vapid = vapidFromEnv((k) => Deno.env.get(k));
  if (!vapid) return json({ ok: false, error: "VAPID anahtarları tanımlı değil" }, 503);
  let onlyId: string | undefined;
  try {
    const b = await req.json();
    if (b?.notification_id !== undefined) {
      if (typeof b.notification_id !== "string" || !UUID.test(b.notification_id)) return json({ error: "Geçersiz bildirim" }, 400);
      onlyId = b.notification_id;
    }
  } catch { /* gövde yok: tüm kuyruk */ }
  try {
    const log = await sendPendingPush(db, vapid, { onlyId });
    return json({ ok: true, log });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message).slice(0, 200) }, 500);
  }
});
