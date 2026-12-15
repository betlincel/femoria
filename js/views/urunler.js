// Ürünler — konum sormadan bütün ürünleri gösterir. Yandaki panel açılır kapanır bölümlerden oluşur:
//   Kategori (ana + alt kategori, çoklu seçim) · Konum (il / ilçe / mevcut konum) · Fiyat · Teslimat · Satıcı.
// Sağ üstte sıralama (önerilen, en düşük / yüksek fiyat, en yeniler, en çok satan, en favoriler, en çok değerlendirilen).
// Seçilen filtreler etiket olarak listenin üstünde görünür; hepsi adres çubuğuna yazılır, paylaşılabilir:
//   #/urunler?kategori=recel,orgu&il=…&min=…&max=…&teslim=kargo&guvenli=1&puan=4&sirala=ucuz&q=…
import { h, loading, emptyState, micButton, toast, icon, withIcon } from "../ui.js";
import { getCategories, categoryTree, categoryOf, categoryPath, listProducts, hasListing, logSearchRequest, track } from "../api.js";
import { productGrid, breadcrumb, setBrowsePlace, useCurrentPlace, emptyBlock, PILL_PRIMARY, PILL_SECONDARY } from "../components.js";
import { loadProvinces } from "../tr-locations.js";
import { shelf, shelfHost, hasPriceDrops, priceDropped, didYouMean, searchHistory, POPULAR_SEARCHES, popularGroups, byCategories, newest } from "../discover.js";

const PAGE = 48;

const SORT_SHORT = { onerilen: "Önerilen", ucuz: "En düşük fiyat", pahali: "En yüksek fiyat", yeni: "En yeniler", satan: "Çok satan", favori: "Favoriler", degerlendirilen: "Çok değerlendirilen", dusen: "Fiyatı düşenler" };
const SORT_LABELS = {
  onerilen: "Önerilen sıralama", ucuz: "En düşük fiyat", pahali: "En yüksek fiyat", yeni: "En yeniler",
  satan: "En çok satan", favori: "En favoriler", degerlendirilen: "En çok değerlendirilen", dusen: "Fiyatı düşenler",
};
const PRICE_PRESETS = [["", "100", "100 TL'ye kadar"], ["100", "250", "100 – 250 TL"], ["250", "500", "250 – 500 TL"], ["500", "", "500 TL ve üzeri"]];

export default async function render(root, { query }) {
  let rows = [];
  let hasMore = false;
  let loadSeq = 0;
  const openState = {};            // bölüm adı → açık mı (yeniden çizimde korunur)
  const expanded = new Set();      // açık ana kategoriler (alt türleri görünür)

  const headerSearch = document.getElementById("q");
  if (headerSearch) headerSearch.value = query.q || "";

  const titleEl = h("h1", { class: "font-display text-xl sm:text-3xl font-semibold text-ink leading-tight" });
  const countEl = h("p", { class: "mt-0.5 text-sm sm:text-base text-muted tabular-nums" });
  const crumbs = h("div", { class: "mb-3 hidden sm:block" });
  const chipsEl = h("div", { class: "flex items-center gap-2 overflow-x-auto no-scrollbar w-full empty:hidden", "aria-label": "Seçilen filtreler" });
  const catRail = h("nav", { class: "flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 mb-2", "aria-label": "Kategoriler" });
  const filtersEl = h("div", { class: "filters" });
  const resultsEl = h("div");
  const sortSel = h("select", { id: "sort-select", class: "absolute inset-0 w-full h-full opacity-0 cursor-pointer", "aria-label": "Sırala" });
  const sortText = h("span", { class: "truncate" });
  const filterCount = h("span", { class: "hidden min-w-[20px] h-5 px-1 rounded-full bg-wine text-white text-xs font-semibold items-center justify-center tabular-nums" });
  const moreEl = h("div", { class: "text-center pt-6 pb-2" });
  const endEl = h("div", { class: "space-y-8 empty:hidden mt-6" });   // sonuç sonu önerileri
  const endHost = shelfHost(endEl);
  let missStop = () => {};

  // Telefonda filtreler alttan açılan çekmece (scrim + kapatma düğmesi; alt menü z-40, çekmece z-60 ile onu da kaplar);
  // masaüstünde solda hep açık yan panel
  const ASIDE_OPEN = "fixed inset-0 z-[60] bg-black/50 flex items-end lg:static lg:z-auto lg:bg-transparent lg:block lg:col-span-3";
  const ASIDE_SHUT = "hidden lg:block lg:col-span-3";
  const closeBtn = h("button", { type: "button", "aria-label": "Filtreleri kapat", class: "w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-ink hover:bg-surface", onclick: () => setSheet(false) }, icon("x", 22));
  const seeBtn = h("button", { type: "button", class: "flex-1 min-h-[52px] inline-flex items-center justify-center rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", onclick: () => setSheet(false) }, "Sonuçları göster");
  const clearBtn = h("button", { type: "button", class: "min-h-[52px] px-5 rounded-full border border-line text-base font-medium text-ink hover:border-wine", onclick: () => { clearAll(); update(); } }, "Temizle");
  const filtersAside = h("aside", { class: ASIDE_SHUT, "aria-label": "Filtreler", onclick: (e) => { if (e.target === e.currentTarget) setSheet(false); } },
    h("div", { class: "bg-white w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-t-2xl lg:max-h-none lg:rounded-xl lg:border lg:border-line lg:overflow-visible" },
      h("div", { class: "px-5 py-3 border-b border-line flex items-center justify-between lg:hidden" }, h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Filtrele ve sırala"), closeBtn),
      h("div", { class: "p-5 overflow-y-auto overscroll-contain flex-1 min-h-0 lg:overflow-visible" }, filtersEl),
      h("div", { class: "px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line bg-white flex gap-3 lg:hidden" }, clearBtn, seeBtn)));
  let sheetOpen = false;
  const onSheetKey = (e) => { if (e.key === "Escape") setSheet(false); };
  const setSheet = (on) => {
    if (on === sheetOpen) return;
    sheetOpen = on;
    filtersAside.className = on ? ASIDE_OPEN : ASIDE_SHUT;
    document.body.style.overflow = on ? "hidden" : "";
    if (on) { filtersAside.setAttribute("role", "dialog"); filtersAside.setAttribute("aria-modal", "true"); filtersAside.setAttribute("aria-label", "Filtrele ve sırala"); document.addEventListener("keydown", onSheetKey); closeBtn.focus(); }
    else { filtersAside.removeAttribute("role"); filtersAside.removeAttribute("aria-modal"); filtersAside.setAttribute("aria-label", "Filtreler"); document.removeEventListener("keydown", onSheetKey); filterBtn.focus({ preventScroll: true }); }
  };
  const filterBtn = h("button", { type: "button", class: "lg:hidden shrink-0 inline-flex items-center gap-2 px-4 min-h-[44px] rounded-full border border-line bg-white text-sm font-semibold text-ink active:bg-surface", onclick: () => setSheet(true) },
    icon("settings", 18), h("span", {}, "Filtrele"), filterCount);
  const sortBtn = h("div", { class: "relative shrink-0 max-w-[48%] inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-full border border-line bg-white text-sm font-semibold text-ink" },
    h("span", { class: "text-muted font-medium hidden min-[400px]:inline" }, "Sırala:"), sortText, icon("chevron-down", 16), sortSel);
  const stickyBar = h("div", { class: "sticky z-20 -mx-4 px-4 sm:mx-0 sm:px-0 py-2 bg-white/95 backdrop-blur border-b border-line mb-4" }, h("div", { class: "flex items-center gap-2" }, filterBtn, sortBtn), chipsEl);
  const fixStickyTop = () => { stickyBar.style.top = `${document.getElementById("site-header")?.offsetHeight || 0}px`; };
  fixStickyTop();
  window.addEventListener("resize", fixStickyTop);

  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 w-full" },
    crumbs,
    h("div", { class: "pb-3" }, titleEl, countEl),
    catRail,
    stickyBar,
    h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" }, filtersAside,
      h("section", { class: "lg:col-span-9 min-w-0", "aria-label": "Ürünler" }, resultsEl, moreEl, endEl))));

  const [categories, provinces, listing, drops] = await Promise.all([getCategories(), loadProvinces().catch(() => []), hasListing(), hasPriceDrops()]);
  const known = new Set(categories.map((c) => c.slug));
  const sortKeys = [...(listing ? ["onerilen", "ucuz", "pahali", "yeni", "satan", "favori", "degerlendirilen"] : ["yeni", "ucuz", "pahali"]), ...(drops ? ["dusen"] : [])];
  const defaultSort = sortKeys[0];

  const legacySort = query.sirala === "begenilen" ? "favori" : query.sirala;
  const f = {
    city: query.il || null,
    district: query.ilce || null,
    current: query.konum === "mevcut", // il/ilçe cihaz konumundan bulundu
    cats: [...new Set(String(query.kategori || "").split(",").filter((s) => known.has(s)))],
    q: query.q || "",
    min: /^\d+$/.test(query.min || "") ? query.min : "",
    max: /^\d+$/.test(query.max || "") ? query.max : "",
    kargo: /(^|,)kargo(,|$)/.test(query.teslim || ""),
    elden: /(^|,)elden(,|$)/.test(query.teslim || ""),
    pay: listing && query.guvenli === "1",
    verified: listing && query.dogrulanmis === "1",
    rating: listing && query.puan === "4" ? 4 : 0,
    sort: sortKeys.includes(legacySort) ? legacySort : defaultSort,
  };
  const delivery = () => (f.kargo && !f.elden ? "kargo" : f.elden && !f.kargo ? "elden" : null);
  sortSel.replaceChildren(...sortKeys.map((k) => h("option", { value: k, selected: f.sort === k }, SORT_LABELS[k])));
  sortSel.addEventListener("change", (e) => { f.sort = e.target.value; update(); });
  // Adresten gelen seçili kategorilerin ana kategorileri açık gelsin
  for (const s of f.cats) expanded.add(categoryOf(s).parent || s);

  // ---------- Adres çubuğu ----------
  function syncUrl() {
    const params = new URLSearchParams();
    if (f.city) params.set("il", f.city);
    if (f.district) params.set("ilce", f.district);
    if (f.current && f.city) params.set("konum", "mevcut");
    if (f.cats.length) params.set("kategori", f.cats.join(","));
    if (f.q) params.set("q", f.q);
    if (f.min) params.set("min", f.min);
    if (f.max) params.set("max", f.max);
    if (delivery()) params.set("teslim", delivery());
    if (f.pay) params.set("guvenli", "1");
    if (f.verified) params.set("dogrulanmis", "1");
    if (f.rating) params.set("puan", String(f.rating));
    if (f.sort !== defaultSort) params.set("sirala", f.sort);
    const qs = params.toString();
    history.replaceState(null, "", `#/urunler${qs ? "?" + qs : ""}`);
    setBrowsePlace(f.city ? { city: f.city, district: f.district, current: f.current } : {});
  }

  // ---------- Başlık, gezinti, seçilen filtre etiketleri ----------
  const placeText = () => [f.district, f.city].filter(Boolean).join(", ") + (f.current && f.city ? " (mevcut konum)" : "");
  const priceText = () => (f.min && f.max ? `${f.min}–${f.max} TL` : f.min ? `${f.min} TL ve üzeri` : f.max ? `${f.max} TL'ye kadar` : null);

  function clearAll() {
    Object.assign(f, { city: null, district: null, current: false, cats: [], min: "", max: "", kargo: false, elden: false, pay: false, verified: false, rating: 0 });
  }

  function activeChips() {
    const chips = [];
    for (const s of f.cats) chips.push([categoryOf(s).name, () => { f.cats = f.cats.filter((x) => x !== s); }]);
    if (f.city) chips.push([f.current ? "Mevcut konum" : placeText(), () => { f.city = f.district = null; f.current = false; }]);
    if (priceText()) chips.push([priceText(), () => { f.min = f.max = ""; }]);
    if (f.kargo) chips.push(["Kargo", () => { f.kargo = false; }]);
    if (f.elden) chips.push(["Elden teslim", () => { f.elden = false; }]);
    if (f.pay) chips.push(["Güvenli ödeme", () => { f.pay = false; }]);
    if (f.verified) chips.push(["Doğrulanmış satıcı", () => { f.verified = false; }]);
    if (f.rating) chips.push(["Satıcı puanı 4+", () => { f.rating = 0; }]);
    return chips;
  }

  function renderHead() {
    const single = f.cats.length === 1 ? categoryOf(f.cats[0]) : null;
    titleEl.textContent = f.q ? `"${f.q}" için sonuçlar` : single ? single.name : "Tüm ürünler";
    const path = single ? categoryPath(single.slug) : [];
    crumbs.replaceChildren(breadcrumb(
      ["Ana sayfa", "#/"],
      ["Ürünler", path.length || f.q || f.city ? "#/urunler" : null],
      ...path.map((c, i) => [c.name, i < path.length - 1 ? `#/urunler?kategori=${c.slug}` : null]),
      ...(f.city ? [[placeText()]] : []),
    ));

    const chips = activeChips();
    chipsEl.replaceChildren(...chips.map(([label, remove]) => h("button", { type: "button", class: "shrink-0 inline-flex items-center gap-1.5 pl-3 pr-2.5 min-h-[44px] rounded-full bg-wine-soft text-wine text-sm font-medium whitespace-nowrap active:bg-[#f2dce4] active:scale-95 transition-transform", "aria-label": `${label} filtresini kaldır`,
      onclick: () => { remove(); update(); } }, h("span", {}, label), icon("x", 14))),
      chips.length ? h("button", { type: "button", class: "shrink-0 text-sm font-semibold text-wine px-2 min-h-[44px] whitespace-nowrap", onclick: () => { clearAll(); update(); } }, "Temizle") : null);
    filterCount.textContent = String(chips.length);
    filterCount.classList.toggle("hidden", !chips.length);
    filterCount.classList.toggle("inline-flex", !!chips.length);
    sortSel.value = f.sort;
    sortText.textContent = SORT_SHORT[f.sort];
    renderCatRail();
  }

  // Üstte yatay kategori çipleri: ana kategoriler; biri seçilince onun alt kategorileri
  function renderCatRail() {
    const tree = categoryTree(categories);
    const group = tree.find((g) => f.cats.some((s) => s === g.slug || g.children.some((k) => k.slug === s)));
    const chip = (label, on, onclick) => h("button", { type: "button", "aria-pressed": String(on), onclick: () => { onclick(); update(); },
      class: `shrink-0 px-4 min-h-[44px] rounded-[2px] border text-sm font-medium whitespace-nowrap transition-all active:scale-95 ${on ? "bg-wine border-wine text-white" : "bg-white border-line text-ink active:bg-surface"}` }, label);
    const items = [chip("Tümü", !f.cats.length, () => { f.cats = []; })];
    if (group && group.children.length) {
      items.push(chip(`Tüm ${group.name}`, f.cats.includes(group.slug), () => { f.cats = [group.slug]; }));
      for (const k of group.children) items.push(chip(k.name, f.cats.includes(k.slug), () => { f.cats = [k.slug]; }));
    } else {
      for (const g of tree) items.push(chip(g.name, f.cats.includes(g.slug), () => { f.cats = [g.slug]; expanded.add(g.slug); }));
    }
    catRail.replaceChildren(...items);
    catRail.classList.toggle("hidden", !tree.length);
    const on = catRail.querySelector('[aria-pressed="true"]');
    if (on && f.cats.length) catRail.scrollLeft = Math.max(0, on.offsetLeft - 24);
  }

  // ---------- Filtre paneli ----------
  // Açılır kapanır bölüm (görsellerdeki gibi: başlık + ok, ince çizgiyle ayrılır)
  function section(id, title, body, { open = true, active = false } = {}) {
    if (openState[id] === undefined) openState[id] = open || active;     // seçim varsa bölüm açık gelir
    return h("details", { class: "group border-b border-line pb-3 mb-3 last:border-0 last:mb-0", open: openState[id], ontoggle: (e) => { openState[id] = e.currentTarget.open; } },
      h("summary", { class: "flex items-center justify-between py-3 cursor-pointer list-none text-base lg:text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden" },
        h("span", { class: "inline-flex items-center gap-2" }, title, active ? h("span", { class: "w-2 h-2 rounded-full bg-wine", "aria-label": "seçili" }) : null),
        h("span", { class: "transition-transform group-open:rotate-180 text-muted" }, icon("chevron-down", 16))),
      h("div", { class: "mt-2" }, body));
  }

  const check = (label, checked, onChange, { indeterminate = false, cls = "" } = {}) => {
    const input = h("input", { type: "checkbox", checked, class: "w-5 h-5 accent-wine shrink-0", onchange: (e) => onChange(e.target.checked) });
    input.indeterminate = indeterminate;
    return h("label", { class: `flex items-center gap-2.5 min-h-[44px] px-1.5 rounded-lg hover:bg-surface cursor-pointer text-sm text-ink ${cls}` }, input, h("span", { class: checked ? "font-semibold text-wine" : "" }, label));
  };
  const toggle = (label, hint, checked, onChange) => h("label", { class: "flex items-start gap-2.5 min-h-[44px] px-1.5 py-1.5 rounded-lg hover:bg-surface cursor-pointer" },
    h("input", { type: "checkbox", checked, class: "w-5 h-5 mt-0.5 accent-wine shrink-0", "aria-label": label, onchange: (e) => onChange(e.target.checked) }),
    h("span", { class: "text-sm text-ink" }, h("strong", { class: "font-semibold" }, label), hint ? h("small", { class: "block text-xs text-muted mt-0.5" }, hint) : null));

  // Kategori ağacı: ana kategori seçilirse alt türlerinin hepsi dahil; tek tek alt tür de seçilebilir
  function categoryBody() {
    const tree = categoryTree(categories);
    const toggleGroup = (g, on) => {
      const kids = g.children.map((k) => k.slug);
      f.cats = f.cats.filter((s) => s !== g.slug && !kids.includes(s));
      if (on) { f.cats.push(g.slug); expanded.add(g.slug); }
      update();
    };
    const toggleKid = (g, k, on) => {
      const kids = g.children.map((x) => x.slug);
      let sel = f.cats.includes(g.slug) ? kids : f.cats.filter((s) => kids.includes(s));     // ana kategori seçiliyse hepsi seçili sayılır
      sel = on ? [...new Set([...sel, k.slug])] : sel.filter((s) => s !== k.slug);
      f.cats = f.cats.filter((s) => s !== g.slug && !kids.includes(s));
      f.cats.push(...(sel.length === kids.length ? [g.slug] : sel));                         // hepsi seçildiyse ana kategoriye topla
      update();
    };
    return h("ul", { class: "cat-tree space-y-1 max-h-[320px] overflow-y-auto pr-1" }, tree.map((g) => {
      const gSel = f.cats.includes(g.slug);
      const kidsSel = g.children.filter((k) => f.cats.includes(k.slug));
      const open = g.children.length > 0 && (expanded.has(g.slug) || gSel || kidsSel.length > 0);
      return h("li", {},
        h("div", { class: "flex items-center justify-between gap-1" },
          check(g.name, gSel, (on) => toggleGroup(g, on), { indeterminate: !gSel && kidsSel.length > 0, cls: "flex-1" }),
          g.children.length ? h("button", { type: "button", class: `w-9 h-9 shrink-0 flex items-center justify-center rounded-lg text-muted hover:bg-surface transition-transform ${open ? "rotate-180" : ""}`, "aria-expanded": String(open), "aria-label": `${g.name} alt kategorileri`,
            onclick: () => { open ? expanded.delete(g.slug) : expanded.add(g.slug); renderFilters(); } }, icon("chevron-down", 16)) : null),
        open ? h("ul", { class: "pl-6 space-y-0.5" }, g.children.map((k) => h("li", {}, check(k.name, gSel || f.cats.includes(k.slug), (on) => toggleKid(g, k, on)))) ) : null);
    }));
  }

  function select(id, label, options, value, onChange, { disabled = false, all } = {}) {
    return h("select", { class: "w-full min-h-[44px] px-3 rounded-xl border border-line bg-white text-sm text-ink disabled:opacity-50", id, disabled, "aria-label": label, onchange: (e) => onChange(e.target.value || null) },
      h("option", { value: "" }, all),
      ...options.map((o) => h("option", { value: o, selected: o === value }, o)),
    );
  }

  // Konum: İl / İlçe → mevcut konum
  function locationBody() {
    const usingCurrent = f.current && f.city;
    // Mevcut konum kullanılırken kutular boş görünür; yer, alttaki kutuda yazar
    const city = usingCurrent ? null : f.city;
    const province = provinces.find((p) => p.n === city) || null;
    const clear = () => { f.city = f.district = null; f.current = false; update(); };
    const useCurrent = async () => {
      const place = await useCurrentPlace();
      if (!place) return;
      Object.assign(f, { city: place.city, district: place.district, current: !!place.current });
      update();
    };
    return h("div", { class: "space-y-2" },
      select("f-il", "İl", provinces.map((p) => p.n), city,
        (v) => { f.city = v; f.district = null; f.current = false; update(); }, { all: "İl seçin" }),
      select("f-ilce", "İlçe", province ? province.d : [], usingCurrent ? null : f.district,
        (v) => { f.district = v; f.current = false; update(); }, { disabled: !province, all: "İlçe seçin" }),
            usingCurrent
        ? h("div", { class: "flex items-start gap-2.5 p-3 rounded-xl bg-wine-soft text-wine", role: "status" },
            icon("shield-check", 20),
            h("span", { class: "flex-1 text-sm" }, h("b", { class: "block" }, "Mevcut konum kullanılıyor"), h("span", {}, [f.district, f.city].filter(Boolean).join(", "))),
            h("button", { type: "button", class: "w-8 h-8 flex items-center justify-center rounded-full hover:bg-white", "aria-label": "Mevcut konumu kaldır", title: "Kaldır", onclick: clear }, icon("x", 16)))
        : h("button", { type: "button", class: "w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm font-semibold text-wine hover:border-wine", onclick: useCurrent }, icon("map-pin", 16), h("span", {}, "Mevcut konumumu kullan")),
      !usingCurrent && f.city
        ? h("button", { type: "button", class: "text-sm text-muted underline min-h-[36px]", onclick: clear }, "Konumu temizle")
        : null,
    );
  }

  // Fiyat: hazır aralıklar + en az – en çok (TL)
  function priceBody() {
    let min = f.min, max = f.max;
    const num = (label, val, set) => h("input", { class: "w-full min-h-[42px] px-3 rounded-xl border border-line text-sm tabular-nums", inputmode: "numeric", placeholder: label, "aria-label": `${label} fiyat (TL)`, value: val,
      oninput: (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 7); set(e.target.value); },
      onkeydown: (e) => e.key === "Enter" && apply() });
    const apply = () => {
      if (min && max && Number(min) > Number(max)) [min, max] = [max, min];
      f.min = min; f.max = max; update();
    };
    return h("div", { class: "space-y-3" },
      h("div", {}, PRICE_PRESETS.map(([lo, hi, label]) =>
        check(label, f.min === lo && f.max === hi, (on) => { f.min = on ? lo : ""; f.max = on ? hi : ""; update(); }))),
      h("div", { class: "grid grid-cols-2 gap-2" }, num("En az", min, (v) => (min = v)), num("En çok", max, (v) => (max = v))),
      h("button", { type: "button", class: "w-full min-h-[44px] inline-flex items-center justify-center rounded-full border border-line text-sm font-semibold text-wine hover:border-wine", onclick: apply }, "Uygula"));
  }

  function renderFilters() {
    const scroll = filtersEl.querySelector(".cat-tree")?.scrollTop || 0;
    const kids = [
      f.q ? h("div", { class: "flex items-center gap-2 mb-3 pl-3.5 pr-1.5 py-1.5 rounded-xl bg-surface border border-line" },
        h("span", { class: "flex items-center gap-2 flex-1 min-w-0 text-sm" }, icon("search", 18), h("span", { class: "truncate" }, f.q)),
        h("button", { class: "text-sm font-medium text-wine px-3 min-h-[40px]", onclick: () => { f.q = ""; if (headerSearch) headerSearch.value = ""; update(); } }, "Temizle"),
      ) : null,
      h("div", { class: "lg:hidden" }, section("sirala", "Sırala", h("div", { role: "radiogroup", "aria-label": "Sıralama" }, sortKeys.map((k) =>
        h("label", { class: "flex items-center gap-2.5 min-h-[44px] px-1.5 rounded-lg hover:bg-surface cursor-pointer text-sm text-ink" },
          h("input", { type: "radio", name: "sheet-sort", value: k, checked: f.sort === k, class: "w-5 h-5 accent-wine shrink-0", onchange: () => { f.sort = k; update(); } }),
          h("span", { class: f.sort === k ? "font-semibold text-wine" : "" }, SORT_LABELS[k])))), { open: false, active: f.sort !== defaultSort })),
      section("fiyat", "Fiyat (TL)", priceBody(), { open: true, active: !!(f.min || f.max) }),
      section("teslimat", "Teslimat", h("div", {},
        check("Kargo ile gönderilenler", f.kargo, (on) => { f.kargo = on; update(); }),
        check("Elden teslim edilenler", f.elden, (on) => { f.elden = on; update(); })), { open: true, active: f.kargo || f.elden }),
      listing ? section("satici", "Satıcı", h("div", {},
        toggle("Güvenli ödeme", "Kartla, iyzico güvencesiyle ödenebilen satıcılar", f.pay, (on) => { f.pay = on; update(); }),
        toggle("Doğrulanmış satıcı", "E-postası ya da telefonu doğrulanmış", f.verified, (on) => { f.verified = on; update(); }),
        toggle("Satıcı puanı 4 ve üzeri", "Alıcıların verdiği ortalama puan", f.rating === 4, (on) => { f.rating = on ? 4 : 0; update(); })),
        { open: true, active: f.pay || f.verified || !!f.rating }) : null,
      section("kategori", "Kategori", categoryBody(), { open: false, active: f.cats.length > 0 }),
      section("konum", "Konum", locationBody(), { open: false, active: !!f.city }),
      activeChips().length ? h("button", { type: "button", class: "hidden lg:inline-flex items-center gap-2 mt-3 text-sm font-medium text-muted hover:text-wine min-h-[40px]", onclick: () => { clearAll(); update(); } }, icon("x", 16), "Tüm filtreleri temizle") : null,
    ];
    filtersEl.replaceChildren(...kids);
    const tree = filtersEl.querySelector(".cat-tree");
    if (tree) tree.scrollTop = scroll;
  }

  function update() {
    syncUrl();
    renderHead();
    renderFilters();
    load();
  }

  // ---------- Ürünler ----------
  let busy = false;
  const skeletonGrid = () => h("div", { class: "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5", "aria-busy": "true" },
    h("span", { class: "sr-only" }, "Yükleniyor…"),
    Array.from({ length: 8 }, () => h("div", { class: "rounded-xl border border-line bg-white overflow-hidden animate-pulse motion-reduce:animate-none" },
      h("div", { class: "aspect-[4/5] bg-surface" }),
      h("div", { class: "p-2.5 space-y-2" }, h("div", { class: "h-3 w-1/3 rounded bg-surface" }), h("div", { class: "h-4 rounded bg-surface" }), h("div", { class: "h-4 w-2/3 rounded bg-surface" }), h("div", { class: "h-6 w-1/2 rounded bg-surface mt-3" })))));

  // Sonsuz kaydırma: listenin sonuna yaklaşınca sıradaki ürünler gelir (düğme yedek olarak durur)
  const io = "IntersectionObserver" in window ? new IntersectionObserver((en) => {
    if (en[0].isIntersecting && hasMore && !busy) { const b = moreEl.querySelector("button"); if (b) b.click(); }
  }, { rootMargin: "400px" }) : null;
  io?.observe(moreEl);

  async function load({ append = false } = {}) {
    const seq = ++loadSeq;
    busy = true;
    if (!append) { endHost.set([]); missStop(); }
    if (!append) { resultsEl.replaceChildren(skeletonGrid()); moreEl.replaceChildren(); seeBtn.textContent = "Ürünler yükleniyor…"; }
    let res;
    try {
      const offset = append ? rows.length : 0;
      res = f.sort === "dusen"
        ? await priceDropped({ city: f.city, district: f.district, category: f.cats, q: f.q, priceMin: f.min, priceMax: f.max, delivery: delivery(), limit: PAGE, offset })
        : await listProducts({
          city: f.city, district: f.district, category: f.cats, q: f.q, priceMin: f.min, priceMax: f.max, delivery: delivery(),
          sellerPay: f.pay, sellerVerified: f.verified, minRating: f.rating, sort: f.sort, limit: PAGE, offset,
        });
    } catch (e) {
      console.error("[Ürünler]", e);
      if (seq !== loadSeq) return;
      resultsEl.replaceChildren(h("div", { class: "card" }, emptyBlock("alert", "Ürünler yüklenemedi", "Bağlantınızı kontrol edip yeniden deneyin.",
        h("button", { class: PILL_PRIMARY, onclick: () => load() }, "Yeniden dene"))));
      return;
    }
    if (seq !== loadSeq) return; // bu arada filtre değişti
    rows = append ? [...rows, ...res.rows] : res.rows;
    hasMore = res.hasMore;

    countEl.textContent = rows.length ? `${rows.length}${hasMore ? "+" : ""} ürün` : "";
    seeBtn.textContent = rows.length ? `${rows.length}${hasMore ? "+" : ""} sonucu göster` : "Sonuçları göster";
    seeBtn.textContent = rows.length ? `${rows.length}${hasMore ? "+" : ""} ürünü göster` : "Ürün bulunamadı";
    busy = false;
    if (!rows.length) {
      track("search_no_result", { category: f.cats.join(",") || null, city: f.city, district: f.district, q: f.q || null });
      resultsEl.replaceChildren(notFound());
    } else {
      resultsEl.replaceChildren(productGrid(rows, { cols4: false }));
    }
    if (rows.length && !hasMore) loadEnd(seq);
    moreEl.replaceChildren(hasMore
      ? h("button", { class: "inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 min-h-[48px] rounded-full border border-wine text-wine text-base font-semibold hover:bg-wine-soft transition-colors disabled:opacity-60", onclick: (e) => { e.currentTarget.disabled = true; load({ append: true }); } }, h("span", {}, "Daha fazla göster"), icon("chevron-right", 16))
      : "");
  }

  // Sonuç sonu: benzer ilgi alanları + yeni gelenler (listeyi bitiren kullanıcı sitede kalsın)
  async function loadEnd(seq) {
    const shown = rows.map((p) => p.id);
    const group = f.cats.length ? categoryTree(categories).find((g) => f.cats.some((c) => c === g.slug || g.children.some((k) => k.slug === c))) : null;
    const cats = group ? [group.slug] : rows.map((p) => p.category);
    const rel = await byCategories(cats, shown, 12);
    const fresh = await newest([...shown, ...rel.map((p) => p.id)], 12);
    if (seq !== loadSeq) return;
    endHost.set([
      shelf("Bunlar da ilginizi çekebilir", rel, { sub: group ? `${group.name} ve yakın tezgâhlardan` : "Baktıklarınıza yakın el emekleri", href: "#/urunler?sirala=onerilen" }),
      shelf("Daha fazla keşfet", fresh, { sub: "Tezgâha yeni konanlar", href: "#/urunler?sirala=yeni", hrefLabel: "Hepsini gör" }),
    ]);
  }

  // Bulunamayan aramalar kaydedilir (hangi ürünlerin arandığını görmek için)
  function notFound() {
    const anyFilter = activeChips().length || f.q;
    const seq = loadSeq;
    const input = h("input", { class: "input flex-1 min-w-0 min-h-[48px] px-4 rounded-xl border border-line bg-white text-base", placeholder: "Ne arıyordunuz?", value: f.q, "aria-label": "Ne arıyordunuz?" });
    const reset = () => { clearAll(); f.q = ""; f.sort = defaultSort; if (headerSearch) headerSearch.value = ""; update(); };
    const dymEl = h("div", { class: "empty:hidden" });
    const chipCls = "inline-flex items-center min-h-[44px] px-4 rounded-full bg-white border border-line text-sm font-medium text-ink hover:border-wine hover:text-wine active:bg-wine-soft transition-colors";
    const history = searchHistory().filter((x) => x.toLocaleLowerCase("tr-TR") !== f.q.toLocaleLowerCase("tr-TR"));
    const popular = POPULAR_SEARCHES.filter((x) => x.toLocaleLowerCase("tr-TR") !== f.q.toLocaleLowerCase("tr-TR"));
    const group = (title, chips) => chips.length ? h("div", {}, h("h3", { class: "text-sm font-semibold text-ink mb-2" }, title), h("div", { class: "flex flex-wrap gap-2" }, chips)) : null;
    const missSlot = h("div", { class: "space-y-6 empty:hidden" });
    missStop();
    const mh = shelfHost(missSlot);
    // Yazım benzeri: yalnız önerilen aramada gerçekten ürün varsa göster
    const dym = f.q ? didYouMean(f.q) : null;
    if (dym) {
      listProducts({ q: dym, limit: 1 }).then((r) => {
        if (seq !== loadSeq || !r.rows.length || !dymEl.isConnected) return;
        dymEl.replaceChildren(h("div", { class: "flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 rounded-xl bg-white border border-line p-4" },
          h("p", { class: "flex-1 text-base text-ink m-0" }, `"${f.q}" için sonuç yok. `, h("strong", { class: "font-semibold" }, `"${dym}"`), " aradınız mı?"),
          h("button", { type: "button", class: `${PILL_PRIMARY} !min-h-[44px] !px-5 !text-sm`, onclick: () => { f.q = dym; if (headerSearch) headerSearch.value = dym; update(); } }, `"${dym}" için ara`)));
      }).catch(() => {});
    }
    newest([], 12).then((fresh) => { if (seq === loadSeq) mh.set([shelf("Yeni eklenenler", fresh, { sub: "Tezgâha bugünlerde konanlar", href: "#/urunler?sirala=yeni" })]); });
    missStop = () => mh.stop();
    return h("div", { class: "space-y-6" },
    h("div", { class: "rounded-2xl bg-surface border border-line p-5 sm:p-10 space-y-4" },
      emptyBlock("search", f.sort === "dusen" && !f.q ? "Şu an fiyatı düşen ürün yok" : "Bu aramada ürün çıkmadı",
        f.sort === "dusen" && !f.q ? "Bir satıcı fiyatı düşürdüğünde burada görünür. Şimdilik diğer ürünlere göz atabilirsiniz."
          : anyFilter ? "Birkaç filtreyi kaldırmayı ya da başka bir sözcükle aramayı deneyin." : "Tezgâhlar henüz boş. İlk ürünü siz ekleyebilirsiniz."),
      dymEl,
      anyFilter ? h("button", { class: "w-full min-h-[52px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", onclick: reset }, "Filtreleri temizle") : null,
      anyFilter ? h("div", { class: "space-y-4 pt-1" },
        h("h2", { class: "font-display text-lg font-semibold text-ink" }, "Şunları aramayı deneyin"),
        group("Kategoriler", popularGroups(8).map((g) => h("a", { class: chipCls, href: `#/urunler?kategori=${g.slug}` }, g.name))),
        group("Son aramalarınız", history.map((x) => h("a", { class: chipCls, href: `#/urunler?q=${encodeURIComponent(x)}` }, x))),
        group("Çok aranan", popular.map((x) => h("a", { class: chipCls, href: `#/urunler?q=${encodeURIComponent(x)}` }, x)))) : null,
      h("details", { class: "rounded-xl bg-white border border-line px-4 py-1" },
        h("summary", { class: "min-h-[48px] flex items-center cursor-pointer text-sm font-semibold text-wine" }, "Aradığınızı bulamadınız mı? Bize söyleyin"),
        h("div", { class: "space-y-3 pb-3" },
          h("div", { class: "input-row" }, input, micButton({ size: "sm", onText: (t) => (input.value = t) })),
          h("button", { class: `${PILL_PRIMARY} w-full`, onclick: async () => {
            const q = input.value.trim();
            if (!q) return;
            await logSearchRequest(q, f.cats[0] || null, { city: f.city, district: f.district });
            toast("Not aldık, teşekkür ederiz. Hangi ürünlerin arandığını bilmek bize yol gösteriyor.");
          } }, "Gönder")))),
    missSlot);
  }

  update();
  return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", onSheetKey); window.removeEventListener("resize", fixStickyTop); io?.disconnect(); endHost.stop(); missStop(); };
}
