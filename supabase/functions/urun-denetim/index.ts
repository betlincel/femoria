// Femoria — ürün denetimi (Supabase Edge Function, Deno)
//
// POST /functions/v1/urun-denetim   { product_id }   (giriş yapmış satıcı; verify_jwt = true)
//   -> { status, moderation_status, reason?, pending? }
//
// Satıcı ürünü yayınladıktan hemen sonra istemci bu işlevi çağırır (anlık sonuç için). Çağıran, ürünün KENDİ
// satıcısı olmalıdır. İşlev ürünü kilitler (aynı ürün iki kez işlenmez), metni + en çok 4 fotoğrafı Gemini'ye
// verir, kararı doğrular ve moderate_apply ile uygular:
//    uygun → 'satista' (vitrinde) · uygunsuz → 'reddedildi' (sade neden) · emin_degil / hata → yönetici kuyruğu.
// Yanıtta yapay zekânın iç notları (işaretler, model) YOKTUR.
// İşlem sonuçlanmazsa ürün 'incelemede' kalır; zamanlayici işlevi 2 dakika sonra yeniden dener (3 hata = elle inceleme).
//
// Gizli değerler (supabase secrets set ...):
//   GEMINI_API_KEY            — zorunlu değil: yoksa tüm ürünler yönetici kuyruğuna düşer (elle onay)
//   GEMINI_MODEL              — ayse-abla ile ortak model adı (varsayılan gemini-3.8-flash)
//   GEMINI_MODERATION_MODEL   — isteğe bağlı: yalnız denetim için ayrı model
//   GEMINI_THINKING_LEVEL     — isteğe bağlı
//   URUN_DENETIM_SAATLIK      — isteğe bağlı: kullanıcı başına saatte en çok istek (varsayılan 30)
//   MODERATION_MAX_PHOTO_BYTES, MODERATION_MAX_PHOTOS, MODERATION_TIMEOUT_MS — isteğe bağlı sınırlar
// SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY platform tarafından verilir.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { json, withCors } from "../_shared/cors.ts";
import { moderationConfig, processProduct } from "../_shared/moderation.ts";

const HOURLY = Math.max(5, Number(Deno.env.get("URUN_DENETIM_SAATLIK") ?? "30"));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Satıcıya dönen sade durum (iç alanlar dönmez)
// deno-lint-ignore no-explicit-any
const publicState = (p: any, pending = false) => ({
  status: p.status, moderation_status: p.moderation_status,
  ...(p.status === "reddedildi" && p.moderation_reason ? { reason: p.moderation_reason } : {}),
  ...(pending ? { pending: true } : {}),
});

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") return json({ error: "Yalnız POST" }, 405);
  if (Number(req.headers.get("content-length") ?? 0) > 4096) return json({ error: "İstek çok büyük" }, 413);

  // Kimlik: JWT imzası ağ geçidinde doğrulanır; kullanıcı kimliği yine de sunucuda çözülür (anon anahtarı geçmesin)
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } };
  const user = auth?.user;
  if (!user) return json({ error: "Giriş yapmanız gerekiyor" }, 401);

  let id = "";
  try { id = String((await req.json())?.product_id ?? ""); } catch { /* aşağıda reddedilir */ }
  if (!UUID.test(id)) return json({ error: "Geçersiz ürün" }, 400);

  const { data: prod } = await db.from("products")
    .select("id,seller_id,status,moderation_status,moderation_reason").eq("id", id).maybeSingle();
  if (!prod || prod.seller_id !== user.id) return json({ error: "Ürün bulunamadı" }, 404);   // başkasının ürünü: varlığı da sızmaz
  if (prod.status !== "incelemede" || prod.moderation_status !== "beklemede") return json(publicState(prod));

  // Hız sınırı (maliyet kötüye kullanımına karşı): dakikada 6, saatte HOURLY
  try {
    const { data: limited } = await db.rpc("rate_hit", { p_key: `u:${user.id}`, p_mode: "urun_denetim", p_per_min: 6, p_per_hour: HOURLY });
    if (limited === true) return json({ ...publicState(prod, true), error: "Çok sık istek. Ürününüz sırada, sonucu bildirimle haber veririz." }, 429);
  } catch { /* sayaç yoksa devam; yine de claim kilidi çift işlemi önler */ }

  const out = await processProduct(db, id, moderationConfig());
  const { data: now } = await db.from("products").select("status,moderation_status,moderation_reason").eq("id", id).maybeSingle();
  return json(publicState(now ?? prod, !out.claimed || now?.status === "incelemede"));
}));
