// Keşif yardımcıları: sepet, favoriler, arama, siparişler ve mağaza sayfalarında "sitede kal" önerileri.
// Her sorgu hata verirse (ya da sütun/migration yoksa) boş dizi / boş nesne döner; sayfalar bunları
// ilk boyamadan sonra, arka planda ister.
import { supabase, isConfigured } from "./supabase.js";
import { h } from "./ui.js";
import { listProducts, getProductsByIds, recentProducts } from "./api.js";
import { recentIds } from "./recent.js";
import { LS } from "./store.js";
import { FLAT_CATEGORIES, TAXONOMY } from "./categories-data.js";
import { productRow } from "./components.js";

const safe = (p, fallback) => Promise.resolve(p).catch(() => fallback);
const uniq = (rows, exclude = []) => {
  const seen = new Set(exclude);
  return (rows || []).filter((r) => r && r.id && !seen.has(r.id) && seen.add(r.id));
};
const forSale = (p) => p && (!p.status || p.status === "satista") && !(p.stock != null && Number(p.stock) <= 0);

// ---------- Sorgular ----------

/** Son gezilen ürünler (bu cihazda tutulan kimliklerden) */
export const recentlyViewed = (exclude = [], limit = 12) =>
  safe(recentProducts(recentIds()), []).then((rows) => uniq(rows.filter(forSale), exclude).slice(0, limit));

/** Yeni eklenenler */
export const newest = (exclude = [], limit = 12) =>
  safe(listProducts({ sort: "yeni", limit: limit + exclude.length }).then((r) => r.rows), []).then((rows) => uniq(rows.filter(forSale), exclude).slice(0, limit));

/** Kategorilere göre öne çıkanlar (kategori yoksa genel en çok önerilenler) */
export async function byCategories(categories = [], exclude = [], limit = 12) {
  const cats = [...new Set(categories.filter(Boolean))].slice(0, 6);
  const base = { sort: "onerilen", limit: limit + exclude.length + 4 };
  let rows = cats.length ? await safe(listProducts({ ...base, category: cats }).then((r) => r.rows), []) : [];
  if (rows.length < 6) rows = [...rows, ...(await safe(listProducts(base).then((r) => r.rows), []))];
  return uniq(rows.filter(forSale), exclude).slice(0, limit);
}

/** Verilen satıcıların satıştaki ürünleri */
export async function bySellers(sellerIds = [], exclude = [], limit = 12) {
  const ids = [...new Set(sellerIds.filter(Boolean))].slice(0, 6);
  if (!isConfigured || !ids.length) return [];
  const rows = await safe(supabase.from("products").select("*").in("seller_id", ids).eq("status", "satista")
    .order("published_at", { ascending: false }).limit(limit + exclude.length + 6).then(({ data, error }) => { if (error) throw error; return data || []; }), []);
  return uniq(rows.filter(forSale), exclude).slice(0, limit);
}

/** Mağaza sayfası için: ürün kimliği → satış adedi (migration yoksa boş nesne) */
export async function sellerSoldCounts(sellerId) {
  if (!isConfigured || !sellerId) return {};
  const rows = await safe(supabase.from("products").select("id,sold_count").eq("seller_id", sellerId).eq("status", "satista")
    .then(({ data, error }) => { if (error) throw error; return data || []; }), []);
  return Object.fromEntries(rows.map((r) => [r.id, Number(r.sold_count) || 0]));
}

/** Fiyatı düşen ürünler için gerekli sütunlar kurulu mu? */
let dropProbe = null;
export const hasPriceDrops = () => (dropProbe ??= isConfigured
  ? safe(supabase.from("products").select("old_price,price_dropped_at").limit(1).then(({ error }) => !error), false)
  : Promise.resolve(false));

/** Son 30 günde fiyatı düşmüş ürün mü? (sütunlar yoksa her zaman false) */
export const isPriceDropped = (p) => {
  if (!p || p.old_price == null || !p.price_dropped_at) return false;
  const days = (Date.now() - new Date(p.price_dropped_at).getTime()) / 864e5;
  return Number(p.old_price) > Number(p.price) && days >= 0 && days <= 30;
};

/** Fiyatı düşenler (en son düşen önce). Süzgeçler: kategori, konum, arama, fiyat, teslimat. */
export async function priceDropped({ category = [], city = null, district = null, q = "", priceMin = null, priceMax = null, delivery = null, limit = 48, offset = 0 } = {}) {
  if (!isConfigured || !(await hasPriceDrops())) return { rows: [], hasMore: false };
  try {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    let query = supabase.from("products").select("*").eq("status", "satista").not("old_price", "is", null).gte("price_dropped_at", since);
    const cats = [].concat(category || []).filter(Boolean);
    if (cats.length) query = query.in("category", cats);
    if (city) query = query.ilike("city", city.replace(/[\\%_]/g, (c) => "\\" + c));
    if (district) query = query.ilike("district", district.replace(/[\\%_]/g, (c) => "\\" + c));
    for (const w of String(q || "").trim().split(/\s+/).filter((x) => x.length > 1).slice(0, 4)) {
      const clean = w.replace(/[,()"\\%_*:]/g, "");
      if (clean.length > 1) query = query.or(`title.ilike.%${clean}%,description.ilike.%${clean}%`);
    }
    if (priceMin != null && priceMin !== "") query = query.gte("price", Number(priceMin));
    if (priceMax != null && priceMax !== "") query = query.lte("price", Number(priceMax));
    if (delivery === "kargo") query = query.in("delivery", ["kargo", "ikisi"]);
    if (delivery === "elden") query = query.in("delivery", ["elden", "ikisi"]);
    const { data, error } = await query.order("price_dropped_at", { ascending: false }).range(offset, offset + limit);
    if (error) throw error;
    const rows = (data || []).filter((p) => Number(p.old_price) > Number(p.price));
    return { rows: rows.slice(0, limit), hasMore: (data || []).length > limit };
  } catch {
    return { rows: [], hasMore: false };
  }
}

/** Ürün kimliklerinin güncel hali (hata olursa boş) */
export const liveProducts = (ids) => (isConfigured && ids?.length ? safe(getProductsByIds(ids), []) : Promise.resolve([]));

// ---------- Arama: geçmiş, popüler, yazım benzeri ----------
export const POPULAR_SEARCHES = ["Reçel", "Örgü", "Doğal sabun", "Turşu", "Amigurumi", "Bileklik", "Mum", "Baklava"];

/** Üst menüdeki arama kutusunun tuttuğu son aramalar (bu cihazda) */
export const searchHistory = () => {
  const r = LS.get("recent_q", []);
  return Array.isArray(r) ? r.filter((x) => typeof x === "string").slice(0, 6) : [];
};

const lower = (s) => String(s || "").toLocaleLowerCase("tr-TR");
const toks = (s) => lower(s).split(/[^a-zçğıöşüâîû0-9]+/i).filter(Boolean);

// Sözcük dağarcığı: kategori adları + anahtar sözcükler (tek sözcükler)
let vocabCache = null;
const vocab = () => (vocabCache ??= [...new Set([...FLAT_CATEGORIES.flatMap((c) => [c.name, ...(c.words || [])]), ...POPULAR_SEARCHES].flatMap(toks))].filter((w) => w.length >= 3));

function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** "receel" → "reçel": sözcükler dağarcıktakine çok yakınsa düzeltilmiş aramayı döndürür, yoksa null. */
export function didYouMean(q) {
  const words = toks(q);
  if (!words.length) return null;
  const V = vocab();
  let changed = false;
  const out = words.map((w) => {
    if (w.length < 4) return w;
    if (V.some((v) => w === v || (w.startsWith(v) && w.length - v.length <= 3))) return w; // zaten bilinen sözcük (reçelim, reçeller)
    const max = w.length <= 5 ? 1 : 2;
    let best = null, bd = max + 1;
    for (const v of V) { const d = distance(w, v, max); if (d < bd) { bd = d; best = v; } }
    if (best && bd <= max) { changed = true; return best; }
    return w;
  });
  return changed ? out.join(" ") : null;
}

/** Türkçe karakter duyarsız karşılaştırma anahtarı: "Reçel" → "recel", "IŞIK" → "isik" */
export const fold = (s) => lower(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/\s+/g, " ").trim();

/** Arama kutusu önerisi için kategori eşleşmeleri (önce başı eşleşenler; kimse yoksa Levenshtein ≤ 2). */
export function matchCategories(q, cats = [], limit = 2) {
  const fq = fold(q);
  if (fq.length < 2) return [];
  const list = cats.filter((c) => c && c.slug !== "diger" && c.name);
  const hit = (c) => { const n = fold(c.name); return n.startsWith(fq) ? 0 : n.split(" ").some((w) => w.startsWith(fq)) ? 1 : n.includes(fq) ? 2 : 9; };
  let out = list.map((c) => [hit(c), c]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  if (!out.length && fq.length >= 4) {
    out = list.filter((c) => fold(c.name).split(" ").some((w) => w.length >= 4 && distance(fq, w, 2) <= 2));
  }
  return out.slice(0, limit);
}

// Öneri sorguları: aynı metin için tekrar istek atılmaz (en çok 30 kayıt)
const suggestCache = new Map();
/**
 * Arama kutusu önerileri. Yalnız herkese açık ürün alanları (id, başlık) döner; en çok 4 ürün.
 * Sonuç yoksa ve yazım benzeri bir sözcük varsa düzeltilmiş aramanın ürünlerini de getirir ("fix").
 */
export async function searchSuggestions(q, categories = []) {
  const key = fold(q);
  if (key.length < 2) return { cats: [], products: [], fix: null };
  if (suggestCache.has(key)) return suggestCache.get(key);
  const pick = (qq) => safe(listProducts({ q: qq, sort: "onerilen", limit: 4 }).then((r) => (r.rows || []).filter(forSale).slice(0, 4).map((p) => ({ id: p.id, title: String(p.title || "") }))), []);
  const cats = matchCategories(q, categories, 2);
  let products = await pick(q);
  let fix = null;
  if (!products.length) {
    const alt = didYouMean(q);
    if (alt && alt !== lower(q).trim()) { fix = alt; products = await pick(alt); }
  }
  const out = { cats, products, fix };
  if (suggestCache.size >= 30) suggestCache.delete(suggestCache.keys().next().value);
  suggestCache.set(key, out);
  return out;
}

/** Çok aranan kategoriler (ana kategoriler, "Diğer" hariç) */
export const popularGroups = (n = 8) => TAXONOMY.filter((g) => g.slug !== "diger").slice(0, n).map((g) => ({ slug: g.slug, name: g.name }));

// ---------- Ortak görünüm: başlıklı ürün bandı ----------
/**
 * Başlık + (isteğe bağlı) altyazı + "Tümü" bağlantısı + yatay kaydırmalı ürün bandı.
 * { el, stop } döner; ürün yoksa el = null. stop(), pencere dinleyicisini kaldırır.
 */
export function shelf(title, items, { sub = "", href = null, hrefLabel = "Tümünü gör" } = {}) {
  if (!items?.length) return { el: null, stop: () => {} };
  const row = productRow(items, title);
  const el = h("section", { class: "tw-scope min-w-0", "aria-label": title },
    h("div", { class: "flex items-end justify-between gap-3 mb-3" },
      h("div", { class: "min-w-0" },
        h("h2", { class: "font-display text-xl sm:text-2xl font-semibold text-ink leading-tight" }, title),
        sub ? h("p", { class: "mt-1 text-sm text-muted m-0" }, sub) : null),
      h("div", { class: "flex items-center gap-3 shrink-0" },
        href ? h("a", { href, class: "inline-flex items-center min-h-[44px] text-sm font-semibold text-wine whitespace-nowrap" }, hrefLabel) : null,
        row.arrows)),
    row.rail);
  return { el, stop: row.stop };
}

/** Bandları bir kutuya koyar; sayfa kapanınca durdurulacak işlevleri biriktirir. */
export function shelfHost(slot) {
  let stops = [];
  return {
    set(list) {
      stops.forEach((s) => s());
      stops = list.map((x) => x.stop);
      slot.replaceChildren(...list.map((x) => x.el).filter(Boolean));
    },
    stop() { stops.forEach((s) => s()); stops = []; },
  };
}
