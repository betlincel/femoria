// Femoria — e-postadan tek tıkla bildirim kategorisini kapat.
//   Dağıtım: supabase functions deploy bildirim-tercih --no-verify-jwt   (e-postadan oturumsuz çağrılır)
//   GET  ?t=<jeton>          → kategoriyi kapatır, onay sayfası döner (Supabase varsayılan alan adında sayfa
//                              metin olarak görünür; bu yüzden orada SITE_URL'e yönlendirilir)
//   POST ?t=<jeton>          → RFC 8058 "List-Unsubscribe-Post" tek tıkla çıkış (posta istemcisi çağırır), 200 döner
//   POST (form) t, act=geri  → yanlışlıkla kapatıldıysa yeniden açar ('oneri' hariç: ticari ileti rızası yalnız Ayarlar'dan)
// Jeton: HMAC-SHA256 (_shared/unsub.ts; anahtar ZAMANLAYICI_SECRET'tan türetilir, yeni gizli değer yok).
// Güvenlik: geçersiz / süresi dolmuş / sahte jeton ve silinmiş kullanıcı aynı yanıtı verir (numaralandırma yok);
//           IP ve kullanıcı başına hız sınırı; sayfada inline script yok, CSP: default-src 'none'.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { verifyUnsubToken, type PrefCategory } from "../_shared/unsub.ts";

const SECRET = Deno.env.get("ZAMANLAYICI_SECRET") ?? "";
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/#.*$/, "");
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const LABEL: Record<PrefCategory, string> = {
  siparis: "sipariş, ödeme ve kargo", mesaj: "yeni mesaj", teklif: "teklif", fiyat: "fiyat düşüşü", oneri: "öneri ve bülten",
};
const GENERIC_ERR = "Bu bağlantı geçersiz ya da süresi dolmuş. E-posta tercihlerinizi Femoria'daki Ayarlar > Bildirimler bölümünden değiştirebilirsiniz.";

const CSS = `
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6EEF1;color:#23191D;font:16px/1.55 Arial,Helvetica,sans-serif}
main{box-sizing:border-box;width:100%;max-width:480px;margin:16px;padding:28px 24px;background:#fff;border:1px solid #EAE3E6;border-radius:18px}
.logo{font:bold 30px Georgia,'Times New Roman',serif;letter-spacing:-.5px;color:#6E1E39;margin:0 0 14px}
h1{font-size:20px;line-height:1.3;margin:0 0 10px}p{margin:0 0 16px}
a.b,button{display:inline-block;box-sizing:border-box;min-height:46px;padding:12px 24px;border-radius:999px;font:bold 16px Arial,sans-serif;text-decoration:none;cursor:pointer}
a.b{background:#6E1E39;color:#fff;border:2px solid #6E1E39}button{background:#fff;color:#6E1E39;border:2px solid #6E1E39}
.row{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}form{margin:0}
@media (prefers-color-scheme:dark){body{background:#171114;color:#F2E9EC}main{background:#221A1E;border-color:#3A2D33}.logo{color:#E7A8BF}a.b{background:#E7A8BF;border-color:#E7A8BF;color:#3A0F20}button{background:transparent;color:#E7A8BF;border-color:#E7A8BF}}
`;
const enc = new TextEncoder();
const cssHash = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(CSS)))));
const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": `default-src 'none'; style-src 'sha256-${cssHash}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function page(title: string, text: string, extra = "", status = 200) {
  const home = SITE_URL ? `<a class="b" href="${esc(SITE_URL)}">Femoria'ya git</a>` : "";
  return new Response(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · Femoria</title><style>${CSS}</style></head>
<body><main><p class="logo">femoria</p><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row">${extra}${home}</div></main></body></html>`, { status, headers: HEADERS });
}

/** Varsayılan *.supabase.co alanında Supabase HTML'i metin olarak sunar: orada siteye yönlendiririz. */
function viaSite(req: Request, state: string, cat?: string) {
  if (!SITE_URL || !new URL(req.url).hostname.endsWith(".supabase.co")) return null;
  const q = `tercih=${state}${cat ? `&k=${cat}` : ""}`;
  return new Response(null, { status: 303, headers: { Location: `${SITE_URL}#/bildirimler?${q}`, "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } });
}

async function limited(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "bilinmiyor";
  const { data } = await db.rpc("rate_hit", { p_key: `ip:${ip}`, p_mode: "bildirim-tercih", p_per_min: 20, p_per_hour: 120 });
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "POST") return new Response("Yöntem desteklenmiyor", { status: 405 });
  const url = new URL(req.url);
  let token = url.searchParams.get("t") ?? "";
  let undo = false;
  if (req.method === "POST") {
    // Form (geri aç) ya da posta istemcisinin tek tıkla çağrısı (gövde: List-Unsubscribe=One-Click)
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("application/x-www-form-urlencoded")) {
      const f = new URLSearchParams((await req.text()).slice(0, 2000));
      token = f.get("t") || token;
      undo = f.get("act") === "geri";
    }
  }

  if (await limited(req)) return new Response("Çok fazla istek. Lütfen biraz sonra deneyin.", { status: 429, headers: { "Retry-After": "60" } });

  const claims = await verifyUnsubToken(SECRET, token);
  const oneClick = req.method === "POST" && !undo;
  if (!claims) {
    if (oneClick) return new Response(GENERIC_ERR, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    return viaSite(req, "hata") ?? page("Bağlantı geçerli değil", GENERIC_ERR, "", 400);
  }
  if (undo && claims.cat === "oneri") return page("Bunu buradan yapamıyoruz", "Öneri e-postalarına yeniden izin vermek için Femoria'da Ayarlar > Bildirimler bölümünü kullanın.", "", 400);

  const { data: over } = await db.rpc("rate_hit", { p_key: `u:${claims.userId}`, p_mode: "bildirim-tercih", p_per_min: 5, p_per_hour: 30 });
  if (over === true) return new Response("Çok fazla istek. Lütfen biraz sonra deneyin.", { status: 429, headers: { "Retry-After": "60" } });

  const { error } = await db.rpc("set_notification_pref", { p_user: claims.userId, p_cat: claims.cat, p_value: undo });
  if (error) {
    console.error("bildirim-tercih:", error.message);
    if (oneClick) return new Response("Şu an kaydedemedik.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    return viaSite(req, "hata") ?? page("Kaydedemedik", "Şu an tercihinizi kaydedemedik. Lütfen biraz sonra tekrar deneyin ya da Femoria'da Ayarlar > Bildirimler bölümünü kullanın.", "", 500);
  }
  if (oneClick) return new Response("ok", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (undo) return page("Yeniden açtık", `${LABEL[claims.cat][0].toLocaleUpperCase("tr-TR")}${LABEL[claims.cat].slice(1)} e-postalarını yeniden göndereceğiz.`);
  const back = claims.cat === "oneri" ? "" :
    `<form method="post"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="act" value="geri"><button type="submit">Yanlışlıkla mı? Yeniden aç</button></form>`;
  return viaSite(req, "kapandi", claims.cat) ??
    page("Tamam, kapattık", `Artık ${LABEL[claims.cat]} e-postası göndermeyeceğiz. Tercihlerinizi dilediğiniz zaman Femoria'daki Ayarlar > Bildirimler bölümünden değiştirebilirsiniz.`, back);
});
