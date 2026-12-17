// Veri katmanı: tüm Supabase çağrıları buradan geçer.
import { supabase, isConfigured, NOT_CONFIGURED } from "./supabase.js";
import { state, clearPrivateData } from "./store.js";
import { dataUrlToBlob, safeImageUrl } from "./ui.js";
import { FLAT_CATEGORIES } from "./categories-data.js";
import { IMAGE_TRANSFORM } from "./config.js";

const need = () => { if (!isConfigured) throw new Error(NOT_CONFIGURED); };
const ok = ({ data, error }) => { if (error) throw error; return data; };

// Veritabanı boşsa / bağlantı yoksa kullanılan liste (kaynak: js/categories-data.js)
export const FALLBACK_CATEGORIES = FLAT_CATEGORIES.map(({ slug, name, icon, sort, parent }) => ({ slug, name, icon, sort, parent }));

// Kategori adları sade gösterilir: veritabanında emoji kalmışsa ayıklanır
const cleanName = (s) => String(s ?? "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();

export const DELIVERY_LABEL = { elden: "Elden teslim", kargo: "Kargo", ikisi: "Elden veya kargo" };

// ---------- Ölçüm (formdaki başarı ölçütleri) ----------
export function track(name, props = {}) {
  if (!isConfigured) return;
  supabase.from("events")
    .insert({ name, props, session_id: state.sessionId, user_id: state.user?.id ?? null })
    .then(() => {}, () => {});
}

// ---------- Sözlükler ----------
export async function getCategories() {
  if (state.categories.length) return state.categories;
  if (!isConfigured) return (state.categories = FALLBACK_CATEGORIES);
  const data = await supabase.from("categories").select("*").order("sort").then(ok).catch(() => null);
  state.categories = data?.length ? data.map((c) => ({ ...c, name: cleanName(c.name) || c.slug })) : FALLBACK_CATEGORIES;
  return state.categories;
}

const catList = () => (state.categories.length ? state.categories : FALLBACK_CATEGORIES);

export const categoryOf = (slug) => catList().find((c) => c.slug === slug) || FALLBACK_CATEGORIES.at(-1);

/** Ana kategoriler ve altlarındaki alt kategoriler: [{ ...grup, children: [...] }]. (Migration çalıştırılmadıysa altlar boş.) */
export function categoryTree(list = catList()) {
  return list.filter((c) => !c.parent).map((g) => ({ ...g, children: list.filter((c) => c.parent === g.slug) }));
}

/** Bir kategori seçilince süzülecek kategoriler: kendisi + (ana kategoriyse) alt kategorileri */
export function categoryScope(slug, list = catList()) {
  return [slug, ...list.filter((c) => c.parent === slug).map((c) => c.slug)];
}

/** Gezinti yolu: [ana kategori, alt kategori] (alt kategori yoksa yalnız ana kategori) */
export function categoryPath(slug) {
  const c = categoryOf(slug);
  const parent = c.parent ? categoryOf(c.parent) : null;
  return parent ? [parent, c] : [c];
}

export async function getLocations() {
  if (!isConfigured) return [];
  return supabase.from("locations").select("*").order("city").order("district").order("neighborhood").then(ok);
}

// ---------- Ürünler ----------
const BASE_COLS = "id,title,description,price,category,delivery,photos,status,seller_id,neighborhood,district,city,approx_lat,approx_lng,published_at,created_at";
// "stock" sütunu 20261115000016 migration'ıyla gelir. Henüz çalıştırılmadıysa site stoksuz çalışmaya devam eder.
let colsPromise = null;
const productCols = () => (colsPromise ??= isConfigured
  ? Promise.all([
      supabase.from("products").select("stock").limit(1).then(({ error }) => !error, () => false),
      // old_price / price_dropped_at: 20261206000025 migration'ıyla gelir
      supabase.from("products").select("old_price,price_dropped_at").limit(1).then(({ error }) => !error, () => false),
    ]).then(([stock, drop]) => BASE_COLS + (stock ? ",stock" : "") + (drop ? ",old_price,price_dropped_at" : ""))
  : Promise.resolve(BASE_COLS));
export const hasStock = async () => (await productCols()).includes("stock");

export function photoUrl(path) {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/i.test(path)) return safeImageUrl(path); // kullanıcı kaynaklı tam adresler yalnız güvenli ise
  return supabase?.storage.from("product-photos").getPublicUrl(path).data.publicUrl ?? null;
}

/** Küçültülmüş ürün görseli (yalnız IMAGE_TRANSFORM açıkken): /object/public/ → /render/image/public/?width=… Kapalıysa orijinal adres. */
export function photoThumb(path, width) {
  const url = photoUrl(path);
  if (!url || !IMAGE_TRANSFORM || !/\/storage\/v1\/object\/public\//.test(url)) return url;
  return `${url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/")}?width=${width}&quality=70&resize=cover`;
}
/** srcset metni (dönüşüm kapalıysa null: etiket eklenmez). */
export const photoSrcset = (path, widths = [240, 400, 640]) => (IMAGE_TRANSFORM && photoUrl(path) ? widths.map((w) => `${photoThumb(path, w)} ${w}w`).join(", ") : null);

/** LIKE/ILIKE kalıbında özel karakterleri kaçır ("%", "_", "\\") */
const likeEscape = (v) => String(v).replace(/[\\%_]/g, (c) => "\\" + c);

/**
 * Ürün listesi (en yeniden eskiye). Konum, kategori ve arama isteğe bağlıdır.
 * Konum adları büyük/küçük harf duyarsız eşleşir (il, ilçe, mahalle).
 * Döner: { rows, hasMore }
 */
// Sıralama: onerilen (satış > beğeni > yorum), yeni, ucuz, pahali, satan, favori, degerlendirilen.
// Satış / yorum sayaçları ve satıcı süzgeçleri "product_listing" görünümünden gelir (20261117000018 migration'ı);
// yüklenmediyse yalnız yeni / ucuz / pahali çalışır.
const SORTS = {
  onerilen: [["rank_score", false], ["published_at", false]],
  yeni: [["published_at", false]],
  ucuz: [["price", true], ["published_at", false]],
  pahali: [["price", false], ["published_at", false]],
  satan: [["sold_count", false], ["published_at", false]],
  favori: [["favorite_count", false], ["published_at", false]],
  degerlendirilen: [["review_count", false], ["published_at", false]],
};
export const LISTING_SORTS = new Set(["onerilen", "satan", "favori", "degerlendirilen"]);

let listingPromise = null;
/** product_listing görünümü (sıralama sayaçları + satıcı süzgeçleri) kurulu mu? */
export const hasListing = () => (listingPromise ??= isConfigured
  ? supabase.from("product_listing").select("id").limit(1).then(({ error }) => !error, () => false)
  : Promise.resolve(false));

export async function listProducts({ city = null, district = null, neighborhood = null, category = null, q = "", priceMin = null, priceMax = null, delivery = null,
  sellerPay = false, sellerVerified = false, minRating = 0, sort = "yeni", limit = 48, offset = 0 } = {}) {
  if (!isConfigured) return { rows: [], hasMore: false };
  const listing = await hasListing();
  let query = supabase.from(listing ? "product_listing" : "products").select(await productCols()).eq("status", "satista");
  if (listing) {
    if (sellerPay) query = query.eq("seller_payout_ready", true);
    if (sellerVerified) query = query.eq("seller_verified", true);
    if (minRating) query = query.gte("seller_rating", Number(minRating));
  }
  const cats = [].concat(category || []).filter(Boolean); // tek slug ya da birden çok (çoklu seçim)
  if (cats.length) {
    const scope = [...new Set(cats.flatMap((s) => categoryScope(s)))];
    query = scope.length === 1 ? query.eq("category", scope[0]) : query.in("category", scope);
  }
  if (city) query = query.ilike("city", likeEscape(city));
  if (district) query = query.ilike("district", likeEscape(district));
  if (neighborhood) query = query.ilike("neighborhood", likeEscape(neighborhood));
  const words = String(q || "").trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 4);
  // Her sözcük ürün adında ya da açıklamasında geçmeli (or() içinde özel karakterler atılır)
  for (const w of words) {
    const clean = w.replace(/[,()"\\%_*:]/g, "");
    if (clean.length > 1) query = query.or(`title.ilike.%${clean}%,description.ilike.%${clean}%`);
  }
  if (priceMin != null && priceMin !== "") query = query.gte("price", Number(priceMin));
  if (priceMax != null && priceMax !== "") query = query.lte("price", Number(priceMax));
  if (delivery === "kargo") query = query.in("delivery", ["kargo", "ikisi"]);
  if (delivery === "elden") query = query.in("delivery", ["elden", "ikisi"]);
  const sortKey = SORTS[sort] && (listing || !LISTING_SORTS.has(sort)) ? sort : "yeni";
  for (const [col, asc] of SORTS[sortKey]) query = query.order(col, { ascending: asc });
  const rows = await query
    .range(offset, offset + limit) // bir fazlasını iste: devamı var mı?
    .then(ok);
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

export async function latestProducts({ city, district, limit = 6 } = {}) {
  if (!isConfigured) return [];
  let q = supabase.from("products").select(await productCols()).eq("status", "satista")
    .order("published_at", { ascending: false }).limit(limit);
  if (district) q = q.eq("district", district);
  if (city) q = q.eq("city", city);
  return q.then(ok);
}

export async function getProduct(id) {
  need();
  const product = await supabase.from("products").select(await productCols()).eq("id", id).maybeSingle().then(ok);
  if (!product) return null;
  const [seller, badges] = await Promise.all([
    supabase.from("public_profiles").select("*").eq("id", product.seller_id).maybeSingle().then(ok),
    userBadges(product.seller_id),
  ]);
  return { ...product, seller, sellerBadges: badges };
}

/** Ana sayfa / ürün sayfası önerileri: son gezilen, "sana özel" ve benzer ürünler */
export async function recentProducts(ids) {
  if (!isConfigured || !ids.length) return [];
  const rows = await getProductsByIds(ids.slice(0, 20)).catch(() => []);
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r) => r && r.status === "satista");
}
/** Sana özel: gezdiğin/beğendiğin kategorilerden en çok önerilenler (yoksa genel en çok önerilenler) */
export async function recommendedProducts({ categories = [], exclude = [], limit = 16 } = {}) {
  const base = { sort: "onerilen", limit: limit + exclude.length };
  const cats = [...new Set(categories)].slice(0, 6);
  let rows = cats.length ? (await listProducts({ ...base, category: cats })).rows : [];
  if (rows.length < 6) rows = [...rows, ...(await listProducts(base)).rows];
  const seen = new Set(exclude);
  return rows.filter((r) => !seen.has(r.id) && seen.add(r.id)).slice(0, limit);
}
export async function similarProducts(p, limit = 12) {
  const rows = (await listProducts({ category: p.category, sort: "onerilen", limit: limit + 1 })).rows;
  return rows.filter((r) => r.id !== p.id).slice(0, limit);
}

// ---------- Ana sayfa rafları ----------
// Her sorgu hata verirse (ağ, eksik migration) boş dizi döner; ana sayfa yine açılır.
const safeRows = (fn) => Promise.resolve().then(fn).catch(() => []);
const listed = (opts) => safeRows(async () => (await listProducts(opts)).rows);

/** Fiyatı son 14 günde düşenler. old_price / price_dropped_at sütunları yoksa [] döner. */
export const priceDropProducts = ({ limit = 16, days = 14 } = {}) => safeRows(async () => {
  if (!isConfigured) return [];
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const table = (await hasListing()) ? "product_listing" : "products";
  const rows = await supabase.from(table).select(await productCols()).eq("status", "satista")
    .not("old_price", "is", null).gte("price_dropped_at", since).order("price_dropped_at", { ascending: false }).limit(limit * 2).then(ok);
  return (rows || []).filter((p) => Number(p.old_price) > Number(p.price)).slice(0, limit);
});
/** Yeni eklenenler */
export const newestProducts = ({ limit = 16 } = {}) => listed({ sort: "yeni", limit });
/** En çok satanlar (satış sayısı); satış yoksa ya da görünüm kurulu değilse boş. */
export const bestSellers = ({ limit = 16 } = {}) => safeRows(async () => {
  if (!(await hasListing())) return [];
  return (await listProducts({ sort: "satan", limit })).rows.filter((p) => Number(p.sold_count) > 0);
});
/** Bütçe dostu: belirli bir fiyatın altındakiler */
export const budgetProducts = ({ max = 150, limit = 16 } = {}) => listed({ priceMax: max, sort: "onerilen", limit });
/** Mahallede çok sevilenler (genel öneri sırası) */
export const popularProducts = ({ limit = 16 } = {}) => listed({ sort: "onerilen", limit });
/** Bir ana kategorinin öne çıkanları */
export const categoryShelfProducts = (category, { limit = 14 } = {}) => listed({ category, sort: "onerilen", limit });
/**
 * İstemci tarafı kişiselleştirme: weights = { kategori: puan } (gezilen ve favori ürünlerin kategorileri).
 * Adaylar o kategorilerden gelir, kategori puanı + genel öneri sırasıyla puanlanır; exclude kimlikleri çıkarılır.
 */
export const forYouProducts = ({ weights = {}, exclude = [], limit = 16 } = {}) => safeRows(async () => {
  const cats = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c]) => c);
  if (!cats.length) return [];
  const rows = (await listProducts({ category: cats, sort: "onerilen", limit: 48 })).rows;
  const skip = new Set(exclude);
  const top = Math.max(1, ...rows.map((p) => Number(p.rank_score) || 0));
  return rows.filter((p) => !skip.has(p.id))
    .map((p) => ({ p, s: (weights[p.category] || weights[groupOfCategory(p.category)] || 0) * 10 + ((Number(p.rank_score) || 0) / top) * 5 + Math.min(3, Number(p.favorite_count) || 0) }))
    .sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.p);
});
const groupOfCategory = (slug) => categoryOf(slug)?.parent || slug;
/**
 * "Mahallemizin üreticileri": en çok önerilen ürünlerin satıcıları. [{ id, full_name, avatar_url, city, district, rating, review_count, product_count, photo }]
 */
export const topSellers = ({ limit = 12 } = {}) => safeRows(async () => {
  if (!isConfigured) return [];
  const rows = (await listProducts({ sort: "onerilen", limit: 120 })).rows;
  const by = new Map();
  for (const p of rows) {
    const s = by.get(p.seller_id) || { id: p.seller_id, rating: Number(p.seller_rating) || 0, review_count: Number(p.seller_review_count) || 0, product_count: 0, photo: null, city: p.city, district: p.district };
    s.product_count++;
    s.photo ||= p.photos?.[0] || null;
    by.set(p.seller_id, s);
  }
  const picked = [...by.values()].sort((a, b) => b.review_count - a.review_count || b.product_count - a.product_count).slice(0, limit);
  if (!picked.length) return [];
  const profiles = await supabase.from("public_profiles").select("id,full_name,avatar_url").in("id", picked.map((s) => s.id)).then(ok).catch(() => []);
  return picked.map((s) => ({ ...s, ...(profiles || []).find((x) => x.id === s.id) })).filter((s) => s.full_name);
});

/** Sepetteki ürünlerin güncel hali (satılan/kaldırılan ürünler dönmez ya da durumuyla döner). */
export async function getProductsByIds(ids) {
  need();
  if (!ids.length) return [];
  const rows = await supabase.from("products").select(await productCols()).in("id", ids).then(ok);
  return (rows || []).filter((r) => ids.includes(r.id));
}

/** Satıcı adları (sepette satıcıya göre gruplamak için) */
export async function sellerNames(ids) {
  need();
  if (!ids.length) return {};
  const rows = await supabase.from("public_profiles").select("id,full_name").in("id", ids).then(ok);
  return Object.fromEntries((rows || []).map((r) => [r.id, r.full_name]));
}

/** Satıcıların adı ve online ödeme alıp almadığı */
export async function sellerInfo(ids) {
  need();
  if (!ids.length) return {};
  const rows = await supabase.from("public_profiles").select("id,full_name,payout_ready").in("id", ids).then(ok);
  return Object.fromEntries((rows || []).map((r) => [r.id, r]));
}

export async function myProducts() {
  need();
  return supabase.from("products").select(await productCols()).eq("seller_id", state.user.id)
    .neq("status", "kaldirildi").order("created_at", { ascending: false }).then(ok);
}

export async function setProductStatus(id, status) {
  need();
  return supabase.from("products").update({ status }).eq("id", id).then(ok);
}

/**
 * Vitrinden kaldır = ürün veritabanından hemen silinir; fotoğrafları depodan silinir.
 * Ürünle ilgili sohbetler ve sipariş kartları kalır (sohbette ürünün adı ve fiyatı görünür).
 * Döner: { deleted: true, photos: [...] }
 */
export async function removeProduct(id) {
  need();
  const res = await supabase.rpc("remove_product", { p_product_id: id }).then(ok);
  if (res?.photos?.length) {
    // Silinemeyen dosya kalırsa gece temizliği "sahipsiz fotoğraf" olarak siler.
    await supabase.storage.from("product-photos").remove(res.photos).catch(() => {});
  }
  return res;
}

export async function priceSuggestion(category, title) {
  if (!isConfigured) return null;
  const rows = await supabase.rpc("price_suggestion", { p_category: category, p_title: title || null })
    .then(ok).catch(() => []);
  return rows?.[0] ?? null;
}

/** Taslağı yayınlar: fotoğrafları yükler, ürünü "satışta" olarak ekler. */
export async function publishProduct(draft) {
  need();
  const uid = state.user.id;
  const paths = [];
  for (const [i, dataUrl] of draft.photos.entries()) {
    const blob = await dataUrlToBlob(dataUrl);
    const path = `${uid}/${Date.now()}-${i}.jpg`;
    await supabase.storage.from("product-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }).then(ok);
    paths.push(path);
  }
  return supabase.from("products").insert({
    title: draft.title.trim(),
    description: draft.description?.trim() || null,
    category: draft.category,
    price: draft.price,
    delivery: draft.delivery,
    photos: paths,
    voice_transcript: draft.transcript || null,
    status: "satista",
    // Ürünün konumu (satıcı bu ürün için girdi). Sunucu kaydederken ~500 m kaydırır.
    approx_lat: draft.location.lat,
    approx_lng: draft.location.lng,
    city: draft.location.city || null,
    district: draft.location.district || null,
    neighborhood: draft.location.neighborhood || null,
    ...((await hasStock()) ? { stock: stockOf(draft) } : {}),
  }).select().single().then(ok);
}

const stockOf = (draft) => Math.min(999, Math.max(1, Math.round(Number(draft.stock) || 1)));

/** Ürünü düzenle: yeni fotoğrafları yükler, kaldırılanları siler, bilgileri günceller. */
export async function updateProduct(id, draft, originalPhotos = []) {
  need();
  const uid = state.user.id;
  const paths = [];
  for (const [i, ph] of draft.photos.entries()) {
    if (!String(ph).startsWith("data:")) { paths.push(ph); continue; } // zaten yüklü
    const blob = await dataUrlToBlob(ph);
    const path = `${uid}/${Date.now()}-${i}.jpg`;
    await supabase.storage.from("product-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }).then(ok);
    paths.push(path);
  }
  const loc = draft.location || {};
  const row = {
    title: draft.title.trim(),
    description: draft.description?.trim() || null,
    category: draft.category,
    price: draft.price,
    delivery: draft.delivery,
    photos: paths,
    approx_lat: loc.lat, approx_lng: loc.lng,  // değişmediyse sunucu yeniden kaydırmaz
    city: loc.city || null, district: loc.district || null, neighborhood: loc.neighborhood || null,
    ...((await hasStock()) ? { stock: Math.min(999, Math.max(0, Math.round(Number(draft.stock) || 0))) } : {}),
  };
  const product = await supabase.from("products").update(row).eq("id", id).eq("seller_id", uid).select().single().then(ok);
  const removed = originalPhotos.filter((p) => !paths.includes(p));
  if (removed.length) await supabase.storage.from("product-photos").remove(removed).catch(() => {}); // yetişmezse gece temizliği siler
  return product;
}

// ---------- Profil / rozet / kazanç ----------
export async function userBadges(userId) {
  if (!isConfigured) return [];
  const rows = await supabase.from("user_badges").select("badge_slug, awarded_at, badges(name, icon, description)")
    .eq("user_id", userId).then(ok).catch(() => []);
  return rows.map((r) => ({ slug: r.badge_slug, ...r.badges }));
}

export async function myEarnings() {
  need();
  return supabase.rpc("my_earnings").then(ok);
}

export async function myPurchases() {
  need();
  return supabase.from("orders")
    .select("id,quantity,unit_price,status,delivery,promised_date,created_at,conversation_id,products(id,title,photos,category),conversations(product_title,product_category)")
    .eq("buyer_id", state.user.id).neq("status", "iptal").order("created_at", { ascending: false }).then(ok);
}

export async function uploadAvatar(dataUrl) {
  need();
  const path = `${state.user.id}/avatar-${Date.now()}.jpg`;
  await supabase.storage.from("avatars").upload(path, await dataUrlToBlob(dataUrl), { contentType: "image/jpeg" }).then(ok);
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

/** Bir klasördeki dosyaları (sayfa sayfa) siler; filter verilirse yalnız eşleşenleri. */
async function removeFolder(bucket, folder, filter = () => true) {
  for (let round = 0; round < 50; round++) {
    const files = await supabase.storage.from(bucket).list(folder, { limit: 100 }).then(ok).catch(() => []);
    const names = files.filter((f) => f.id && filter(f.name)).map((f) => `${folder}/${f.name}`);
    if (!names.length) return;
    const { error } = await supabase.storage.from(bucket).remove(names);
    if (error || files.length < 100) return;
  }
}

export async function deleteMyAccount() {
  need();
  const uid = state.user.id;
  // Önce kendi dosyalarımızı temizle (Storage kuralları sadece kendi dosyalarına izin verir).
  for (const bucket of ["product-photos", "avatars"]) {
    await removeFolder(bucket, uid);
  }
  // Gönderdiğim sesli mesajlar sohbet klasörlerinde durur: <sohbet>/<uid>-<zaman>.webm
  const convs = await supabase.from("conversations").select("id").then(ok).catch(() => []);
  for (const c of convs) {
    await removeFolder("voice-messages", c.id, (name) => name.startsWith(`${uid}-`));
  }
  // Kalan her şeyi (karşı tarafın bu sohbetlerdeki kayıtları dahil) gece temizliği siler.
  await supabase.rpc("delete_my_account").then(ok);
  await supabase.auth.signOut();
  clearPrivateData();
}

// ---------- Arama talepleri ----------
export async function logSearchRequest(query, category = null, loc = {}) {
  if (!isConfigured || !query?.trim()) return;
  await supabase.from("search_requests").insert({
    query: query.trim().slice(0, 200), category, user_id: state.user?.id ?? null,
    city: loc.city ?? null, district: loc.district ?? null, neighborhood: loc.neighborhood ?? null,
  }).then(() => {}, () => {});
}

export async function saveFeedback(questionKey, answer) {
  if (!isConfigured) return;
  await supabase.from("assistant_feedback").insert({
    question_key: questionKey, answer, session_id: state.sessionId, user_id: state.user?.id ?? null,
  }).then(() => {}, () => {});
}

// ---------- Sohbet ----------
export async function startConversation(productId) {
  need();
  return supabase.rpc("start_conversation", { p_product_id: productId }).then(ok);
}

export async function myConversations() {
  need();
  const uid = state.user.id;
  const convs = await supabase.from("conversations")
    .select("*, products(id,title,photos,price,category)")
    .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`)
    .order("last_message_at", { ascending: false }).then(ok);
  const otherIds = [...new Set(convs.map((c) => (c.buyer_id === uid ? c.seller_id : c.buyer_id)))];
  const people = otherIds.length
    ? await supabase.from("public_profiles").select("id,full_name,avatar_url").in("id", otherIds).then(ok)
    : [];
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  return convs.map((c) => {
    const iAmBuyer = c.buyer_id === uid;
    const lastRead = iAmBuyer ? c.buyer_last_read_at : c.seller_last_read_at;
    return {
      ...c, iAmBuyer,
      other: byId[iAmBuyer ? c.seller_id : c.buyer_id] || { full_name: "Komşu" },
      unread: !lastRead || new Date(c.last_message_at) > new Date(lastRead),
    };
  });
}

export async function getConversation(id) {
  need();
  const conv = await supabase.from("conversations").select("*, products(id,title,photos,price,delivery,category)")
    .eq("id", id).maybeSingle().then(ok);
  if (!conv) return null;
  const iAmBuyer = conv.buyer_id === state.user.id;
  const otherId = iAmBuyer ? conv.seller_id : conv.buyer_id;
  const [other, messages, orders] = await Promise.all([
    supabase.from("public_profiles").select("*").eq("id", otherId).maybeSingle().then(ok),
    supabase.from("messages").select("*").eq("conversation_id", id).order("created_at").then(ok),
    supabase.from("orders").select("*").eq("conversation_id", id).then(ok),
  ]);
  return { ...conv, iAmBuyer, otherId, other: other || { full_name: "Komşu" }, messages, orders };
}

export async function sendMessage(conversationId, { body, kind = "metin", audio_path = null }) {
  need();
  return supabase.from("messages").insert({ conversation_id: conversationId, body, kind, audio_path })
    .select().single().then(ok);
}

export async function sendVoiceMessage(conversationId, blob) {
  need();
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
  const path = `${conversationId}/${state.user.id}-${Date.now()}.${ext}`;
  await supabase.storage.from("voice-messages").upload(path, blob, { contentType: blob.type || "audio/webm" }).then(ok);
  return sendMessage(conversationId, { kind: "ses", body: "Sesli mesaj", audio_path: path });
}

export async function voiceUrl(path) {
  const { data } = await supabase.storage.from("voice-messages").createSignedUrl(path, 3600);
  return data?.signedUrl;
}

export async function transcribeVoice(message) {
  need();
  const { data, error } = await supabase.functions.invoke("ayse-abla", { body: { mode: "transcribe", path: message.audio_path } });
  if (error || !data?.text) throw new Error("Yazıya çeviremedim");
  await supabase.from("messages").update({ transcript: data.text }).eq("id", message.id);
  return data.text;
}

export async function markRead(conversationId) {
  if (!isConfigured) return;
  await supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId }).then(() => {}, () => {});
}

export async function proposeOrder(conversationId, { quantity, unitPrice, delivery, promisedDate }) {
  need();
  return supabase.rpc("propose_order", {
    p_conversation_id: conversationId, p_quantity: quantity, p_unit_price: unitPrice,
    p_delivery: delivery, p_promised_date: promisedDate || null,
  }).then(ok);
}

export const agreeOrder = (id) => supabase.rpc("agree_order", { p_order_id: id }).then(ok);
export const cancelOrder = (id) => supabase.rpc("cancel_order", { p_order_id: id }).then(ok);
export const markDelivered = (id) => supabase.rpc("mark_order_delivered", { p_order_id: id }).then(ok);

export async function blockUser(userId) {
  need();
  return supabase.from("blocks").insert({ blocker_id: state.user.id, blocked_id: userId }).then(ok);
}

export async function reportUser({ reportedId, conversationId = null, productId = null, reason = "Rahatsız oldum", note = null }) {
  need();
  return supabase.from("reports").insert({
    reporter_id: state.user.id, reported_id: reportedId, conversation_id: conversationId,
    product_id: productId, reason, note,
  }).then(ok);
}

/** Kullanıcıya gelen yeni mesajları dinler (RLS sayesinde yalnız kendi sohbetleri). */
export function subscribeIncoming(onMessage) {
  if (!isConfigured || !state.user) return () => {};
  const ch = supabase.channel(`inbox-${state.user.id}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => {
      if (p.new.sender_id !== state.user?.id) onMessage(p.new);
    })
    .subscribe();
  return () => supabase.removeChannel(ch);
}

export function subscribeConversation(id, { onMessage, onOrder }) {
  if (!isConfigured) return () => {};
  const ch = supabase.channel(`conv-${id}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => onMessage(p.new))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => onMessage(p.new))
    .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `conversation_id=eq.${id}` }, (p) => onOrder(p.new))
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ---------- Ayşe Abla (Edge Function) ----------
export async function askAssistant(payload) {
  if (!isConfigured) return null;
  try {
    const { data, error } = await supabase.functions.invoke("ayse-abla", { body: payload });
    if (error || !data || data.error) {
      // Sorun giderme: asıl sebep tarayıcı konsolunda görünür (ekranda yedek cevaplar çalışır)
      let detail = data?.error || error?.message || "boş cevap";
      try { if (error?.context) detail = `${error.context.status} ${await error.context.text()}`; } catch {}
      console.warn("[Ayşe Abla] yapay zekaya ulaşılamadı, kurallı cevaplar kullanılıyor:", detail);
      return null;
    }
    return data;
  } catch (e) {
    console.warn("[Ayşe Abla] yapay zekaya ulaşılamadı:", e);
    return null;
  }
}

// =====================================================================
// E-ticaret: online ödeme (iyzico), siparişler, teklifler, mağaza, takip, yorum
// =====================================================================
/** "odeme" Edge Function'ı; hata olursa sunucunun açıklamasıyla hata fırlatır */
async function payFn(body) {
  need();
  const { data, error } = await supabase.functions.invoke("odeme", { body });
  if (error || data?.error) {
    let msg = data?.error || error?.message || "Ödeme işlemi yapılamadı";
    try { if (error?.context) msg = (await error.context.json()).error || msg; } catch { /* yoksay */ }
    throw new Error(msg);
  }
  return data;
}
export const startCheckout = (items, address) =>
  payFn({ mode: "checkout", items, address, return_url: location.origin + location.pathname });
export const confirmOrder = (orderId) => payFn({ mode: "confirm", order_id: orderId });
export const cancelPaidOrder = (orderId) => payFn({ mode: "cancel", order_id: orderId });
export const setupPayout = (form) => payFn({ mode: "payout_setup", ...form });

export async function myPayoutAccount() {
  need();
  return supabase.from("payout_accounts").select("contact_name,iban_last4,updated_at").eq("user_id", state.user.id).maybeSingle().then(ok);
}

export const setShipment = (orderId, company, tracking) =>
  supabase.rpc("set_shipment", { p_order_id: orderId, p_company: company || "", p_tracking: tracking || "" }).then(ok);

/** Online ödenmiş siparişlerim. role: "buyer" (alışlarım) | "seller" (satışlarım) */
export async function myPaidOrders(role) {
  need();
  const col = role === "seller" ? "seller_id" : "buyer_id";
  const rows = await supabase.from("orders")
    .select("*, products(id,title,photos,category), conversations(product_title,product_category)")
    .eq(col, state.user.id).in("payment_status", ["odendi", "iade"])
    .order("created_at", { ascending: false }).then(ok);
  const other = [...new Set(rows.map((o) => (role === "seller" ? o.buyer_id : o.seller_id)))];
  const [names, reviews] = await Promise.all([
    sellerNames(other).catch(() => ({})),
    role === "buyer" && rows.length
      ? supabase.from("reviews").select("order_id,rating,comment").in("order_id", rows.map((o) => o.id)).then(ok).catch(() => [])
      : [],
  ]);
  const revOf = Object.fromEntries((reviews || []).map((r) => [r.order_id, r]));
  return rows.map((o) => ({ ...o, other_name: names[role === "seller" ? o.buyer_id : o.seller_id] || "Komşu", review: revOf[o.id] || null }));
}

export const openDispute = (orderId, reason, note) =>
  supabase.rpc("open_dispute", { p_order_id: orderId, p_reason: reason, p_note: note || null }).then(ok);

export const writeReview = (orderId, rating, comment) =>
  supabase.from("reviews").insert({ order_id: orderId, rating, comment: comment || null }).then(ok);

// ---------- Teklifler ----------
export const makeOffer = (productId, amount) => supabase.rpc("make_offer", { p_product_id: productId, p_amount: amount }).then(ok);
export const respondOffer = (offerId, action, counter = null) =>
  supabase.rpc("respond_offer", { p_offer_id: offerId, p_action: action, p_counter: counter }).then(ok);

export async function myOffers() {
  need();
  const uid = state.user.id;
  const rows = await supabase.from("offers").select("*, products(id,title,photos,price,category,seller_id,delivery,status)")
    .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`).order("updated_at", { ascending: false }).then(ok);
  const names = await sellerNames([...new Set(rows.map((o) => (o.buyer_id === uid ? o.seller_id : o.buyer_id)))]).catch(() => ({}));
  return rows.map((o) => ({ ...o, mine: o.buyer_id === uid, other_name: names[o.buyer_id === uid ? o.seller_id : o.buyer_id] || "Komşu" }));
}

/** Alıcının kabul edilmiş, süresi geçmemiş teklifleri: ürün kimliği → teklif */
export async function acceptedOffers(productIds) {
  if (!isConfigured || !state.user || !productIds.length) return {};
  const rows = await supabase.from("offers").select("id,product_id,amount,expires_at")
    .eq("buyer_id", state.user.id).eq("status", "kabul").in("product_id", productIds).then(ok).catch(() => []);
  return Object.fromEntries((rows || []).filter((o) => !o.expires_at || new Date(o.expires_at) > new Date()).map((o) => [o.product_id, o]));
}

// ---------- Mağaza, takip, yorum ----------
export async function sellerStore(sellerId) {
  need();
  const [profile, stats, products] = await Promise.all([
    supabase.from("public_profiles").select("*").eq("id", sellerId).maybeSingle().then(ok),
    supabase.rpc("seller_stats", { p_seller: sellerId }).then(ok).catch(() => null),
    supabase.from("products").select(await productCols()).eq("seller_id", sellerId).eq("status", "satista")
      .order("published_at", { ascending: false }).then(ok),
  ]);
  return profile ? { profile, stats: stats || {}, products } : null;
}

export const sellerStats = (sellerId) => supabase.rpc("seller_stats", { p_seller: sellerId }).then(ok);

/** Takip ettiğim satıcıların en yeni ürünleri (ana sayfa) */
export async function followedProducts(limit = 16) {
  if (!isConfigured || !state.user) return [];
  const follows = await supabase.from("follows").select("seller_id").then(ok).catch(() => []);
  const ids = (follows || []).map((f) => f.seller_id);
  if (!ids.length) return [];
  return supabase.from("products").select(await productCols()).in("seller_id", ids).eq("status", "satista")
    .order("published_at", { ascending: false }).limit(limit).then(ok);
}

export async function sellerReviews(sellerId) {
  need();
  const rows = await supabase.from("reviews").select("id,rating,comment,product_title,created_at,reviewer_id")
    .eq("seller_id", sellerId).order("created_at", { ascending: false }).limit(50).then(ok);
  const names = await sellerNames([...new Set(rows.map((r) => r.reviewer_id))]).catch(() => ({}));
  return rows.map((r) => ({ ...r, reviewer_name: names[r.reviewer_id] || "Komşu" }));
}

/** Bir ürünün yorumları (o ürünü teslim alan alıcılardan) */
export async function productReviews(productId) {
  need();
  const rows = await supabase.from("reviews").select("id,rating,comment,created_at,reviewer_id")
    .eq("product_id", productId).order("created_at", { ascending: false }).limit(30).then(ok);
  const names = await sellerNames([...new Set(rows.map((r) => r.reviewer_id))]).catch(() => ({}));
  return rows.map((r) => ({ ...r, reviewer_name: names[r.reviewer_id] || "Komşu" }));
}

export async function setFollow(sellerId, on) {
  need();
  const q = on
    ? supabase.from("follows").insert({ seller_id: sellerId })
    : supabase.from("follows").delete().eq("follower_id", state.user.id).eq("seller_id", sellerId);
  const { error } = await q;
  if (error && error.code !== "23505") throw error;
}

export async function myFollowedSellers() {
  if (!isConfigured || !state.user) return [];
  const rows = await supabase.from("follows").select("seller_id,created_at").order("created_at", { ascending: false }).then(ok);
  const ids = rows.map((r) => r.seller_id);
  if (!ids.length) return [];
  const profiles = await supabase.from("public_profiles").select("id,full_name,avatar_url,bio").in("id", ids).then(ok);
  return ids.map((id) => profiles.find((p) => p.id === id)).filter(Boolean);
}

export const updateBio = (bio) => supabase.from("profiles").update({ bio: bio || null }).eq("id", state.user.id).then(ok);

// ---------- Kazanç ekranı ve yönetici paneli ----------
export const myEarningsDetail = () => (need(), supabase.rpc("my_earnings_detail").then(ok));
let adminPromise = null;
/** Giriş yapan kullanıcı yönetici mi? (SQL'de public.admins tablosuna eklenir) */
export const isAdmin = () => {
  if (!isConfigured || !state.user) return Promise.resolve(false);
  return (adminPromise ??= supabase.rpc("is_admin").then(({ data, error }) => !error && data === true, () => false));
};
export const resetAdminCache = () => { adminPromise = null; };
export const adminOverview = () => supabase.rpc("admin_overview").then(ok);
export const adminDisputes = (status = "acik") => supabase.rpc("admin_disputes", { p_status: status }).then(ok);
export const adminCloseDispute = (orderId, note = null) => supabase.rpc("admin_close_dispute", { p_order_id: orderId, p_note: note }).then(ok);
export const adminReports = () => supabase.rpc("admin_reports").then(ok);
export const adminDismissReport = (id) => supabase.rpc("admin_dismiss_report", { p_report_id: id }).then(ok);
export const adminProducts = (q = "") => supabase.rpc("admin_products", { p_q: q }).then(ok);
export const adminRemoveProduct = (id, reason = null) => supabase.rpc("admin_remove_product", { p_product_id: id, p_reason: reason }).then(ok);
export const adminOrders = () => supabase.rpc("admin_orders").then(ok);

/** Okunmamış sohbet sayısı (20261119000020 migration'ı yoksa null döner) */
export async function unreadCount() {
  if (!isConfigured || !state.user) return 0;
  const { data, error } = await supabase.rpc("my_unread_count");
  return error ? null : Number(data) || 0;
}

/** Ürün fotoğrafında yapay zeka ile arka planı kaldırır ("remove_bg") ya da değiştirir ("replace_bg"). Döner: data URL */
export async function editPhotoWithAI({ image, action, style = null, custom = "" }) {
  need();
  const { data, error } = await supabase.functions.invoke("ayse-abla", { body: { mode: "image_edit", image, action, style, custom } });
  let msg = data?.error;
  if (!msg && error) {
    try { msg = (await error.context?.json())?.error; } catch { /* gövde JSON değil */ }
    msg = msg || "Yapay zekaya şu an ulaşılamıyor. Biraz sonra tekrar deneyin.";
  }
  if (msg) throw new Error(msg);
  if (!data?.image) throw new Error("Yapay zeka görsel döndürmedi. Tekrar deneyin.");
  return data.image;
}

// =====================================================================
// Özel sipariş / teklif akışı (migration 20261206000027). Tablo: custom_offers
// (public.offers alıcı pazarlığıdır; bunlar satıcının sohbette hazırladığı teklifler)
// =====================================================================
export async function createOffer(conversationId, { title, description = "", price, shippingMode = "dahil", shippingFee = 0, readyDays, validDays }) {
  need();
  return supabase.rpc("create_offer", {
    p_conversation_id: conversationId, p_title: title, p_description: description, p_price: price,
    p_shipping_mode: shippingMode, p_shipping_fee: shippingMode === "alici" ? shippingFee : 0, p_ready_days: readyDays, p_valid_days: validDays,
  }).then(ok);
}
export const withdrawOffer = (offerId) => supabase.rpc("withdraw_offer", { p_offer_id: offerId }).then(ok);
export const rejectOffer = (offerId) => supabase.rpc("reject_offer", { p_offer_id: offerId }).then(ok);

/** Sohbetin teklifleri (durum sunucu saatine göre hesaplı; yeni → eski). Migration yoksa boş liste. */
export async function listConversationOffers(conversationId) {
  if (!isConfigured) return [];
  const { data, error } = await supabase.rpc("list_custom_offers", { p_conversation_id: conversationId });
  return error ? [] : data || [];
}
export async function getCustomOffer(offerId) {
  need();
  const rows = await supabase.rpc("list_custom_offers", { p_offer_id: offerId }).then(ok);
  return rows?.[0] || null;
}
/** Teklifle ödeme: istemci yalnız teklif kimliği ve teslimat adresini gönderir; fiyat sunucuda okunur. */
export const startOfferCheckout = (offerId, address) =>
  payFn({ mode: "offer_checkout", offer_id: offerId, address, return_url: location.origin + location.pathname });

/** Sohbetteki teklif değişikliklerini dinler (yeni teklif, geri çekme, ret, satın alma) */
export function subscribeOffers(conversationId, onChange) {
  if (!isConfigured) return () => {};
  const ch = supabase.channel(`offers-${conversationId}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "custom_offers", filter: `conversation_id=eq.${conversationId}` }, () => onChange())
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ---------- Sohbet sipariş kartını kartla öde ----------
/** Kartla ödeme: istemci yalnız sipariş kimliği ve teslimat adresini gönderir; tutar sunucuda siparişten hesaplanır. */
export const startOrderCheckout = (orderId, address) =>
  payFn({ mode: "order_checkout", order_id: orderId, address, return_url: location.origin + location.pathname });

/** Ödeme sayfası için sipariş özeti (yalnız sohbetin tarafı okuyabilir: RLS). Ödeme uygunluğunu sunucu yine kendi denetler. */
export async function getPayableOrder(orderId) {
  need();
  const o = await supabase.from("orders").select("*, products(id,title,photos,category,status,stock)").eq("id", orderId).maybeSingle().then(ok);
  if (!o) return null;
  const seller = await supabase.from("public_profiles").select("id,full_name,payout_ready").eq("id", o.seller_id).maybeSingle().then(ok).catch(() => null);
  return { ...o, seller_name: seller?.full_name || "Satıcı", seller_payout_ready: !!seller?.payout_ready };
}

// ---------- Bildirim merkezi ----------
/** Kullanıcının kendi bildirimleri (yeni → eski; RLS yalnız sahibine gösterir). before: bir önceki sayfanın son created_at'i. */
export async function listNotifications({ limit = 30, before = null, kinds = null } = {}) {
  need();
  let q = supabase.from("notifications").select("id,kind,subject,body,link,created_at,read_at").order("created_at", { ascending: false }).limit(limit);
  if (before) q = q.lt("created_at", before);
  if (Array.isArray(kinds) && kinds.length) q = q.in("kind", kinds);
  return (await q.then(ok)) || [];
}
/** Okunmamış bildirim sayısı (başlık rozeti). Migration yoksa ya da giriş yoksa null. */
export async function notificationUnreadCount() {
  if (!isConfigured || !state.user) return null;
  const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return error ? null : count ?? 0;
}
/** ids verilmezse (null) hepsini okundu yapar; boş dizi hiçbir şey yapmaz. Yalnız kendi satırları (sunucu denetler). */
export async function markNotificationsRead(ids = null) {
  need();
  if (Array.isArray(ids) && !ids.length) return 0;
  return supabase.rpc("mark_notifications_read", { p_ids: ids }).then(ok);
}

// ---------- Canlı bildirim (Realtime) ve push abonelikleri ----------
/**
 * Kullanıcının yeni bildirimlerini canlı dinler (notifications INSERT; RLS yalnız kendi satırını yayınlar, filtre de eklenir).
 * Bağlantı kopunca sessizce yeniden bağlanır (üstel bekleme); yeniden bağlanınca onResync çağrılır (kaçanları saymak için).
 * Dönen işlev dinlemeyi bırakır.
 */
export function subscribeNotifications({ onInsert, onResync } = {}) {
  if (!isConfigured || !state.user) return () => {};
  const uid = state.user.id;
  let ch = null, stopped = false, timer = 0, tries = 0, everUp = false;
  const drop = () => { if (ch) { const c = ch; ch = null; supabase.removeChannel(c).catch?.(() => {}); } };
  const retry = () => {
    if (stopped || timer) return;
    drop();
    timer = setTimeout(() => { timer = 0; connect(); }, Math.min(30000, 1500 * 2 ** Math.min(tries++, 5)));
  };
  const connect = () => {
    if (stopped) return;
    drop();
    const mine = supabase.channel(`notif-${uid}-${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, (p) => {
        if (p?.new?.id) onInsert?.(p.new);
      })
      .subscribe((status) => {
        if (stopped || ch !== mine) return;
        if (status === "SUBSCRIBED") { tries = 0; if (everUp) onResync?.(); everUp = true; }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") retry();
      });
    ch = mine;
  };
  const wake = () => { if (!stopped && !document.hidden && navigator.onLine !== false && !ch) { clearTimeout(timer); timer = 0; connect(); } };
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  connect();
  return () => {
    stopped = true; clearTimeout(timer);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    drop();
  };
}

/** Bu cihazın push aboneliğini hesaba kaydeder (aynı cihaza başka hesapla girilmişse yeni hesaba geçer). */
export async function savePushSubscription(sub) {
  need();
  const j = typeof sub?.toJSON === "function" ? sub.toJSON() : sub;
  const ua = (typeof navigator !== "undefined" ? navigator.userAgent : "").slice(0, 120);
  return supabase.rpc("register_push_subscription", {
    p_endpoint: j?.endpoint, p_p256dh: j?.keys?.p256dh, p_auth: j?.keys?.auth, p_ua: ua,
  }).then(ok);
}
/** Bu cihazın aboneliğini siler (yalnız kendi satırı: RLS). */
export async function deletePushSubscription(endpoint) {
  need();
  if (!endpoint) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).then(ok);
}
// ---------- Ürün moderasyonu ----------
// Yeni / değişen ürün 'incelemede' olur; yapay zekâ denetimi (urun-denetim işlevi) sonucu belirler.
export const MODERATION_LABEL = { incelemede: "İncelemede", reddedildi: "Reddedildi", satista: "Yayında" };

/**
 * Ürünü yapay zekâ denetimine gönderir ve anlık sonucu döndürür: { status, moderation_status, reason?, pending? }.
 * Başarısız olursa sessizce null döner: ürün 'incelemede' kalır, zamanlayıcı yeniden dener.
 */
export async function requestProductReview(productId) {
  if (!isConfigured || !productId) return null;
  try {
    const call = supabase.functions.invoke("urun-denetim", { body: { product_id: productId } });
    const { data, error } = await Promise.race([call, new Promise((_, rej) => setTimeout(() => rej(new Error("zaman aşımı")), 55000))]);
    if (error || !data || typeof data.status !== "string") return null;
    return data;
  } catch { return null; }
}

/** Satıcının kendi ürünleri için moderasyon notu (ret nedeni): { [id]: { moderation_status, moderation_reason } } */
export async function moderationNotes(ids) {
  if (!isConfigured || !state.user || !ids?.length) return {};
  try {
    const rows = await supabase.from("products").select("id,moderation_status,moderation_reason").in("id", ids).then(ok);
    return Object.fromEntries((rows || []).map((r) => [r.id, r]));
  } catch { return {}; }
}

export const adminModerationQueue = () => supabase.rpc("admin_moderation_queue").then(ok);
export const adminModerationRecent = () => supabase.rpc("admin_moderation_recent").then(ok);
export const adminModerateProduct = (id, decision, reason = null) =>
  supabase.rpc("admin_moderate_product", { p_id: id, p_decision: decision, p_reason: reason }).then(ok);

// ---------- Ürün sayfası güveni (20261206000033_urun_guven.sql) ----------
/** Satıcının ortanca yanıt süresi (dakika). Yeterli veri ya da migration yoksa null. */
export async function sellerResponseMinutes(sellerId) {
  if (!isConfigured) return null;
  try {
    const r = await supabase.rpc("seller_response_time", { p_seller: sellerId }).then(ok);
    const m = Number(r?.median_minutes);
    return Number.isFinite(m) && m >= 0 ? m : null;
  } catch { return null; }
}

// ---------- Satıcı paneli özeti ----------
// Yalnız satıcının kendi verisi: RLS'e uygun doğrudan sorgular (yeni SQL gerekmez).
// Ürün görüntülenme sayacı veri tabanında yok; bu yüzden özet "görüntülenme" içermez.
/**
 * { newOrders, toShip, earnedWeek, pendingPayout, live, inReview, rejected, unread } döndürür.
 * Net kazanç: online ödenen siparişte komisyon düşülür; elden satışta tutar olduğu gibi. Alan yüklenemezse null.
 */
export async function sellerWeekSummary(commissionRate = 0) {
  need();
  const uid = state.user.id;
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const net = (o) => {
    const gross = Number(o.quantity) * Number(o.unit_price);
    return o.payment_status === "yok" ? gross : gross * (1 - commissionRate);
  };
  const cols = "id,status,payment_status,payout_status,shipping_status,quantity,unit_price,created_at,confirmed_at,delivered_at,delivery";
  const [weekOrders, openOrders, prods, unread] = await Promise.all([
    supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "teklif").neq("status", "iptal").gte("created_at", weekAgo).then(ok).catch(() => null),
    supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "iptal")
      .or("and(payment_status.eq.odendi,payout_status.eq.bekliyor),and(payment_status.eq.odendi,shipping_status.is.null),and(payment_status.eq.odendi,shipping_status.eq.hazirlaniyor)").then(ok).catch(() => null),
    supabase.from("products").select("status").eq("seller_id", uid).in("status", ["satista", "incelemede", "reddedildi"]).then(ok).catch(() => null),
    unreadCount().catch(() => null),
  ]);
  const doneWeek = await supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "iptal")
    .or(`and(payout_status.eq.onaylandi,confirmed_at.gte.${weekAgo}),and(status.eq.teslim_edildi,payment_status.eq.yok,delivered_at.gte.${weekAgo})`).then(ok).catch(() => null);
  const sum = (rows) => Math.round(rows.reduce((t, o) => t + net(o), 0) * 100) / 100;
  const count = (st) => (prods ? prods.filter((p) => p.status === st).length : null);
  return {
    newOrders: weekOrders ? weekOrders.length : null,
    toShip: openOrders ? openOrders.filter((o) => o.payment_status === "odendi" && o.shipping_status !== "kargoda" && o.shipping_status !== "teslim_edildi").length : null,
    pendingPayout: openOrders ? sum(openOrders.filter((o) => o.payment_status === "odendi" && o.payout_status === "bekliyor")) : null,
    earnedWeek: doneWeek ? sum(doneWeek) : null,
    live: count("satista"), inReview: count("incelemede"), rejected: count("reddedildi"),
    unread,
  };
}

// ---------- Kazançlarım / Hakediş (#/kazanclarim) ----------
// Satıcı yalnızca kendi siparişlerini görür (RLS). Alıcının adresi / telefonu bilerek ÇEKİLMEZ (shipping_address yok).
const EARNINGS_COLS = "id,conversation_id,status,payment_status,payout_status,shipping_status,dispute_status,quantity,unit_price,discount_amount,created_at,paid_at,shipped_at,confirmed_at,delivered_at,auto_confirmed,products(title),conversations(product_title)";
export async function myEarningsOrders() {
  need();
  if (!state.user) return [];
  const rows = await supabase.from("orders").select(EARNINGS_COLS).eq("seller_id", state.user.id)
    .neq("status", "teklif").order("created_at", { ascending: false }).limit(300).then(ok);
  return (rows || []).map(({ products, conversations, ...o }) => ({
    ...o,
    product_title: products?.title || conversations?.product_title || o.product_title || "Ürün",
  }));
}

// ---------- Hata izleme (20261206000034_error_log.sql) ----------
export const adminClientErrors = (limit = 100) => supabase.rpc("admin_client_errors", { p_limit: limit }).then(ok);
export const adminClearClientErrors = () => supabase.rpc("admin_clear_client_errors").then(ok);

// ---------- Ürün görüntülenme sayacı (20261206000039_product_views.sql) ----------
// Kişi/IP/cihaz saklanmaz; yalnız ürün + gün başına toplam. Sayım hatası sayfayı asla bozmaz.
export const trackProductView = (productId) => (isConfigured ? supabase.rpc("track_product_view", { p_product_id: productId }).then(({ error }) => !error, () => false) : Promise.resolve(false));
/** Satıcının kendi ürünleri: [{ product_id, day: "YYYY-MM-DD", views }] (son p_days gün). */
export const myViewStats = (days = 14) => { need(); return supabase.rpc("my_view_stats", { p_days: days }).then(ok); };

// ==============================================================
// Kuponlar (satıcı kuponu + ilk sipariş indirimi) — docs/kupon.md
// İndirimin GERÇEK hesabı sunucudadır ("odeme" Edge Function); aşağıdakiler yalnız önizleme ve yönetim içindir.
// =====================================================================
/** Kuponu doğrular (önizleme): { valid, discount, message, auto }. Kod boşsa "otomatik ilk sipariş" kuponuna bakar. */
export const validateCoupon = (code, items) =>
  supabase.rpc("validate_coupon", { p_code: code || "", p_items: items.map((i) => ({ product_id: i.product_id, qty: i.qty })) }).then(ok);

/** Satıcının herkese açık ilk sipariş indirimi: { type, value, min_basket } ya da null (KOD dönmez). */
export const firstOrderOffer = (sellerId) =>
  supabase.rpc("first_order_offer", { p_seller: sellerId }).then(ok).catch(() => null);

/** Kartla ödeme: sepet + adres + (varsa) kupon KODU. İndirim tutarı gönderilmez; sunucu hesaplar. */
export const startCouponCheckout = (items, address, couponCode) =>
  payFn({ mode: "checkout", items, address, coupon_code: couponCode || "", return_url: location.origin + location.pathname });

export async function myCoupons() {
  need();
  return supabase.from("coupons").select("*").eq("seller_id", state.user.id).order("created_at", { ascending: false }).then(ok);
}
export async function createCoupon(f) {
  need();
  return supabase.from("coupons").insert({
    seller_id: state.user.id, code: f.code, type: f.type, value: f.value, min_basket: f.min_basket || null, max_uses: f.max_uses || null,
    per_user_limit: f.per_user_limit || 1, first_order_only: !!f.first_order_only, auto_apply: !!f.auto_apply,
    expires_at: f.expires_at || null,
  }).select("*").single().then(ok);
}
export const setCouponActive = (id, active) => supabase.from("coupons").update({ active: !!active }).eq("id", id).then(ok);

/** sellerWeekSummary ile aynı; fark: kupon indirimi (discount_amount) düşülmüş ÖDENEN tutar üzerinden net kazanç. */
export async function sellerWeekSummaryNet(commissionRate = 0) {
  need();
  const uid = state.user.id;
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const net = (o) => {
    const gross = Number(o.quantity) * Number(o.unit_price) - Number(o.discount_amount || 0);
    return o.payment_status === "yok" ? gross : gross * (1 - commissionRate);
  };
  const cols = "id,status,payment_status,payout_status,shipping_status,quantity,unit_price,discount_amount,created_at,confirmed_at,delivered_at,delivery";
  const [weekOrders, openOrders, prods, unread] = await Promise.all([
    supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "teklif").neq("status", "iptal").gte("created_at", weekAgo).then(ok).catch(() => null),
    supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "iptal")
      .or("and(payment_status.eq.odendi,payout_status.eq.bekliyor),and(payment_status.eq.odendi,shipping_status.is.null),and(payment_status.eq.odendi,shipping_status.eq.hazirlaniyor)").then(ok).catch(() => null),
    supabase.from("products").select("status").eq("seller_id", uid).in("status", ["satista", "incelemede", "reddedildi"]).then(ok).catch(() => null),
    unreadCount().catch(() => null),
  ]);
  const doneWeek = await supabase.from("orders").select(cols).eq("seller_id", uid).neq("status", "iptal")
    .or(`and(payout_status.eq.onaylandi,confirmed_at.gte.${weekAgo}),and(status.eq.teslim_edildi,payment_status.eq.yok,delivered_at.gte.${weekAgo})`).then(ok).catch(() => null);
  const sum = (rows) => Math.round(rows.reduce((t, o) => t + net(o), 0) * 100) / 100;
  const count = (st) => (prods ? prods.filter((p) => p.status === st).length : null);
  return {
    newOrders: weekOrders ? weekOrders.length : null,
    toShip: openOrders ? openOrders.filter((o) => o.payment_status === "odendi" && o.shipping_status !== "kargoda" && o.shipping_status !== "teslim_edildi").length : null,
    pendingPayout: openOrders ? sum(openOrders.filter((o) => o.payment_status === "odendi" && o.payout_status === "bekliyor")) : null,
    earnedWeek: doneWeek ? sum(doneWeek) : null,
    live: count("satista"), inReview: count("incelemede"), rejected: count("reddedildi"),
    unread,
  };
}

/** myPurchases ile aynı; fark: discount_amount da gelir (alışlarımda ödenen tutar gösterilsin). */
export async function myPurchasesNet() {
  need();
  return supabase.from("orders")
    .select("id,quantity,unit_price,discount_amount,status,delivery,promised_date,created_at,conversation_id,products(id,title,photos,category),conversations(product_title,product_category)")
    .eq("buyer_id", state.user.id).neq("status", "iptal").order("created_at", { ascending: false }).then(ok);
}

// ---------- Satın alma sonrası: yorumlar v2 + sipariş takibi (20261206000041_reviews_v2.sql) ----------
/** Yorum fotoğrafının herkese açık adresi ('review-photos' kovası) */
export function reviewPhotoUrl(path) {
  if (!path || !supabase || /^(https?:|data:|blob:|\/\/)/i.test(path)) return null;
  return supabase.storage.from("review-photos").getPublicUrl(path).data.publicUrl ?? null;
}

const REVIEW_COLS_V1 = "id,rating,comment,created_at,reviewer_id,seller_id,product_id,product_title";
const REVIEW_COLS_V2 = `${REVIEW_COLS_V1},photos,seller_reply,seller_replied_at`;
// Migration henüz uygulanmadıysa eski sütunlarla devam eder (fotoğraf / yanıt boş görünür)
async function fetchReviews(filter) {
  need();
  const run = (cols) => filter(supabase.from("reviews").select(cols)).order("created_at", { ascending: false }).limit(50).then(ok);
  let rows;
  try { rows = await run(REVIEW_COLS_V2); } catch { rows = await run(REVIEW_COLS_V1); }
  const names = await sellerNames([...new Set(rows.map((r) => r.reviewer_id))]).catch(() => ({}));
  return rows.map((r) => ({ seller_reply: null, seller_replied_at: null, ...r, photos: r.photos || [], reviewer_name: names[r.reviewer_id] || "Komşu" }));
}
export const sellerReviewsV2 = (sellerId) => fetchReviews((q) => q.eq("seller_id", sellerId));
export const productReviewsV2 = (productId) => fetchReviews((q) => q.eq("product_id", productId));

/** Puan dağılımı { 1..5: adet }; sunucu işlevi yoksa null (istemci, eldeki listeden hesaplar) */
export async function reviewRatingDist({ sellerId = null, productId = null } = {}) {
  if (!isConfigured) return null;
  const d = await supabase.rpc("review_rating_dist", { p_seller: sellerId, p_product: productId }).then(ok).catch(() => null);
  return d && typeof d === "object" ? { 1: +d[1] || 0, 2: +d[2] || 0, 3: +d[3] || 0, 4: +d[4] || 0, 5: +d[5] || 0 } : null;
}

/** Küçültülmüş (data URL) fotoğrafları yükler; yollar döner. Hata olursa yüklenenleri geri siler. */
export async function uploadReviewPhotos(orderId, dataUrls) {
  need();
  const uid = state.user.id;
  const paths = [];
  try {
    for (const [i, dataUrl] of dataUrls.entries()) {
      const blob = await dataUrlToBlob(dataUrl);
      const path = `${uid}/${orderId}/${i + 1}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      await supabase.storage.from("review-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }).then(ok);
      paths.push(path);
    }
  } catch (e) {
    if (paths.length) await supabase.storage.from("review-photos").remove(paths).catch(() => {});
    throw e;
  }
  return paths;
}
export const removeReviewPhotos = (paths) => (paths?.length ? supabase.storage.from("review-photos").remove(paths).catch(() => {}) : Promise.resolve());

/** Yorum yaz (yalnız kendi teslim edilmiş siparişin; sunucu tetikleyicisi zorlar). photos: yüklenmiş yollar. */
export async function writeReviewV2(orderId, rating, comment, photos = []) {
  need();
  const row = { order_id: orderId, rating, comment: comment || null };
  if (photos.length) row.photos = photos;
  return supabase.from("reviews").insert(row).then(ok);
}

/** Satıcı yanıtı (yalnız yorumun satıcısı, bir kez, 300 karakter; sunucu denetler) */
export const replyReview = (reviewId, text) => supabase.rpc("reply_review", { p_review_id: reviewId, p_text: text }).then(ok);

/** Sipariş takibi / değerlendirme için tek sipariş (RLS: yalnız alıcısı ve satıcısı). Adres bilerek çekilmez. */
export async function orderForTracking(orderId) {
  need();
  const cols = "id,conversation_id,product_id,item_title,buyer_id,seller_id,status,payment_status,payout_status,shipping_status,dispute_status,dispute_reason,delivery,quantity,unit_price,discount_amount,payout_status,cargo_company,tracking_no,created_at,paid_at,shipped_at,delivered_at,confirmed_at,auto_confirmed,products(id,title,photos,category),conversations(product_title,product_category)";
  const o = await supabase.from("orders").select(cols).eq("id", orderId).maybeSingle().then(ok);
  if (!o) return null;
  const otherId = o.buyer_id === state.user?.id ? o.seller_id : o.buyer_id;
  const [names, review] = await Promise.all([
    sellerNames([otherId]).catch(() => ({})),
    supabase.from("reviews").select(REVIEW_COLS_V1).eq("order_id", orderId).maybeSingle().then(ok).catch(() => null),
  ]);
  return { ...o, other_name: names[otherId] || "Komşu", review: review || null };
}

// ---------- Davet / satıcı kazanımı (migration 20261206000043) ----------
/** Kayıt sonrası davet kodunu uygular. Sunucu geçersiz kodu, kendi kodunu ve ikinci kullanımı sessizce yok sayar; davet edenin kimliği dönmez. */
export async function applyReferral(code) {
  need();
  await supabase.rpc("apply_referral", { p_code: code }).then(ok);
}

/** Davetimle katılanların YALNIZ sayısı. */
export async function referralCount() {
  need();
  return Number(await supabase.rpc("referral_count").then(ok)) || 0;
}

/** Kaldırılmamış ürün sayısım (ana sayfadaki "Siz de satın" kartı için hafif sorgu). */
export async function myProductCount() {
  need();
  const { count, error } = await supabase.from("products").select("id", { count: "exact", head: true })
    .eq("seller_id", state.user.id).neq("status", "kaldirildi");
  if (error) throw error;
  return count || 0;
}

// ---------- Canlı için yönetim araçları (20261206000044_admin_tools.sql) ----------
export const adminDailySummary = () => supabase.rpc("admin_daily_summary").then(ok);
export const adminUsers = (q = "", limit = 40) => supabase.rpc("admin_users", { p_q: q, p_limit: limit }).then(ok);
export const adminUserDetail = (userId) => supabase.rpc("admin_user_detail", { p_user: userId }).then(ok);
export const adminSuspendUser = (userId, reason) => supabase.rpc("admin_suspend_user", { p_user: userId, p_reason: reason }).then(ok);
export const adminUnsuspendUser = (userId, note = null) => supabase.rpc("admin_unsuspend_user", { p_user: userId, p_note: note }).then(ok);
export const adminDisputeList = (status = "acik") => supabase.rpc("admin_dispute_list", { p_status: status }).then(ok);
/** Para hareketi olmadan sorunu kapatır (kayıt + bildirim). */
export const adminResolveDispute = (orderId, note = null) => supabase.rpc("admin_resolve_dispute", { p_order_id: orderId, p_note: note }).then(ok);
/** İade ("refund") ya da satıcıya ödeme ("release"): "odeme" Edge Function'ının admin_dispute kipi (refundOrder / approveOrder). */
export const adminDisputeDecide = (orderId, decision, note = "") => payFn({ mode: "admin_dispute", order_id: orderId, decision, note });

/**
 * Onay kaydı (consents tablosu, migration 45): hangi metin, hangi sürüm, ne zaman. En iyi çaba: hata fırlatmaz,
 * kaydedilemezse işlem engellenmez (false döner). kind: kvkk | kullanim_kosullari | mesafeli_satis | on_bilgilendirme | iade | satici_sozlesmesi
 */
export async function recordConsent(kind, version, refId = null) {
  if (!isConfigured || !state.user) return false;
  const ref = typeof refId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(refId) ? refId : null;
  try {
    const { error } = await supabase.rpc("record_consent", { p_kind: kind, p_version: String(version).slice(0, 20), p_ref: ref });
    return !error;
  } catch { return false; }
}

// ---------- Aracılı kargo (satıcı adresi görmez; gönderiyi Femoria açar) ----------
/** Sipariş numarası: kargo paketinin üstüne yazılır; yöneticiyle konuşurken kullanılır. */
export const orderNo = (id) => "FM-" + String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
export const markPackReady = (orderId) => supabase.rpc("mark_pack_ready", { p_order_id: orderId }).then(ok);
export const confirmDropoff = (orderId) => supabase.rpc("confirm_dropoff", { p_order_id: orderId }).then(ok);
export const adminShipments = (status = "bekleyen") => supabase.rpc("admin_shipments", { p_status: status }).then(ok);
export const adminSetDropoff = (orderId, company, code) => supabase.rpc("admin_set_dropoff", { p_order_id: orderId, p_company: company, p_code: code }).then(ok);
export const adminSetTracking = (orderId, tracking) => supabase.rpc("admin_set_tracking", { p_order_id: orderId, p_tracking: tracking }).then(ok);
