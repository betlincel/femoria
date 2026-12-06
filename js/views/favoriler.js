// Favorilerim — kullanıcının kalple işaretlediği ürünler (en son eklenen önce).
import { h, loading, emptyState, safeImageUrl, icon } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { productGrid, breadcrumb } from "../components.js";
import { listFavoriteProducts, isFavorite, loadFavorites } from "../favorites.js";
import { requireAuth } from "../router.js";
import { myFollowedSellers, photoUrl } from "../api.js";
import { formatPrice } from "../ui.js";
import { shelf, byCategories, recentlyViewed, newest, isPriceDropped } from "../discover.js";

// tw-scope başlık sıfırlaması yüzünden boş durum başlığını elle biçimle
function empty(...a) {
  const el = emptyState(...a);
  el.querySelector("h3")?.classList.add("font-display", "text-xl", "text-ink", "mb-1");
  el.querySelector("p")?.classList.add("text-sm", "text-muted", "mb-4", "mx-auto", "max-w-[34ch]");
  return el;
}

export default async function render(root, { query } = {}) {
  if (!requireAuth("/favoriler")) return;
  let tab = query?.sekme === "saticilar" ? "saticilar" : "urunler";
  let items = [];
  let sellers = null;
  const tabsEl = h("div", { class: "grid grid-cols-2 p-1 rounded-xl bg-wine-soft md:max-w-md", role: "tablist" });
  const list = h("div", {}, loading());
  const followsEl = h("div", { hidden: true });
  const shownCount = () => items.filter((p) => isFavorite(p.id)).length;
  const drawTabs = () => tabsEl.replaceChildren(...[["urunler", `Ürünler${items.length ? ` (${shownCount()})` : ""}`], ["saticilar", `Satıcılar${sellers?.length ? ` (${sellers.length})` : ""}`]].map(([k, l]) =>
    h("button", { type: "button", role: "tab", "aria-selected": String(tab === k), class: `min-h-11 rounded-lg text-sm font-semibold text-center transition-all ${tab === k ? "bg-white text-wine shadow-sm" : "text-muted"}`, onclick: () => { tab = k; show(); } }, l)));
  const show = () => { list.hidden = tab !== "urunler"; followsEl.hidden = tab !== "saticilar"; drawTabs(); };
  root.append(h("div", { class: "tw-scope space-y-4 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[120px] md:pb-8" },
    h("div", { class: "hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Favorilerim"])),
    h("h1", { class: "font-display text-2xl sm:text-3xl font-semibold text-ink pt-1" }, "Favorilerim"),
    tabsEl, list, followsEl));
  show();

  // Satışta mı? (satıldı / kaldırıldı / stoğu bitti)
  const onSale = (p) => p.status === "satista" && !(p.stock != null && Number(p.stock) <= 0);
  let disc = null; // keşif önerileri (favori ürün yokken)
  const stoppers = [];
  const draw = () => {
    stoppers.splice(0).forEach((s) => s());
    // Bu sayfada kalbi kaldırılan ürün listeden düşer
    const shown = items.filter((p) => isFavorite(p.id));
    const live = shown.filter(onSale), gone = shown.filter((p) => !onSale(p));
    const dropped = live.filter(isPriceDropped);
    const low = live.filter((p) => p.stock != null && Number(p.stock) > 0 && Number(p.stock) <= 3);
    const parts = [];
    const dropShelf = shelf("Fiyatı düşen favorileriniz", dropped, { sub: `${dropped.length} favorinizin fiyatı son 30 günde düştü. Kartlarda güncel fiyat yazıyor.` });
    if (dropShelf.el) { parts.push(dropShelf.el); stoppers.push(dropShelf.stop); }
    if (low.length) parts.push(h("section", { class: "rounded-2xl border border-line bg-white overflow-hidden", "aria-label": "Stoğu azalanlar" },
      h("div", { class: "px-4 pt-4 pb-2" },
        h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Stoğu azalanlar"),
        h("p", { class: "mt-1 text-sm text-muted m-0" }, "Satıcının elinde 3 ya da daha az adet kalmış favorileriniz.")),
      h("ul", { class: "list-none m-0 p-0 divide-y divide-line" }, low.map((p) => h("li", {},
        h("a", { href: `#/urun/${p.id}`, class: "flex items-center gap-3 px-4 min-h-[64px] py-2 active:bg-wine-soft transition-colors" },
          h("span", { class: "w-11 h-11 rounded-lg overflow-hidden bg-surface border border-line shrink-0 flex items-center justify-center text-muted" },
            p.photos?.[0] ? h("img", { src: photoUrl(p.photos[0]), alt: "", class: "w-full h-full object-cover" }) : icon(categoryIconName(p.category), 20)),
          h("span", { class: "flex-1 min-w-0" }, h("strong", { class: "block text-sm font-semibold text-ink truncate" }, p.title),
            h("span", { class: "block text-sm text-[#9A2E2E] font-medium" }, Number(p.stock) === 1 ? "Son 1 adet" : `Son ${p.stock} adet`)),
          h("span", { class: "text-sm font-bold text-wine tabular-nums shrink-0" }, formatPrice(p.price))))))));
    if (live.length) parts.push(productGrid(live));
    else if (!shown.length) parts.push(h("div", { class: "bg-white border border-line rounded-2xl" }, empty("heart", "Henüz favoriniz yok",
      "Beğendiğiniz ürünlerdeki kalbe dokunun, hepsi burada sizi beklesin.",
      h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/urunler" }, "Ürünlere göz atın"))));
    else parts.push(h("div", { class: "bg-white border border-line rounded-2xl" }, empty("heart", "Favorilerinizin hiçbiri şu an satışta değil",
      "Aşağıda satılanları görebilir, benzerleri için önerilere göz atabilirsiniz.")));
    if (gone.length) parts.push(h("section", { class: "space-y-3", "aria-label": "Satılanlar" },
      h("div", {}, h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Satılanlar"),
        h("p", { class: "mt-1 text-sm text-muted m-0" }, "Bu ürünler artık satışta değil. İsterseniz satıcının tezgâhına bakın.")),
      productGrid(gone)));
    if (!live.length && disc) {
      const rec = shelf("Beğenebileceğiniz el emekleri", disc.rec, { sub: "Baktığınız ve beğendiğiniz ürünlere yakın öneriler", href: "#/urunler?sirala=onerilen" });
      const seen = shelf("Son baktıklarınız", disc.recent, { sub: "Daha önce göz attığınız ürünler" });
      const fresh = shelf("Yeni eklenenler", disc.fresh, { sub: "Tezgâha bugünlerde konanlar", href: "#/urunler?sirala=yeni" });
      for (const x of [rec, seen, fresh]) if (x.el) { parts.push(x.el); stoppers.push(x.stop); }
    }
    list.replaceChildren(h("div", { class: "space-y-8" }, ...parts));
    drawTabs();
  };
  const drawSellers = () => {
    followsEl.replaceChildren(sellers.length
      ? h("div", { class: "bg-white border border-line rounded-2xl overflow-hidden" }, sellers.map((s) => h("a", { class: "flex items-center gap-3 px-4 min-h-[68px] border-t border-line first:border-t-0 active:bg-wine-soft transition-colors", href: `#/magaza/${s.id}` },
          h("span", { class: "shrink-0 w-12 h-12 rounded-full overflow-hidden bg-wine-soft text-wine font-bold grid place-items-center" }, safeImageUrl(s.avatar_url) ? h("img", { src: safeImageUrl(s.avatar_url), alt: "", class: "w-full h-full object-cover" }) : (s.full_name || "?")[0].toLocaleUpperCase("tr-TR")),
          h("span", { class: "flex-1 min-w-0" }, h("strong", { class: "block truncate" }, s.full_name || "Komşu"), s.bio ? h("span", { class: "block truncate text-xs text-muted" }, s.bio) : null),
          h("span", { class: "text-muted/60" }, icon("chevron-right", 18)))))
      : h("div", { class: "bg-white border border-line rounded-2xl" }, empty("users", "Henüz bir satıcı takip etmiyorsunuz", "Beğendiğiniz bir satıcının mağazasında \"Takip et\"e dokunun; yeni ürünlerini kaçırmazsınız.")));
    drawTabs();
  };

  try {
    await loadFavorites();
    items = await listFavoriteProducts();
    draw();
    // Önerileri arka planda getir: favori ürün kalmadıysa listenin altında görünür
    if (!items.some((p) => isFavorite(p.id) && onSale(p))) loadDisc();
  } catch (e) {
    console.error("[Favoriler]", e);
    list.replaceChildren(h("div", { class: "card" }, empty("alert", "Favoriler yüklenemedi", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", onclick: () => { root.replaceChildren(); render(root, { query }); } }, "Yeniden dene"))));
    return;
  }
  // Takip ettiğim satıcılar
  myFollowedSellers().then((r) => { sellers = r; drawSellers(); }).catch(() => { sellers = []; drawSellers(); });

  async function loadDisc() {
    if (disc) return;
    const recent = await recentlyViewed([], 12);
    const cats = [...items, ...recent].map((p) => p.category);
    const have = new Set(items.map((p) => p.id));
    const [rec, fresh] = await Promise.all([byCategories(cats, [...have, ...recent.map((p) => p.id)], 12), newest([...have], 12)]);
    const recIds = new Set(rec.map((p) => p.id));
    disc = { rec, recent, fresh: fresh.filter((p) => !recIds.has(p.id)) };
    if (!destroyed) draw();
  }
  let destroyed = false;
  const onFav = () => { draw(); if (!disc && !items.some((p) => isFavorite(p.id) && onSale(p))) loadDisc(); };
  window.addEventListener("femoria:fav", onFav);
  return () => { destroyed = true; stoppers.splice(0).forEach((s) => s()); window.removeEventListener("femoria:fav", onFav); };
}
