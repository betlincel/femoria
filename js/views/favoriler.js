// Favorilerim — kullanıcının kalple işaretlediği ürünler (en son eklenen önce).
import { h, loading, emptyState, safeImageUrl, icon } from "../ui.js";
import { productGrid, breadcrumb } from "../components.js";
import { listFavoriteProducts, isFavorite, loadFavorites } from "../favorites.js";
import { requireAuth } from "../router.js";
import { myFollowedSellers } from "../api.js";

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

  const draw = () => {
    // Bu sayfada kalbi kaldırılan ürün listeden düşer
    const shown = items.filter((p) => isFavorite(p.id));
    list.replaceChildren(shown.length
      ? productGrid(shown)
      : h("div", { class: "bg-white border border-line rounded-2xl" }, empty("heart", "Henüz favoriniz yok",
          "Beğendiğiniz ürünlerdeki kalbe dokunun, hepsi burada sizi beklesin.",
          h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/urunler" }, "Ürünlere göz atın"))));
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
  } catch (e) {
    console.error("[Favoriler]", e);
    list.replaceChildren(h("div", { class: "card" }, empty("alert", "Favoriler yüklenemedi", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", onclick: () => { root.replaceChildren(); render(root, { query }); } }, "Yeniden dene"))));
    return;
  }
  // Takip ettiğim satıcılar
  myFollowedSellers().then((r) => { sellers = r; drawSellers(); }).catch(() => { sellers = []; drawSellers(); });

  const onFav = () => draw();
  window.addEventListener("femoria:fav", onFav);
  return () => window.removeEventListener("femoria:fav", onFav);
}
