// Ortak yardımcılar (api/urun.js ve api/sitemap.js). "_" ile başlayan dosya Vercel'de ayrı bir uç nokta olmaz.
// Yalnız HERKESE AÇIK Supabase uçları kullanılır (js/config.js'teki URL + publishable/anon anahtar; RLS korur).
// service_role anahtarı bu depoda ve bu fonksiyonlarda ASLA yer almaz.
import { SUPABASE_URL, SUPABASE_ANON_KEY, IMAGE_TRANSFORM } from "../js/config.js";

/** Paylaşım ve sitemap'te görünen kesin adres. Canlı alan adına geçince Vercel'de SITE_URL ortam değişkenini ayarlayın. */
export const SITE_URL = (process.env.SITE_URL || "https://femoriacom.vercel.app").replace(/\/+$/, "");
/** Canlıda arama motorlarına açılırken true yapın (docs/seo-yayin-listesi.md). Şimdilik sayfalara noindex eklenir. */
export const INDEXABLE = false;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** HTML özniteliği ve metin için kaçırma (kullanıcı kaynaklı her değer buradan geçer). */
export const esc = (v) => String(v ?? "").replace(/[&<>"'`]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[c]));

/** <script type="application/ld+json"> içine güvenle gömülecek JSON ("</script>" ve satır ayırıcıları kaçırılır). */
export const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** Tek satıra indir, kontrol karakterlerini at, uzunluğu sınırla. */
export const clip = (v, n) => {
  const t = String(v ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

export const formatTL = (n) => `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(Number(n) || 0)} TL`;

/** Herkese açık REST sorgusu. Hata (ağ, 4xx/5xx) fırlatır; çağıran 502/503 üretir. */
export async function rest(path, { headers = {}, signal } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json", ...headers },
    signal: signal || AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`supabase ${res.status}`);
  return res.json();
}

/** Depolama yolu ya da tam adres → paylaşıma uygun görsel adresi. Yalnız bu projenin Supabase adresi kabul edilir (başkasının adresi sızmaz). */
export function imageUrl(path, width = 1200) {
  const p = String(path || "");
  if (!p) return null;
  let url;
  if (/^https?:\/\//i.test(p)) {
    if (!p.startsWith(`${SUPABASE_URL}/storage/v1/object/public/`)) return null;
    url = p;
  } else {
    if (p.includes("..") || p.startsWith("/")) return null;
    url = `${SUPABASE_URL}/storage/v1/object/public/product-photos/${p.split("/").map(encodeURIComponent).join("/")}`;
  }
  if (IMAGE_TRANSFORM) url = `${url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/")}?width=${width}&quality=75`;
  return url;
}
export const FALLBACK_IMAGE = `${SITE_URL}/assets/icon-512.png`;

/** Tarayıcıyı anında SPA adresine yollayan, CSP uyumlu (satır içi betik/stil yok) küçük sayfa. Botlar yalnız <head> meta etiketlerini okur. */
export function page({ title, description, canonical, image, target, ogType = "website", jsonLd = null, status = 200 }) {
  const t = esc(clip(title, 90)), d = esc(clip(description, 200));
  const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">${INDEXABLE ? "" : '\n<meta name="robots" content="noindex, nofollow">'}
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:site_name" content="Femoria">
<meta property="og:locale" content="tr_TR">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(image || FALLBACK_IMAGE)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${esc(image || FALLBACK_IMAGE)}">
<meta http-equiv="refresh" content="0;url=${esc(target)}">${jsonLd ? `\n<script type="application/ld+json">${safeJson(jsonLd)}</script>` : ""}
</head>
<body>
<p>Femoria'ya yönlendiriliyorsunuz… <a href="${esc(target)}">Sayfayı açmak için tıklayın</a></p>
<noscript><p>Bu sayfa JavaScript gerektirir. <a href="${esc(target)}">Femoria'yı açın</a></p></noscript>
</body>
</html>
`;
  return { status, html };
}

export function send(res, { status = 200, html, type = "text/html; charset=utf-8", cache }) {
  res.statusCode = status;
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", cache);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(html);
}
export const CACHE_OK = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";
export const CACHE_MISS = "public, max-age=0, s-maxage=60";
export const CACHE_NONE = "no-store";
