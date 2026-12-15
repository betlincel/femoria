// /sitemap.xml (vercel.json rewrite → /api/sitemap). Ana sayfa + kategori sayfaları (/k/<slug>) + yayındaki ürünler (/p/<id>) + mağazalar (/m/<id>).
// En çok 5000 adres (sitemap sınırı 50.000; ilk sürümde yeterli). Önbellek: 1 saat (CDN), bayatken 1 gün.
import { FLAT_CATEGORIES } from "../js/categories-data.js";
import { SITE_URL, UUID_RE, esc, rest, send } from "./_lib.js";

const MAX_URLS = 5000, PAGE = 1000, MAX_STORES = 1000;

export async function buildSitemap() {
  const urls = [{ loc: `${SITE_URL}/`, pri: "1.0" }];
  for (const c of FLAT_CATEGORIES) urls.push({ loc: `${SITE_URL}/k/${c.slug}`, pri: c.parent ? "0.5" : "0.7" });

  // Yayındaki ürünler, yeniden eskiye (PostgREST satır üst sınırına takılmamak için 1000'er sayfa)
  const products = [];
  for (let from = 0; products.length < MAX_URLS; from += PAGE) {
    const rows = await rest(`products?status=eq.satista&select=id,seller_id,published_at,updated_at&order=published_at.desc.nullslast,id.asc&limit=${PAGE}&offset=${from}`);
    products.push(...rows.filter((r) => UUID_RE.test(r.id)));
    if (rows.length < PAGE) break;
  }
  const stores = [...new Set(products.map((p) => p.seller_id).filter((s) => UUID_RE.test(s)))].slice(0, MAX_STORES);
  for (const s of stores) urls.push({ loc: `${SITE_URL}/m/${s}`, pri: "0.6" });
  for (const p of products) {
    if (urls.length >= MAX_URLS) break;
    urls.push({ loc: `${SITE_URL}/p/${p.id}`, pri: "0.8", lastmod: (p.updated_at || p.published_at || "").slice(0, 10) });
  }
  const body = urls.map((u) => `<url><loc>${esc(u.loc)}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(u.lastmod || "") ? `<lastmod>${u.lastmod}</lastmod>` : ""}<priority>${u.pri}</priority></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.setHeader("Allow", "GET, HEAD"); return send(res, { status: 405, html: "Method Not Allowed", type: "text/plain; charset=utf-8", cache: "no-store" }); }
  try {
    const xml = await buildSitemap();
    return send(res, { html: req.method === "HEAD" ? "" : xml, type: "application/xml; charset=utf-8", cache: "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400" });
  } catch {
    // Eksik sitemap Search Console'a yanlış sinyal verir: hata dön, önbelleğe alma
    return send(res, { status: 503, html: "Sitemap şu an üretilemiyor.", type: "text/plain; charset=utf-8", cache: "no-store" });
  }
}
