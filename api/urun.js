// Paylaşım önizlemesi (Open Graph) sunucusu. Site "#/" yönlendiricisi kullandığı için WhatsApp / Facebook botları ürün başına
// meta okuyamaz; paylaşım adresleri bu fonksiyona yönlenir (vercel.json rewrites):
//   /p/<uuid>   → ürün        (başlık, açıklama, fiyat, ilk fotoğraf + JSON-LD Product)
//   /m/<uuid>   → mağaza      (satıcı adı, tanıtım, avatar / ilk ürün fotoğrafı)
//   /k/<slug>   → kategori    (ad + açıklama)
// Tarayıcıya aynı yanıt meta refresh ile anında /#/urun/<id> (…) adresini açtırır.
// Güvenlik: id/slug katı biçim denetimi, her değer HTML-kaçırılır, yalnız YAYINDAKİ ("satista") ürünler (RLS de zorlar),
// yalnız herkese açık anon uçları, kısa s-maxage önbelleği.
import { FLAT_CATEGORIES } from "../js/categories-data.js";
import { SITE_URL, UUID_RE, SLUG_RE, clip, formatTL, rest, imageUrl, page, send, CACHE_OK, CACHE_MISS, CACHE_NONE } from "./_lib.js";

const GENERIC = { title: "Femoria — mahallenin el emeği pazarı", description: "Evde üretim yapan kadınların el emeği ürünlerini mahallesindeki insanlarla buluşturan pazar yeri." };
const notFound = (target, what) => page({ title: `${what} bulunamadı · Femoria`, description: GENERIC.description, canonical: `${SITE_URL}/`, target, status: 404 });
const where = (p) => [p.district, p.city].filter(Boolean).join(", ");

export async function buildProduct(id) {
  if (!UUID_RE.test(id)) return { ...notFound("/#/urunler", "Ürün"), cache: CACHE_MISS };
  const rows = await rest(`products?id=eq.${id}&status=eq.satista&select=id,title,description,price,category,photos,seller_id,city,district,stock&limit=1`);
  const p = rows?.[0];
  if (!p) return { ...notFound("/#/urunler", "Ürün"), cache: CACHE_MISS };
  const seller = await rest(`public_profiles?id=eq.${encodeURIComponent(p.seller_id)}&select=full_name&limit=1`).then((r) => r?.[0]).catch(() => null);
  const price = formatTL(p.price);
  const parts = [`${price}`, where(p), clip(p.description, 140)].filter(Boolean);
  const photos = (Array.isArray(p.photos) ? p.photos : []).map((x) => imageUrl(x)).filter(Boolean);
  const canonical = `${SITE_URL}/p/${id}`;
  const inStock = p.stock == null || Number(p.stock) > 0;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product",
    name: clip(p.title, 120), description: clip(p.description || p.title, 500), sku: id, url: canonical,
    ...(photos.length ? { image: photos } : {}),
    offers: {
      "@type": "Offer", url: canonical, price: Number(p.price) || 0, priceCurrency: "TRY",
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      ...(seller?.full_name ? { seller: { "@type": "Person", name: clip(seller.full_name, 80) } } : {}),
    },
  };
  const out = page({
    title: `${clip(p.title, 70)} · ${price} | Femoria`, description: parts.join(" · "), canonical, image: photos[0],
    target: `/#/urun/${id}`, ogType: "product", jsonLd,
  });
  return { ...out, cache: CACHE_OK };
}

export async function buildStore(id) {
  if (!UUID_RE.test(id)) return { ...notFound("/#/urunler", "Mağaza"), cache: CACHE_MISS };
  const [prof, prods] = await Promise.all([
    rest(`public_profiles?id=eq.${id}&select=id,full_name,avatar_url,bio&limit=1`),
    rest(`products?seller_id=eq.${id}&status=eq.satista&select=title,photos,city,district&order=published_at.desc&limit=3`),
  ]);
  const s = prof?.[0];
  if (!s) return { ...notFound("/#/urunler", "Mağaza"), cache: CACHE_MISS };
  const name = clip(s.full_name || "Komşu", 60);
  const desc = clip(s.bio, 160) || (prods?.length ? `${name} mağazasında: ${prods.map((x) => clip(x.title, 40)).join(", ")}` : `${name} Femoria'da el emeği ürünler satıyor.`);
  const image = imageUrl(s.avatar_url, 600) || imageUrl(prods?.[0]?.photos?.[0]);
  const out = page({ title: `${name} · Femoria mağazası`, description: desc, canonical: `${SITE_URL}/m/${id}`, image, target: `/#/magaza/${id}`, ogType: "profile" });
  return { ...out, cache: CACHE_OK };
}

export function buildCategory(slug) {
  const c = SLUG_RE.test(slug) ? FLAT_CATEGORIES.find((x) => x.slug === slug) : null;
  if (!c) return { ...notFound("/#/urunler", "Kategori"), cache: CACHE_MISS };
  const out = page({
    title: `${c.name} · el emeği ürünler | Femoria`, description: `${c.name} kategorisinde mahallenizdeki kadın üreticilerin el emeği ürünlerini keşfedin.`,
    canonical: `${SITE_URL}/k/${slug}`, target: `/#/urunler?kategori=${slug}`,
  });
  return { ...out, cache: CACHE_OK };
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.setHeader("Allow", "GET, HEAD"); return send(res, { status: 405, html: "Method Not Allowed", type: "text/plain; charset=utf-8", cache: CACHE_NONE }); }
  const q = req.query || Object.fromEntries(new URL(req.url, "http://x").searchParams);
  const t = String(q.t || ""), id = String(q.id || "");
  try {
    const r = t === "m" ? await buildStore(id) : t === "k" ? buildCategory(id) : await buildProduct(id);
    return send(res, { status: r.status, html: req.method === "HEAD" ? "" : r.html, cache: r.cache });
  } catch (e) {
    // Supabase'e ulaşılamadı: genel Femoria önizlemesi, önbelleğe girmez (bot sonra yeniden dener)
    const g = page({ ...GENERIC, canonical: `${SITE_URL}/`, target: "/#/", status: 502 });
    return send(res, { status: 502, html: g.html, cache: CACHE_NONE });
  }
}
