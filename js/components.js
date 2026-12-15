// Ekranlar arasında paylaşılan bileşenler.
import { h, formatPrice, formatDistance, toast, sheet, icon, withIcon, emptyState } from "./ui.js";
import { categoryBadge, categoryPlaceholder } from "./category-art.js";
import { hasAiNote } from "./ai-images.js";
import { photoUrl, photoThumb, photoSrcset, getLocations } from "./api.js";
import { state, hasLocationConsent, recordLocationConsent } from "./store.js";
import { LOCATION_SUMMARY } from "./kvkk.js";
import { isFavorite, toggleFavorite } from "./favorites.js";
import { addToCart, inCart } from "./cart.js";
import { requireAuth } from "./router.js";
import { loadProvinces, loadNeighbourhoods, normalizeTr, locateSelection, nearestProvince } from "./tr-locations.js";

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Küçük "zıplama": kalp, rozet, onay düğmesi için. Hareket azaltma tercihine saygı duyar. */
export function pop(el, scale = 1.28) {
  if (!el || calm() || !el.animate) return;
  el.animate([{ transform: "scale(1)" }, { transform: `scale(${scale})`, offset: 0.4 }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.3,1.6,.5,1)" });
}

/** Görsel yüklenince yumuşakça belirir; yüklenmezse (hata) görünür kalır. */
export function softImage(img) {
  if (calm() || img.complete) return img;
  img.classList.add("opacity-0", "transition-opacity", "duration-500");
  const show = () => img.classList.remove("opacity-0");
  img.addEventListener("load", show, { once: true });
  img.addEventListener("error", show, { once: true });
  return img;
}

/** Boş / hata durumu: .empty biçimi tw-scope içinde sıfırlandığı için başlık ve metin burada elle biçimlenir. */
export function emptyBlock(iconName, title, text, action) {
  const el = emptyState(iconName, title, text, null);
  el.querySelector("h3")?.classList.add("font-display", "text-xl", "font-semibold", "text-ink", "mt-1", "mb-1.5");
  el.querySelector("p")?.classList.add("text-[15px]", "leading-relaxed", "text-muted", "max-w-xs", "mx-auto");
  if (action) el.append(h("div", { class: "mt-5 flex flex-col items-center gap-2" }, action));
  return el;
}

export const PILL = "inline-flex items-center justify-center gap-2 min-h-[48px] px-7 rounded-full text-base font-semibold transition-all active:scale-[0.98] motion-reduce:transition-none";
export const PILL_PRIMARY = `${PILL} bg-wine text-white hover:bg-wine-hover`;
export const PILL_SECONDARY = `${PILL} border border-line bg-white text-ink hover:border-wine hover:text-wine`;

const hasPrice = (p) => Number(p?.price) > 0;

/** Taze fiyat düşüşü (14 gün içinde ve eski fiyat şimdikinden yüksek). Sütunlar yoksa null. */
export function priceDrop(p) {
  const now = Number(p?.price), old = Number(p?.old_price);
  if (!(now > 0) || !(old > now) || !p?.price_dropped_at) return null;
  const at = Date.parse(p.price_dropped_at);
  if (!Number.isFinite(at) || Date.now() - at > 14 * 864e5) return null;
  return { old, diff: Math.round((old - now) * 100) / 100, pct: Math.max(1, Math.round((1 - now / old) * 100)) };
}

export function pageTitle(text, { back } = {}) {
  return h("div", { class: "page-title" },
    back ? h("button", { class: "back-btn", "aria-label": "Geri", onclick: () => (typeof back === "function" ? back() : history.back()) }, icon("chevron-left")) : null,
    h("h1", {}, text),
  );
}

export function productPhoto(product, cls = "ph") {
  const url = photoUrl(product.photos?.[0]);
  return url
    ? softImage(h("img", { class: cls, src: url, alt: product.title, loading: "lazy", decoding: "async" }))
    : h("div", { class: cls, "aria-hidden": "true" }, categoryBadge(product.category, { size: 64 }));
}

// ---------- Favori (kalp) düğmesi ----------
function paintFav(btn) {
  const on = isFavorite(btn.dataset.fav);
  btn.classList.toggle("is-fav", on);
  btn.setAttribute("aria-pressed", String(on));
  const label = on ? "Favorilerden çıkar" : "Favorilere ekle";
  btn.setAttribute("aria-label", label);
  btn.title = label;
  const text = btn.querySelector(".fav-text");
  if (text) text.textContent = on ? "Favorilerde" : "Favorilere ekle";
}
window.addEventListener("femoria:fav", () => document.querySelectorAll("[data-fav]").forEach(paintFav));

/** Kalp düğmesi. withText: yanında "Favorilere ekle / Favorilerde" yazar (ürün sayfası). */
export function favButton(productId, { cls = "", withText = false, bare = false } = {}) {
  const btn = h("button", {
    type: "button", class: `${bare ? "" : "fav-btn "}${cls}`, "data-fav": productId,
    onclick: async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!state.user) { toast("Favorilere eklemek için önce giriş yapın."); requireAuth(location.hash.slice(1) || "/"); return; }
      try {
        const on = await toggleFavorite(productId);
        if (on) pop(btn.querySelector("svg"), 1.35);
        toast(on ? "Favorilere eklendi." : "Favorilerden çıkarıldı.");
      } catch (err) {
        console.error("[Favoriler]", err);
        toast("Favori kaydedilemedi. Birazdan yeniden deneyin.");
      }
    },
  }, icon("heart", withText ? 20 : 18), withText ? h("span", { class: "fav-text" }) : null);
  paintFav(btn);
  return btn;
}

// ---------- Sepete ekle ----------
/** Ürünü sepete ekler; sepette olduğunu bildirir ve "Sepete git" kısayolu verir. */
export function addProductToCart(p) {
  if (state.user?.id && state.user.id === p.seller_id) { toast("Kendi ürününüzü sepete ekleyemezsiniz."); return false; }
  if (p.status && p.status !== "satista") { toast("Bu ürün artık satışta değil."); return false; }
  try {
    const qty = addToCart(p);
    toast(qty > 1 ? `Sepette ${qty} adet oldu.` : "Sepete eklendi.");
    ["cart-count", "cart-count-nav"].forEach((id) => pop(document.getElementById(id), 1.4));
    return true;
  } catch (e) {
    toast(e.code === "full" ? "Sepetiniz dolu. Önce sepettekileri sipariş edin."
      : e.code === "stock" ? (e.max ? `Stokta ${e.max} adet var; hepsi sepetinizde.` : "Bu ürünün stoğu tükendi.")
      : "Sepete eklenemedi.");
    return false;
  }
}

/** Kartlardaki küçük "sepete ekle" düğmesi */
function cartPlusButton(p) {
  return h("button", {
    type: "button", "aria-label": `${p.title}: sepete ekle`, title: "Sepete ekle",
    class: "w-11 h-11 -mr-1 rounded-full bg-wine-soft text-wine hover:bg-wine hover:text-white hover:shadow-sm active:scale-90 flex items-center justify-center shrink-0 transition-all duration-200 cursor-pointer",
    onclick: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (addProductToCart(p)) {
        const b = e.currentTarget;
        pop(b, 1.18);
        b.replaceChildren(icon("check", 20));
        setTimeout(() => b.isConnected && b.replaceChildren(icon("bag", 20)), 1100);
      }
    },
  }, icon("bag", 20));
}

/** Ürün sayfasındaki büyük "Sepete ekle" düğmesi; sepetteyse "Sepette (n) · Sepete git" */
export function cartButton(p) {
  const BASE = "w-full min-h-[50px] px-7 rounded-full text-base font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer";
  const btn = h("button", { type: "button", class: `${BASE} bg-wine text-white hover:bg-wine-hover`, "data-highlight": "sepete-ekle" });
  const paint = () => {
    const it = inCart(p.id);
    btn.replaceChildren(icon("cart"), it ? `Sepette (${it.qty}) · Sepete git` : "Sepete ekle");
    btn.className = `${BASE} ${it ? "bg-white text-wine border border-wine hover:bg-wine-soft" : "bg-wine text-white hover:bg-wine-hover"}`;
  };
  btn.onclick = () => {
    if (inCart(p.id)) { location.hash = "#/sepet"; return; }
    if (addProductToCart(p)) paint();
  };
  const onCart = () => btn.isConnected ? paint() : window.removeEventListener("femoria:cart", onCart);
  window.addEventListener("femoria:cart", onCart);
  paint();
  return btn;
}

/** Satıcı puanı: 5 yıldız + ortalama + yorum sayısı; puan yoksa "Yeni satıcı". Tek satır, sarmaz. */
export function sellerStars(rating, reviews, { size = "text-sm" } = {}) {
  const r = Number(rating) || 0, n = Number(reviews) || 0;
  if (!(r > 0 && n > 0)) return h("div", { class: "flex items-center gap-1 text-xs text-muted whitespace-nowrap min-w-0" }, h("span", { class: `${size} leading-none text-[#D9CDD2]`, "aria-hidden": "true" }, "★"), h("span", { class: "truncate" }, "Yeni satıcı"));
  const full = Math.min(5, Math.round(r));
  return h("div", { class: "flex items-center gap-1 text-xs text-muted whitespace-nowrap min-w-0", "aria-label": `5 üzerinden ${r.toFixed(1)} puan, ${n} değerlendirme` },
    h("span", { class: `${size} leading-none tracking-tighter shrink-0`, "aria-hidden": "true" },
      h("span", { class: "text-[#E2A100]" }, "★".repeat(full)), h("span", { class: "text-[#D9CDD2]" }, "★".repeat(5 - full))),
    h("span", { class: "font-semibold text-ink tabular-nums" }, r.toFixed(1).replace(".", ",")), h("span", { class: "tabular-nums" }, `(${n})`));
}

const DELIVERY_LABEL = { kargo: "Kargo", elden: "Elden", ikisi: "Kargo + Elden" };

export function productCard(p) {
  const url = photoThumb(p.photos?.[0], 400);
  const srcset = photoSrcset(p.photos?.[0]);
  const own = !!(state.user?.id && state.user.id === p.seller_id);
  const sold = !!(p.status && p.status !== "satista") || (p.stock != null && Number(p.stock) <= 0);
  const aiEdited = hasAiNote(p.description);
  const rating = Number(p.seller_rating) || 0, reviews = Number(p.seller_review_count) || 0;
  const place = [p.district, p.city].filter(Boolean)[0] || "";
  const stock = p.stock != null ? Number(p.stock) : null;
  const lastOnes = !sold && stock != null && stock > 0 && stock <= 3;
  const ageDays = (Date.now() - new Date(p.published_at || p.created_at || 0).getTime()) / 864e5;
  const isNew = !sold && !lastOnes && ageDays >= 0 && ageDays <= 7;
  const dLabel = DELIVERY_LABEL[p.delivery];
  const drop = sold ? null : priceDrop(p);
  const tag = sold ? ["Satıldı", "bg-ink/90 text-white"] : lastOnes ? [stock === 1 ? "Son 1 adet" : `Son ${stock} adet`, "bg-[#9A2E2E] text-white"] : isNew ? ["Yeni", "bg-wine text-white"] : null;
  const goto = (e) => { e.preventDefault(); location.hash = `#/urun/${p.id}`; };
  return h("article", {
    class: `tw-scope group bg-white rounded-none border border-line overflow-hidden flex flex-col min-w-0 transition-all duration-300 ease-out motion-reduce:transition-none ${sold ? "opacity-90" : "hover:shadow-[0_12px_28px_-8px_rgba(110,30,57,0.14)] hover:border-wine/35"}`,
    "data-card-state": sold ? "sold" : own ? "seller-owned" : "default",
  },
    h("div", { class: "relative aspect-[4/5] bg-surface overflow-hidden" },
      h("a", { href: `#/urun/${p.id}`, class: "block w-full h-full active:opacity-90 transition-opacity", "aria-label": `${p.title} detayını aç` },
        url ? softImage(h("img", { src: url, ...(srcset ? { srcset, sizes: "(min-width: 1024px) 25vw, 50vw" } : {}), width: 400, height: 500, alt: p.title, loading: "lazy", decoding: "async", class: `w-full h-full object-cover transition-transform duration-500 ease-out motion-reduce:transition-none ${sold ? "opacity-55 grayscale-[40%]" : "group-hover:scale-105"}` }))
          : categoryPlaceholder(p.category, p.title)),
      tag ? h("span", { class: `absolute top-2 left-2 px-2 py-0.5 rounded-none text-[11px] font-semibold shadow-xs pointer-events-none ${tag[1]}` }, tag[0]) : null,
      dLabel && !sold ? h("span", { class: "absolute bottom-2 left-2 inline-flex items-center px-2 py-0.5 rounded-full bg-white/95 text-ink text-[11px] font-medium shadow-xs pointer-events-none" }, dLabel) : null,
      aiEdited && !sold ? h("span", { title: "Bu ürünün görselleri yapay zeka ile düzenlenmiştir.", "aria-label": "Yapay zeka ile düzenlenmiş görsel", class: "absolute bottom-2 right-2 w-6 h-6 inline-flex items-center justify-center rounded-full bg-white/95 text-wine shadow-xs pointer-events-none" }, icon("sparkles", 13)) : null,
      own ? null : favButton(p.id, { bare: true, cls: "absolute top-1 right-1 w-11 h-11 rounded-full flex items-center justify-center text-ink/80 hover:text-wine active:scale-90 transition-all duration-200 cursor-pointer [&.is-fav]:text-wine [&.is-fav_svg]:fill-wine [&_svg]:drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" })),
    h("div", { class: "p-2.5 sm:p-4 flex flex-col flex-1 gap-1.5 min-w-0" },
      own ? h("div", { class: "text-xs font-semibold text-wine" }, "Sizin ürününüz")
        : place ? h("div", { class: "text-xs text-muted truncate" }, place) : null,
      h("a", { href: `#/urun/${p.id}`, class: "block", onclick: goto },
        h("h3", { class: "text-sm sm:text-base font-semibold text-ink leading-snug line-clamp-2 break-words min-h-[2.5rem] sm:min-h-[2.75rem] group-hover:text-wine transition-colors" }, p.title)),
      sellerStars(rating, reviews),
      h("div", { class: "meta empty:hidden" }),
      drop ? h("div", { class: "inline-flex w-fit max-w-full items-center gap-1 rounded-full bg-[#F8E4EA] px-2 py-0.5 text-[11px] font-semibold text-[#9A2E4F]" },
        icon("tag", 12), h("span", { class: "truncate" }, `Fiyatı düştü %${drop.pct}`), h("span", { class: "sr-only" }, " indirim")) : null,
      h("div", { class: "mt-auto pt-1.5 flex items-center justify-between gap-2" },
        hasPrice(p)
          ? h("span", { class: "min-w-0 flex flex-wrap items-baseline gap-x-1.5" },
              h("span", { class: `text-base sm:text-lg font-bold tabular-nums whitespace-nowrap ${sold ? "text-[#6F6267] line-through" : drop ? "text-[#9A2E4F]" : "text-wine"}` }, formatPrice(p.price)),
              drop ? h("span", { class: "text-xs tabular-nums whitespace-nowrap text-[#6F6267] line-through", "aria-label": `Eski fiyat ${formatPrice(drop.old)}` }, formatPrice(drop.old)) : null)
          : h("span", { class: "text-sm font-medium text-muted" }, "Fiyat sorulur"),
        sold ? h("span", { class: "w-11 h-11 rounded-full bg-[#F3EFF0] text-[#6F6267] flex items-center justify-center shrink-0", title: "Satıldı" }, icon("bag", 20))
          : own ? h("a", { href: `#/urun/${p.id}`, "aria-label": `${p.title}: sizin ürününüz, ilanı görüntüle`, title: "Sizin ürününüz", class: "w-11 h-11 rounded-full border border-line bg-surface text-wine flex items-center justify-center shrink-0 active:scale-95 transition-all" }, icon("home", 20))
          : cartPlusButton(p))),
  );
}

// Yatay kaydırılan ürün bandı (telefonda parmakla, masaüstünde oklarla)
export function productRow(items, label = "Ürünler") {
  const rail = h("div", { class: "tw-scope flex gap-3 sm:gap-5 overflow-x-auto pb-3 snap-x snap-mandatory no-scrollbar", role: "list", "aria-label": label, tabindex: "0" },
    items.map((p) => h("div", { class: "w-[172px] sm:w-[260px] lg:w-[calc((100%_-_60px)/4)] xl:w-[calc((100%_-_80px)/5)] shrink-0 snap-start", role: "listitem" }, productCard(p))));
  const step = (dir) => rail.scrollBy({ left: dir * rail.clientWidth * 0.9, behavior: "smooth" });
  const btnCls = "tw-scope w-10 h-10 rounded-full border border-line bg-white text-ink flex items-center justify-center hover:border-wine hover:text-wine disabled:opacity-35 disabled:hover:border-line disabled:hover:text-ink transition-colors cursor-pointer";
  const prev = h("button", { type: "button", class: btnCls, "aria-label": "Önceki ürünler", onclick: () => step(-1) }, icon("chevron-left", 20));
  const next = h("button", { type: "button", class: btnCls, "aria-label": "Sonraki ürünler", onclick: () => step(1) }, icon("chevron-right", 20));
  const arrows = h("div", { class: "tw-scope hidden md:flex items-center gap-2" }, prev, next);
  const paint = () => {
    const max = rail.scrollWidth - rail.clientWidth - 2;
    prev.disabled = rail.scrollLeft <= 2;
    next.disabled = rail.scrollLeft >= max;
    arrows.classList.toggle("md:hidden", max <= 0);
  };
  rail.addEventListener("scroll", paint, { passive: true });
  window.addEventListener("resize", paint);
  requestAnimationFrame(paint);
  return { rail, arrows, stop: () => window.removeEventListener("resize", paint) };
}

/** Ürün ızgarası: telefonda 1-2, tablette 3, masaüstünde 4 sütun */
export const productGrid = (items, { cols4 = true } = {}) =>
  h("div", { class: `tw-scope grid grid-cols-2 ${cols4 ? "md:grid-cols-3 lg:grid-cols-4" : "md:grid-cols-3 xl:grid-cols-4"} gap-2.5 sm:gap-5` }, items.map(productCard));

export function breadcrumb(...parts) {
  const out = [];
  parts.forEach(([label, href], i) => {
    if (i) out.push(icon("chevron-right"));
    out.push(href ? h("a", { href }, label) : h("span", { "aria-current": "page" }, label));
  });
  return h("nav", { class: "breadcrumb", "aria-label": "Konumunuz" }, out);
}

export function categoryTiles(categories, { selected = null, onSelect, hrefFor } = {}) {
  return h("div", { class: "tiles", role: "list" },
    categories.map((c) => {
      const props = {
        class: "tile", role: "listitem", "aria-pressed": String(selected === c.slug),
        "aria-label": c.name,
      };
      if (hrefFor) props.href = hrefFor(c);
      else props.onclick = () => onSelect?.(c);
      return h(hrefFor ? "a" : "button", { ...props, type: hrefFor ? null : "button" },
        h("span", {}, c.name));
    }),
  );
}

export function badgeChips(badges) {
  if (!badges?.length) return null;
  return h("div", { class: "badges" }, badges.map((b) => h("span", { class: "chip chip-ok", title: b.description }, icon("award"), b.name)));
}

// ---------- Konum: cihazdan, izinle ----------
// Akış: (ilk kez) kısa aydınlatma + açık rıza onayı → tarayıcının konum izni → konum alınır →
// mahalle adı bulunur → kaydedilir. İzin verilmezse nasıl açılacağı anlatılır; listeden seçim yedektir.

function nearest(locations, lat, lng) {
  let best = null, bestD = Infinity;
  for (const l of locations) {
    const d = (l.lat - lat) ** 2 + ((l.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bestD) { bestD = d; best = l; }
  }
  // ~3 km'den uzaksa bu mahalle listesi kullanıcının bölgesini kapsamıyor demektir
  return best && Math.sqrt(bestD) * 111 < 3 ? best : null;
}

const round3 = (x) => Math.round(x * 1000) / 1000; // ≈ 100 m

/** Yuvarlanmış konumdan mahalle / ilçe / il adı (OpenStreetMap Nominatim). Olmazsa null. */
async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=tr&lat=${round3(lat)}&lon=${round3(lng)}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const a = (await res.json()).address || {};
    const clean = (v) => (v ? String(v).replace(/\s+(Mahallesi|Mah\.?)$/i, "").trim() : null);
    const out = {
      city: a.province || a.state || a.city || null,
      district: a.town || a.county || a.city_district || a.district || a.municipality || null,
      neighborhood: clean(a.suburb || a.quarter || a.neighbourhood || a.village || a.hamlet),
    };
    return out.city || out.district || out.neighborhood ? out : null;
  } catch {
    return null;
  }
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject({ code: "unsupported" });
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  });
}

/**
 * Konumu cihazdan alır (gerekirse önce aydınlatma + rıza ekranı). Promise<location|null>
 * Kullanım: ürün yayınlama ("Ürün nerede?"). Alınan konum hiçbir yerde saklanmaz; yalnız ürüne yazılır.
 */
/**
 *   Ürün konumu seçilirken false verilir; konum yalnızca o ürüne yazılır.
 * opts.title: liste ekranının başlığı.
 */
export async function askLocation(opts = {}) {
  if (!hasLocationConsent()) {
    const choice = await consentSheet(opts);
    if (!choice) return null;          // vazgeçti
    if (choice !== "gps") return choice; // listeden mahalle seçti (konum nesnesi)
  }
  return captureLocation(opts);
}

/** Kısa aydınlatma + açık rıza onayı. Promise<"gps" | location (listeden) | null> */
function consentSheet(opts = {}) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const check = h("input", { type: "checkbox", id: "loc-consent", style: { width: "22px", height: "22px", flex: "0 0 auto", marginTop: "2px" } });
    const go = h("button", { class: "btn btn-primary btn-xl", disabled: true }, ...withIcon("map-pin", "Konumumu paylaş"));
    check.addEventListener("change", () => (go.disabled = !check.checked));
    const close = sheet("Konumunuzu paylaşır mısınız?", (closeSheet) => {
      go.addEventListener("click", async () => {
        await recordLocationConsent();
        closeSheet(); finish("gps");
      });
      return h("div", { class: "stack" },
        h("p", { class: "muted", style: { margin: 0 } }, "Size en yakın ürünleri gösterebilmemiz için konumunuza ihtiyacımız var. Paylaşmadan önce lütfen okuyun:"),
        h("dl", { class: "consent-list" },
          ...LOCATION_SUMMARY.flatMap(([q, a]) => [h("dt", {}, q), h("dd", {}, a)])),
        h("a", { href: "#/aydinlatma#konum", target: "_blank", rel: "noopener" }, "Aydınlatma metninin tamamını okuyun"),
        h("label", { for: "loc-consent", class: "row consent-check" },
          check,
          h("span", { style: { flex: "1" } }, "Aydınlatma metnini okudum. Konumumun yukarıdaki amaçlarla işlenmesine açık rıza veriyorum."),
        ),
        go,
        h("p", { class: "small muted center", style: { margin: 0 } }, "Düğmeye bastıktan sonra tarayıcınız da izin isteyecek; \"İzin ver\"i seçin."),
        h("button", { class: "btn btn-ghost", onclick: () => {
          done = true; // sayfa kapanınca "vazgeçti" sayılmasın
          closeSheet();
          pickLocation(opts).then((l) => resolve(l || null));
        } },
          "Konum paylaşmadan, mahallemi listeden seçeceğim"),
      );
    });
    // Arka plana dokunup kapatırsa
    const obs = new MutationObserver(() => { if (!document.querySelector(".sheet")) { obs.disconnect(); finish(null); } });
    obs.observe(document.getElementById("sheet-root"), { childList: true });
    void close;
  });
}

/** Tarayıcıdan konumu alır; başarısızsa nedenini anlatır. */
async function captureLocation(opts = {}) {
  const wait = sheet(null, h("div", { class: "status-screen" },
    h("div", { class: "icon-circle", "aria-hidden": "true" }, icon("map-pin")),
    h("p", {}, "Konumunuz alınıyor…"),
    h("p", { class: "small muted" }, "Tarayıcınız izin isterse \"İzin ver\"i seçin."),
  ));
  let pos;
  try {
    pos = await getPosition();
  } catch (err) {
    wait();
    return locationError(err, opts);
  }
  const lat = round3(pos.coords.latitude);
  const lng = round3(pos.coords.longitude);
  const names = (await reverseGeocode(lat, lng))
    || nearest(await getLocations().catch(() => []), lat, lng)
    || await nearestProvince(lat, lng).then((p) => (p ? { city: p.n } : null))
    || {};
  wait();
  const loc = { lat, lng, city: names.city ?? null, district: names.district ?? null, neighborhood: names.neighborhood ?? null, source: "gps" };
  const label = [loc.neighborhood, loc.district].filter(Boolean).join(", ");
  toast(label ? `Konumunuz alındı: ${label}` : "Konumunuz alındı.");
  return loc;
}

/** Konum alınamadığında: izin reddi / kapalı konum / zaman aşımı için yol gösterir. */
function locationError(err, opts = {}) {
  const denied = err?.code === 1;
  const unsupported = err?.code === "unsupported" || !window.isSecureContext;
  return new Promise((resolve) => {
    sheet(denied ? "Konum izni verilmedi" : "Konumunuz alınamadı", (close) => h("div", { class: "stack" },
      denied
        ? h("div", { class: "stack", style: { gap: "6px" } },
            h("p", { style: { margin: 0 } }, "Tarayıcınız konum iznini engellemiş. Açmak için:"),
            h("ol", { style: { margin: 0, paddingLeft: "1.2rem" } },
              h("li", {}, "Adres çubuğunun solundaki kilit (veya ayar) simgesine dokunun."),
              h("li", {}, "\"Konum\" iznini \"İzin ver\" yapın."),
              h("li", {}, "Sayfayı yenileyip tekrar deneyin."),
            ),
            h("p", { class: "small muted", style: { margin: 0 } }, "Telefonda cihazın konum (GPS) özelliğinin de açık olması gerekir."))
        : unsupported
          ? h("p", {}, "Bu tarayıcı konum paylaşmayı desteklemiyor ya da site güvenli bağlantıyla (https) açılmamış.")
          : h("p", {}, "Cihazınızın konum özelliği kapalı olabilir ya da sinyal zayıf. Konumu açıp tekrar deneyin."),
      h("button", { class: "btn btn-primary", onclick: () => { close(); captureLocation(opts).then(resolve); } }, ...withIcon("refresh", "Tekrar dene")),
      h("button", { class: "btn btn-secondary", onclick: () => { close(); pickLocation(opts).then(resolve); } }, ...withIcon("list", "Mahallemi listeden seçeceğim")),
    ));
  });
}

/**
 * İl → ilçe → mahalle listesinden seçim (konum izni vermeyenler için).
 * Türkiye'nin 81 ili, 973 ilçesi ve tüm mahalle/köyleri; her adımda arama kutusu.
 */
export function pickLocation(opts = {}) {
  return new Promise((resolve) => {
    let province = null, district = null, settled = false;
    const body = h("div", { class: "stack pick" });
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const closeFn = sheet(opts.title || "Konumunuzu seçin", body);
    // Kapatılırsa (dışarı dokunma / Esc) vazgeçti say
    const obs = new MutationObserver(() => { if (!body.isConnected) { obs.disconnect(); done(null); } });
    obs.observe(document.getElementById("sheet-root"), { childList: true });

    const crumbs = () => h("div", { class: "pick-crumbs" },
      h("button", { class: `chip ${!province ? "chip-brand" : ""}`, onclick: () => { province = null; district = null; draw(); } }, province ? province.n : "İl"),
      icon("chevron-right"),
      h("button", { class: `chip ${province && !district ? "chip-brand" : ""}`, disabled: !province, onclick: () => { district = null; draw(); } }, district || "İlçe"),
      icon("chevron-right"),
      h("span", { class: `chip ${district ? "chip-brand" : ""}` }, "Mahalle"),
    );

    /** Arama kutusu + filtrelenen düğme listesi */
    function searchList({ label, placeholder, items, onPick, extra = null, limit = 120 }) {
      const input = h("input", { class: "input", type: "search", placeholder, "aria-label": label, autocomplete: "off", enterkeyhint: "search" });
      const list = h("div", { class: "pick-list", role: "list" });
      const note = h("p", { class: "small muted center", style: { margin: 0 } });
      const render = () => {
        const q = normalizeTr(input.value);
        const found = q ? items.filter((it) => normalizeTr(it).includes(q)) : items;
        list.replaceChildren(...found.slice(0, limit).map((it) => h("button", { class: "btn btn-secondary", role: "listitem", onclick: () => onPick(it) }, it)));
        note.textContent = !found.length ? "Sonuç yok. Yazdığınızı kontrol edin."
          : found.length > limit ? `${found.length} sonuçtan ilk ${limit} tanesi gösteriliyor; daraltmak için yazın.` : "";
      };
      input.addEventListener("input", render);
      render();
      body.replaceChildren(crumbs(), h("label", { class: "sr-only" }, label), input, extra, list, note);
      setTimeout(() => input.focus({ preventScroll: true }), 50);
    }

    async function draw() {
      body.replaceChildren(crumbs(), statusScreenEl("Yükleniyor…"));
      let provinces;
      try { provinces = await loadProvinces(); }
      catch { body.replaceChildren(h("p", { class: "notice" }, icon("alert", 20), "Liste yüklenemedi. İnternet bağlantınızı kontrol edin.")); return; }

      if (!province) {
        return searchList({
          label: "İlinizi arayın", placeholder: "İlinizi yazın (ör. Trabzon)",
          items: provinces.map((p) => p.n),
          onPick: (n) => { province = provinces.find((p) => p.n === n); draw(); },
        });
      }
      if (!district) {
        return searchList({
          label: "İlçenizi arayın", placeholder: "İlçenizi yazın",
          items: province.d,
          onPick: (d) => { district = d; draw(); },
        });
      }
      let hoods = [];
      try { hoods = (await loadNeighbourhoods(province.k))[district] || []; } catch { /* ilçe merkeziyle devam edilebilir */ }
      searchList({
        label: "Mahallenizi arayın", placeholder: "Mahallenizi ya da köyünüzü yazın",
        items: hoods,
        onPick: (n) => finish(n),
        extra: h("button", { class: "btn btn-ghost", onclick: () => finish(null) }, ...withIcon("map-pin", `Mahallemi bulamadım, ${district} merkezini kullan`)),
      });
    }

    async function finish(neighborhood) {
      body.replaceChildren(statusScreenEl("Konumunuz bulunuyor…"));
      const knownLocations = await getLocations().catch(() => []);
      const pos = await locateSelection({ province, district, neighborhood, knownLocations });
      const loc = {
        lat: round3(pos.lat), lng: round3(pos.lng), city: province.n, district,
        neighborhood: neighborhood ? neighborhood.replace(/\s*\(.*\)$/, "") : null,
        precision: pos.precision, source: "liste",
      };
      settled = true;
      obs.disconnect();
      closeFn();
      const label = [loc.neighborhood, district, province.n].filter(Boolean).join(", ");
      toast(pos.precision === "il" ? `Kaydedildi: ${label}. Uzaklıklar ${province.n} merkezine göre yaklaşık hesaplanacak.` : `Kaydedildi: ${label}`, 5000);
      resolve(loc);
    }

    draw();
  });
}

function statusScreenEl(text) {
  return h("div", { class: "status-screen" }, h("div", { class: "icon-circle", "aria-hidden": "true" }, icon("refresh", 34, "spin")), h("p", {}, text));
}

// ---------- Başlıktaki konum düğmesi: "Nerede arıyorsunuz?" ----------
const PLACE_KEY = "femoria:browse_place";
export function getBrowsePlace() {
  try { return JSON.parse(localStorage.getItem(PLACE_KEY)) || {}; } catch { return {}; }
}
export function setBrowsePlace(place) {
  try { localStorage.setItem(PLACE_KEY, JSON.stringify(place || {})); } catch { /* gizli sekme */ }
  window.dispatchEvent(new CustomEvent("femoria:place", { detail: place || {} }));
}
export const placeLabel = (p) => {
  const name = [p?.district, p?.city].filter(Boolean).join(", ");
  if (p?.current) return `Mevcut konum · ${p.district || p.city || ""}`.trim();
  return name || "Tüm Türkiye";
};

/**
 * "Mevcut konumumu kullan": cihaz konumundan il ve ilçe bulunur (konum izni + aydınlatma onayıyla).
 * Konumun kendisi saklanmaz ve sunucuya gönderilmez; yalnızca il / ilçe adı cihazda hatırlanır.
 * Promise<{ city, district, current: true } | { city, district } (listeden seçildiyse) | null>
 */
export async function useCurrentPlace() {
  const loc = await askLocation();
  if (!loc) return null;
  if (!loc.city) {
    toast("Konumunuzdan il bulunamadı. İl ve ilçeyi listeden seçebilirsiniz.");
    return null;
  }
  const place = { city: loc.city, district: loc.district || null, current: loc.source === "gps" };
  setBrowsePlace(place);
  return place;
}

/** İl / ilçe seçtirir. Promise<{ city, district } | {} (Tüm Türkiye) | null (vazgeçti)> */
export function pickBrowsePlace() {
  return new Promise(async (resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const provinces = await loadProvinces().catch(() => []);
    const cur = getBrowsePlace();
    const ilSel = h("select", { class: "input", id: "pp-il" }, h("option", { value: "" }, "Tüm Türkiye"),
      ...provinces.map((p) => h("option", { value: p.n, selected: p.n === cur.city }, p.n)));
    const ilceSel = h("select", { class: "input", id: "pp-ilce" });
    const fillDistricts = (keep) => {
      const prov = provinces.find((p) => p.n === ilSel.value);
      ilceSel.replaceChildren(h("option", { value: "" }, "Tüm ilçeler"),
        ...(prov ? prov.d.map((d) => h("option", { value: d, selected: d === keep }, d)) : []));
      ilceSel.disabled = !prov;
    };
    fillDistricts(cur.district);
    ilSel.addEventListener("change", () => fillDistricts(null));
    const close = sheet("Nerede arıyorsunuz?", (closeSheet) => h("div", { class: "stack" },
      h("button", { class: "btn btn-secondary btn-xl", onclick: () => {
        settled = true; // pencere kapanınca "vazgeçti" sayılmasın
        closeSheet();
        useCurrentPlace().then(resolve);
      } }, ...withIcon("map-pin", "Mevcut konumumu kullan")),
      h("div", { class: "or-line" }, h("span", {}, "ya da il / ilçe seçin")),
      h("div", {}, h("label", { for: "pp-il" }, "İl"), ilSel),
      h("div", {}, h("label", { for: "pp-ilce" }, "İlçe"), ilceSel),
      h("button", { class: "btn btn-primary btn-xl", onclick: () => {
        const place = ilSel.value ? { city: ilSel.value, district: ilceSel.value || null } : {};
        setBrowsePlace(place); closeSheet(); done(place);
      } }, ...withIcon("bag", "Ürünleri göster")),
      h("button", { class: "btn btn-ghost", onclick: () => { setBrowsePlace({}); closeSheet(); done({}); } }, "Tüm Türkiye'yi göster"),
    ));
    const obs = new MutationObserver(() => { if (!document.getElementById("pp-il")) { obs.disconnect(); done(null); } });
    obs.observe(document.getElementById("sheet-root"), { childList: true });
    void close;
  });
}

/**
 * Sipariş adımları: Sepet → Adres → Ödeme → Onay. current: 0-3 (4 = hepsi tamam).
 * Telefonda yalnız geçerli adımın adı görünür (kompakt); ekran okuyucu hepsini okur.
 */
export function checkoutSteps(current, first = "Sepet") {
  const labels = [first, "Adres", "Ödeme", "Onay"];
  return h("ol", { class: "tw-scope list-none p-0 m-0 flex items-center gap-1.5 sm:gap-2 text-sm", "aria-label": "Sipariş adımları" },
    labels.map((l, i) => {
      const st = i < current ? "done" : i === current ? "now" : "next";
      return h("li", { class: `flex items-center gap-1.5 sm:gap-2 min-w-0 ${i < 3 ? (st === "now" ? "flex-[2_1_0%]" : "flex-1") : ""}`, "aria-current": st === "now" ? "step" : null },
        h("span", { class: `w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${st === "next" ? "bg-surface border border-line text-muted" : "bg-wine text-white"}`, "aria-hidden": "true" }, st === "done" ? icon("check", 14) : String(i + 1)),
        h("span", { class: `font-medium truncate ${st === "now" ? "text-ink" : "sr-only sm:not-sr-only " + (st === "next" ? "text-muted" : "text-ink")}` },
          l, st === "done" ? h("span", { class: "sr-only" }, " (tamamlandı)") : null),
        i < 3 ? h("span", { class: `flex-1 min-w-3 h-0.5 rounded-full ${i < current ? "bg-wine" : "bg-line"}`, "aria-hidden": "true" }) : null);
    }));
}

/** Telefonda ekran klavyesi açıkken (alan odakta ve görünür alan küçülmüşken) yapışık çubuğu gizler; klavye kapanınca geri gelir. */
export function hideBarOnKeyboard(bar, scope) {
  const vv = window.visualViewport;
  const typing = () => { const t = document.activeElement; return t instanceof HTMLElement && scope.contains(t) && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|radio|button|submit)$/.test(t.type || ""); };
  const update = () => bar.classList.toggle("invisible", !!vv && typing() && window.innerHeight - vv.height > 150);
  scope.addEventListener("focusin", update);
  scope.addEventListener("focusout", () => setTimeout(update, 50));
  vv?.addEventListener("resize", update);
  return () => { scope.removeEventListener("focusin", update); vv?.removeEventListener("resize", update); };
}
