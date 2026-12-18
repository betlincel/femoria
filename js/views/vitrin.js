// Vitrin (Ana sayfa) — Stitch tasarımı: giriş, yuvarlak kategori şeridi, öne çıkan satırlar, iki afiş, güven şeridi,
// sana özel bölümler, "Tarzını bul", 3 adım, galeri, satıcı bandı ve rehber kartı.
import { h, icon, safeImageUrl } from "../ui.js";
import { state } from "../store.js";
import {
  followedProducts, recentProducts, getCategories, categoryTree, listProducts, photoUrl,
  myProductCount, priceDropProducts, newestProducts, bestSellers, budgetProducts, forYouProducts, popularProducts, categoryShelfProducts, topSellers,
} from "../api.js";
import { productRow, productCard } from "../components.js";
import { recentIds } from "../recent.js";
import { listFavoriteProducts } from "../favorites.js";
import { categoryBadge, allBadge, collectionArt } from "../category-art.js";
import { getBrowsePlace } from "../components.js";
import { COMMISSION_RATE } from "../config.js";
import { applyPendingReferral } from "../referral.js";

const PCT = Math.round(COMMISSION_RATE * 100);
const WRAP = "tw-scope max-w-7xl mx-auto px-4 sm:px-6 lg:px-8";
const GROUP_TEXT = {
  yemek: "Reçel, pekmez, salça, turşu, mantı, börek, tatlı ve günlük ev yemekleri",
  orgu: "Bebek örgüleri, hırka, atkı, bere, örgü çanta, amigurumi ve battaniye",
  taki: "Doğal taş kolye, bileklik, küpe, yüzük, tesbih ve saç aksesuarları",
  "ev-susu": "Dantel, seramik vazo, el yapımı mum, tablo, sepet ve çeyiz tekstili",
  kurutmalik: "Güneş kurusu sebze, meyve pestili, baharat, bulgur, un ve kuruyemiş",
  giyim: "Elbise, mutfak önlüğü, şal, eşarp, el nakışı, keçe ve bez çantalar",
  bebek: "Lohusa aksesuarları, bez ve ahşap oyuncaklar, pamuklu çocuk giyimi",
  bakim: "Zeytinyağlı sabun, doğal krem, kolonya ve el örmesi banyo lifi",
  hediyelik: "Kişiye özel hediye setleri, nişan-kına, doğum-bayram ve el işi magnetler",
  bahce: "Ata tohumu fide ve fidanlar, saksı çiçekleri ve bahçeden taze meyve-sebze",
};

// Bölüm başlığı: başlık + alt yazı + sağda "Hepsini gör" (ve oklar)
function head({ title, sub, href, extra }) {
  return h("div", { class: "flex items-start justify-between gap-3 mb-3 sm:mb-5" },
    h("div", { class: "min-w-0" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, title),
      sub ? h("p", { class: "hidden sm:block mt-1.5 text-base text-muted" }, sub) : null),
    h("div", { class: "flex items-center gap-3 shrink-0 h-7 sm:h-auto" }, extra || null,
      href ? h("a", { href, class: "inline-flex items-center gap-0.5 text-sm sm:text-base font-semibold text-wine hover:underline whitespace-nowrap min-h-[44px] pl-2 -mr-1" }, "Hepsini gör", icon("chevron-right", 16)) : null));
}

// Yüklenirken gösterilen iskelet satırları
// Ölçüler gerçek raf ile eşleşir (başlık 63/32 px + 12 px boşluk; kart: görsel ~1,235 oran + 182 px yazı; ray alt boşluğu 12 px)
// ki iskelet gerçek içerikle değişince sayfa kaymasın (CLS).
const skelRow = (n = 4) => h("div", { class: "animate-pulse", "aria-hidden": "true" },
  h("div", { class: "h-[63px] min-[420px]:h-8 mb-3 sm:mb-5" }, h("div", { class: "h-6 w-44 rounded-md bg-line" })),
  h("div", { class: "flex gap-3 sm:gap-5 overflow-hidden -mx-4 px-4 sm:mx-0 sm:px-0 pb-3" }, Array.from({ length: n }, () => h("div", { class: "w-[42vw] min-w-[148px] max-w-[200px] sm:w-[240px] sm:max-w-none shrink-0" },
    h("div", { class: "aspect-[200/247] rounded-none bg-line" }), h("div", { class: "h-[182px]" }, h("div", { class: "h-3 w-3/4 rounded bg-line mt-3" }), h("div", { class: "h-3 w-1/3 rounded bg-line mt-2" }))))));
const skelCircles = () => h("div", { class: "flex gap-3 overflow-hidden animate-pulse -mx-4 px-4 sm:mx-0 sm:px-0", "aria-hidden": "true" },
  Array.from({ length: 7 }, () => h("div", { class: "flex flex-col items-center gap-2 w-[84px] shrink-0" }, h("div", { class: "w-[78px] h-[60px] bg-line" }), h("div", { class: "h-2.5 w-12 rounded bg-line" }))));

const trust = (ico, title, text) => h("div", { class: "flex items-start gap-3" },
  h("span", { class: "text-wine shrink-0 mt-0.5" }, icon(ico, 22)),
  h("div", {}, h("h3", { class: "text-[15px] font-semibold text-ink leading-snug" }, title), h("p", { class: "mt-0.5 text-sm text-muted leading-snug" }, text)));


// ---------- Raflar: yatay kaydırmalı ürün bandı, satıcı bandı, koleksiyon kutuları ----------
const shelfBtn = "tw-scope w-10 h-10 rounded-full border border-line bg-white text-ink flex items-center justify-center hover:border-wine hover:text-wine disabled:opacity-35 disabled:hover:border-line disabled:hover:text-ink transition-colors cursor-pointer";
// Ürün olmayan raflar için productRow ile aynı yapı: parmakla kaydırma + masaüstünde oklar
function plainRail(nodes, label, stops) {
  const rail = h("div", { class: "tw-scope flex gap-3 sm:gap-5 overflow-x-auto pb-3 snap-x snap-mandatory no-scrollbar", role: "list", "aria-label": label, tabindex: "0" }, nodes);
  const step = (dir) => rail.scrollBy({ left: dir * rail.clientWidth * 0.9, behavior: "smooth" });
  const prev = h("button", { type: "button", class: shelfBtn, "aria-label": "Öncekiler", onclick: () => step(-1) }, icon("chevron-left", 20));
  const next = h("button", { type: "button", class: shelfBtn, "aria-label": "Sonrakiler", onclick: () => step(1) }, icon("chevron-right", 20));
  const arrows = h("div", { class: "tw-scope hidden md:flex items-center gap-2" }, prev, next);
  const paint = () => { const max = rail.scrollWidth - rail.clientWidth - 2; prev.disabled = rail.scrollLeft <= 2; next.disabled = rail.scrollLeft >= max; arrows.classList.toggle("md:hidden", max <= 0); };
  rail.addEventListener("scroll", paint, { passive: true });
  window.addEventListener("resize", paint);
  stops.push(() => window.removeEventListener("resize", paint));
  requestAnimationFrame(paint);
  return { rail, arrows };
}
// Telefonda raf ekran kenarına kadar uzanır; üçüncü kart kenardan taşıp kaydırma ipucu verir
const bleed = (rail) => rail.classList.add("-mx-4", "px-4", "sm:mx-0", "sm:px-0", "scroll-pl-4", "sm:scroll-pl-0");
function tuneProductRail(rail) {
  bleed(rail);
  for (const c of rail.children) { c.classList.remove("w-[172px]"); c.classList.add("w-[42vw]", "min-w-[148px]", "max-w-[200px]"); }
}

const initial = (name) => (String(name || "?").trim()[0] || "?").toLocaleUpperCase("tr-TR");
function sellerCard(s) {
  const photo = photoUrl(s.photo), av = safeImageUrl(s.avatar_url);
  const rated = s.rating > 0 && s.review_count > 0;
  return h("a", { href: `#/magaza/${s.id}`, role: "listitem", class: "group w-[42vw] min-w-[148px] max-w-[200px] sm:w-[240px] sm:max-w-none shrink-0 snap-start bg-white rounded-xl border border-line overflow-hidden flex flex-col hover:border-wine/40 transition-colors" },
    h("div", { class: "aspect-[16/10] bg-surface overflow-hidden" }, photo ? h("img", { src: photo, alt: "", loading: "lazy", decoding: "async", class: "w-full h-full object-cover" }) : null),
    h("div", { class: "px-3 pb-3 sm:px-4 sm:pb-4 flex flex-col items-center text-center flex-1" },
      h("span", { class: "-mt-7 w-14 h-14 rounded-full border-[3px] border-white bg-wine-soft text-wine flex items-center justify-center font-display text-xl font-semibold overflow-hidden shrink-0" },
        av ? h("img", { src: av, alt: "", class: "w-full h-full object-cover", loading: "lazy" }) : initial(s.full_name)),
      h("h3", { class: "mt-1.5 text-sm sm:text-base font-semibold text-ink leading-snug line-clamp-1 max-w-full group-hover:text-wine" }, s.full_name),
      h("p", { class: "mt-0.5 text-xs sm:text-sm text-muted flex items-center gap-1 justify-center flex-wrap" },
        rated ? [h("span", { class: "inline-flex items-center gap-0.5 text-ink font-medium" }, h("span", { class: "text-[#D9A21B] [&_svg]:fill-current" }, icon("star", 13)), s.rating.toFixed(1)), h("span", {}, `(${s.review_count})`), h("span", { "aria-hidden": "true" }, "·")] : null,
        h("span", {}, `${s.product_count} ürün`)),
      h("span", { class: "mt-2.5 inline-flex items-center gap-0.5 text-sm font-semibold text-wine" }, "Mağazaya git", icon("chevron-right", 15))));
}

// Koleksiyon kutuları: kategoriye bağlanır
const COLLECTIONS = [
  { title: "Kış sofrası", sub: "Reçel, turşu, salça", art: "yemek", href: "#/urunler?kategori=yemek" },
  { title: "Bebeğe el emeği", sub: "Patik, battaniye, oyuncak", art: "bebek", href: "#/urunler?kategori=bebek" },
  { title: "Hediye fikirleri", sub: "Sevdiğinize özel", art: "hediyelik", href: "#/urunler?kategori=hediyelik" },
  { title: "Doğal bakım", sub: "Sabun, krem, kolonya", art: "bakim", href: "#/urunler?kategori=bakim" },
];
const collectionBox = (c) => h("a", { href: c.href, class: "group relative overflow-hidden min-h-[124px] sm:min-h-[180px] border border-line rounded-none p-3.5 sm:p-5 flex flex-col" },
  collectionArt(c.art),
  h("div", { class: "relative max-w-[62%] sm:max-w-[54%]" },
    h("h3", { class: "font-display text-base sm:text-xl font-semibold text-ink leading-tight" }, c.title),
    h("p", { class: "mt-1 text-xs sm:text-sm text-ink/70 leading-snug" }, c.sub)),
  h("span", { class: "relative mt-auto pt-3 inline-flex items-center gap-0.5 text-sm font-semibold text-ink group-hover:text-wine" }, "Göz at", icon("chevron-right", 15)));

// Bantlar arası ince şerit: dürüst, kısa bir güvence ya da çağrı
const strip = (ico, text, linkText, href, bg) => h("a", { href, class: `flex items-center gap-3 rounded-2xl border border-line px-4 py-3 sm:px-6 sm:py-4 min-h-[56px] ${bg}` },
  h("span", { class: "text-wine shrink-0" }, icon(ico, 22)),
  h("p", { class: "flex-1 min-w-0 text-sm sm:text-base font-medium text-ink leading-snug" }, text),
  h("span", { class: "shrink-0 inline-flex items-center gap-0.5 text-sm font-semibold text-wine whitespace-nowrap" }, h("span", { class: "hidden min-[420px]:inline" }, linkText), icon("chevron-right", 16)));

// Kategori bandı başlıkları
const CAT_SHELF = {
  yemek: ["Mutfaktan çıkanlar", "Ev yapımı lezzetler, anne eli değmiş"],
  orgu: ["Her ilmekte emek", "Bebek örgüsünden hırkaya, el örgüsü parçalar"],
  taki: ["Takı ve aksesuar", "Doğal taş, boncuk işi, el yapımı"],
  "ev-susu": ["Eviniz için", "Dantel, seramik, mum ve el emeği süsler"],
};

export default async function render(root) {
  const stops = [];
  const KEYS = ["drop", "foryou", "near", "fresh", "best", "sellers", "budget", "followed", "recent"];
  const slots = Object.fromEntries(["circles", "style", "gallery", "extras", "cats", "collections", ...KEYS].map((k) => [k, h("div")]));
  const secs = Object.fromEntries(KEYS.map((k) => [k, h("section", { class: WRAP + " w-full" }, slots[k])]));
  const shown = new Set(); // başka bantta gösterilen ürünler: tekrar çıkmasın

  slots.circles.replaceChildren(skelCircles());
  const skeletons = ["foryou", "fresh", "best", "sellers", "budget"]; // "drop" ve "near" yalnız veri varsa görünür; iskeleti sonradan çökerek sayfayı kaydırırdı
  if (state.user) skeletons.push("followed");
  if (recentIds().length) skeletons.push("recent");
  for (const k of KEYS) { if (skeletons.includes(k)) slots[k].replaceChildren(skelRow()); else secs[k].hidden = true; }
  const circlesSec = h("section", { class: `${WRAP} pt-3 sm:pt-8 w-full`, "aria-label": "Ana kategoriler" }, slots.circles);

  root.append(h("div", { class: "tw-scope space-y-5 sm:space-y-16" },
    circlesSec,

    // Raflar: fiyatı düşenler, size özel, yakınınızda, güven şeridi, koleksiyonlar, yeni, çok satan, üreticiler, kategoriler, bütçe, takip, son bakılanlar
    secs.drop, secs.foryou, secs.near,
    h("section", { class: WRAP + " w-full" }, strip("shield-check", "Teslim alana kadar paranız emanette.", "Nasıl çalışır?", "#/rehber", "bg-[#FDF5E8]")),
    h("section", { class: WRAP + " w-full" }, slots.collections),
    secs.fresh, secs.best,
    h("section", { class: WRAP + " w-full" }, strip("sparkles", "Yeni üretici misiniz? İlan açmak ücretsiz, ilk ilanı Ayşe Abla’yla birlikte hazırlarsınız.", "Tezgâh aç", "#/sat", "bg-[#F9EEF2]")),
    secs.sellers,
    slots.cats,
    secs.budget, secs.followed, secs.recent,

    // 5. İki afiş
    h("section", { class: WRAP + " w-full" },
      h("div", { class: "grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6" },
        h("div", { class: "group rounded-2xl p-5 sm:p-8 border border-line bg-[#FDF5E8] flex flex-col justify-between gap-4 sm:gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-[#925812]" }, "Mutfaktan taze"), h("h3", { class: "mt-1.5 font-display text-xl sm:text-2xl font-semibold text-ink" }, "Kışlığınızı komşunuzdan alın"),
            h("p", { class: "mt-1.5 text-sm sm:text-base text-[#524336] leading-relaxed" }, "Reçel, turşu, salça, el açması mantı. Annelerin tarifi, komşunun elinden. Mahalleden elden ya da özenle paketlenip kargoyla.")),
          h("div", {}, h("a", { href: "#/urunler?kategori=yemek", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-white text-ink border border-[#E5D5BC] font-semibold text-base hover:bg-surface transition-colors" }, h("span", {}, "Sofraya bak"), icon("arrow-right", 16)))),
        h("div", { class: "group rounded-2xl p-5 sm:p-8 border border-line bg-[#F9EEF2] flex flex-col justify-between gap-4 sm:gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-wine" }, "Ayşe Abla yanında"), h("h3", { class: "mt-1.5 font-display text-xl sm:text-2xl font-semibold text-ink" }, "Evde yaptığınız şey, başkasının sofrasında"),
            h("p", { class: "mt-1.5 text-sm sm:text-base text-[#4D363E] leading-relaxed" }, `İlan açmak ücretsiz. Sadece kartlı satışta %${PCT} güvenli ödeme payı kesilir; elden nakit satışta hiçbir şey kesilmez.`)),
          h("div", {}, h("a", { href: "#/sat", "data-highlight": "bir-sey-sat", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-wine text-white font-semibold text-base hover:bg-wine-hover transition-colors" }, h("span", {}, "İlk ilanımı açayım"), icon("arrow-right", 16)))))),

    slots.extras,

    // 7. Güven şeridi
    h("section", { class: "hidden sm:block border-y border-line py-9" },
      h("div", { class: WRAP }, h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-5" },
        trust("shield-check", "Para emanette", "Siz “teslim aldım” diyene kadar ödeme güvende bekler."),
        trust("truck", "Elden ya da kargoyla", "Komşunuzdan elden alın, isterseniz Türkiye’nin her yerine kargolayın."),
        trust("repeat", "Kolay iptal, kolay iade", "Kargodan önce tek dokunuşla iptal; sorun çıkarsa ödeme dondurulur."),
        trust("message", "Ayşe Abla yanında", "İlan açarken, fotoğraf çekerken sesle yardım eder.")))),

    // 8. Tarzını bul
    h("section", { class: WRAP + " w-full" }, slots.style),

    // 9. 3 adımda satışa çık
    h("section", { class: WRAP + " w-full", id: "nasil" },
      h("div", { class: "text-center max-w-2xl mx-auto mb-5 sm:mb-9" },
        h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Satmak üç adım"),
        h("p", { class: "mt-1 sm:mt-2 text-sm sm:text-base text-muted" }, "Uzun form yok. Fotoğrafı çekin, ürünü anlatın, yayına alın.")),
      h("div", { class: "grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6" }, [
        ["camera", "1", "Fotoğraf", "Ürünü çekin ya da galeriden seçin. Arka plan dağınıksa yapay zekâyla değiştirebilirsiniz."],
        ["mic", "2", "Ses", "Ne yaptığınızı sesinizle anlatın. Başlık, açıklama ve kategori kendiliğinden dolsun."],
        ["sparkles", "3", "Yayınla", "Fiyatı ve teslimat şeklini onaylayın; ilanınız mahallenizde ve Türkiye’de görünsün."],
      ].map(([ico, n, t, d]) => h("div", { class: "p-4 sm:p-6 rounded-2xl bg-white border border-line flex sm:block items-start gap-3.5" },
        h("div", { class: "flex items-center gap-3 sm:mb-3 shrink-0" },
          h("span", { class: "w-10 h-10 rounded-full bg-wine-soft text-wine flex items-center justify-center font-display text-lg font-semibold tabular-nums" }, n),
          h("span", { class: "hidden sm:inline text-wine" }, icon(ico, 20))),
        h("div", { class: "min-w-0" }, h("h3", { class: "text-base sm:text-lg font-semibold text-ink" }, t), h("p", { class: "mt-1 sm:mt-2 text-sm sm:text-base text-muted leading-relaxed" }, d)))))),

    // 10. Galeri
    h("section", { class: WRAP + " w-full" }, slots.gallery),

    // 11. Satıcı bandı + rehber kartı
    h("section", { class: `${WRAP} w-full space-y-6` },
      h("div", { class: "rounded-2xl border border-line bg-surface p-4 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4" },
        h("div", { class: "flex items-start gap-4" },
          h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("book", 24)),
          h("div", {}, h("h3", { class: "font-display text-xl font-semibold text-ink" }, "Femoria nasıl kullanılır?"),
            h("p", { class: "mt-1 text-base text-muted" }, "Sesli anlatımlı adım adım rehber, komisyon tablosu ve sık sorulanlar."))),
        h("a", { href: "#/rehber", "data-highlight": "rehber", class: "px-6 min-h-[48px] rounded-full border border-wine text-wine text-base font-semibold hover:bg-wine-soft transition-colors whitespace-nowrap shrink-0 inline-flex items-center" }, "Rehberi aç"))),
  ));

  // ---------- Kategoriler: yuvarlak şerit + "Tarzını bul" ----------
  let groups = [];
  const paintCats = () => {
    if (!groups.length) return;
    catShelves();
    const circle = (href, badge, name) => h("a", { href, class: "group flex flex-col items-center gap-1.5 w-[84px] sm:w-auto sm:min-w-[104px] py-1.5 sm:py-2 sm:px-1 shrink-0 active:opacity-70" },
      h("span", { class: "group-active:scale-95 sm:group-hover:-translate-y-0.5 transition-transform duration-200" }, badge),
      h("span", { class: "text-[12px] sm:text-sm font-semibold text-ink group-hover:text-wine text-center leading-[1.2] text-balance" }, name));
    slots.circles.replaceChildren(h("div", { class: "flex items-start sm:justify-between gap-1.5 sm:gap-4 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0" },
      circle("#/urunler", allBadge(64, { cls: "!rounded-full" }), "Tümü"),
      ...groups.map((g) => circle(`#/urunler?kategori=${g.slug}`, categoryBadge(g.slug, { size: 64, cls: "!rounded-full" }), g.name))));
    const cards = groups.slice(0, 8);
    slots.style.replaceChildren(
      h("div", { class: "mb-4 sm:mb-6" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Tezgâhları gez"),
        h("p", { class: "mt-1.5 text-sm sm:text-base text-muted" }, "Reçelden örgüye, sabundan saksıya. Aradığınız bir dokunuş ötede.")),
      h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4" }, cards.map((g) => h("a", {
        href: `#/urunler?kategori=${g.slug}`,
        class: "group text-left p-3.5 sm:p-5 bg-white border border-line rounded-none hover:border-wine/40 transition-colors flex flex-col sm:flex-row items-start gap-2.5 sm:gap-4",
      },
        h("span", { class: "shrink-0" }, categoryBadge(g.slug, { size: 52, wide: true })),
        h("div", { class: "min-w-0" }, h("h3", { class: "text-base font-semibold text-ink group-hover:text-wine transition-colors" }, g.name),
          h("p", { class: "hidden sm:block mt-1 text-sm text-muted leading-snug line-clamp-2" }, GROUP_TEXT[g.slug] || ""))))));
  };
  getCategories().then((list) => { groups = categoryTree(list).filter((g) => g.slug !== "diger"); paintCats(); }).catch(() => {});

  // ---------- Galeri: satıcıların son ürünleri, standart ürün kartıyla ----------
  const seen = new Map();
  const learn = (rows) => {
    for (const p of rows || []) { if (photoUrl(p.photos?.[0]) && !seen.has(p.id)) seen.set(p.id, p); }
    const list = [...seen.values()].slice(0, 4);
    if (list.length < 4) return;
    slots.gallery.replaceChildren(
      h("div", { class: "mb-4 sm:mb-6" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Bugün tezgâhta neler var?"), h("p", { class: "mt-1.5 text-sm sm:text-base text-muted" }, "Üretici kadınların tezgâhından birkaç kare.")),
      h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5" }, list.map(productCard)));
  };

  // ---------- Raf yardımcıları ----------
  const hide = (key) => { slots[key].replaceChildren(); secs[key].hidden = true; };
  // Aynı ürün üst üste çok bantta çıkmasın: yeterli yeni ürün varsa önceki bantlardakiler çıkarılır
  const unseen = (rows, min = 6) => { const fresh = rows.filter((p) => !shown.has(p.id)); return fresh.length >= min ? fresh : rows; };
  const shelf = (key, rows, { title, sub, href, dedupe = true, min = 2 }) => {
    const items = (dedupe ? unseen(rows || []) : rows || []).slice(0, 16);
    if (items.length < min) return hide(key);
    items.forEach((p) => shown.add(p.id));
    secs[key].hidden = false;
    const row = productRow(items, title);
    tuneProductRail(row.rail);
    stops.push(row.stop);
    slots[key].replaceChildren(head({ title, sub, href, extra: row.arrows }), row.rail);
  };
  const settled = (p, fn) => p.then((v) => fn(v), () => fn([]));

  // ---------- Koleksiyon kutuları (ağ gerektirmez) ----------
  slots.collections.replaceChildren(
    h("div", { class: "mb-3 sm:mb-5" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Sizin için derledik"),
      h("p", { class: "hidden sm:block mt-1.5 text-base text-muted" }, "Mevsime ve ihtiyaca göre bir araya getirdiğimiz tezgâhlar")),
    h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4" }, COLLECTIONS.map(collectionBox)));

  // ---------- Kategori bantları: ilk 4 ana kategori ----------
  let catDone = false;
  const catShelves = () => {
    if (catDone) return; catDone = true;
    const top = groups.filter((g) => g.slug !== "diger").slice(0, 4);
    const wrap = [];
    top.forEach((g) => {
      const slot = h("div", { class: "min-h-[40px]" }, skelRow());
      const sec = h("section", { class: WRAP + " w-full" }, slot);
      wrap.push(sec);
      const [title, sub] = CAT_SHELF[g.slug] || [g.name, ""];
      categoryShelfProducts(g.slug, { limit: 24 }).then((rows) => {
        const items = unseen(rows).slice(0, 14);
        if (items.length < 3) return sec.remove();
        items.forEach((p) => shown.add(p.id));
        const row = productRow(items, title); tuneProductRail(row.rail); stops.push(row.stop);
        slot.replaceChildren(head({ title, sub, href: `#/urunler?kategori=${g.slug}`, extra: row.arrows }), row.rail);
      }, () => sec.remove());
    });
    slots.cats.replaceChildren(h("div", { class: "space-y-5 sm:space-y-16" }, wrap));
  };


  // ---------- Veri: bantlar geldikçe dolar ----------
  const place = getBrowsePlace();
  const nearCity = place?.city || state.profile?.city || null;
  const nearDistrict = place?.city ? place.district || null : state.profile?.district || null;
  const recentP = recentProducts(recentIds()).catch(() => []);
  const favP = state.user ? listFavoriteProducts().catch(() => []) : Promise.resolve([]);

  // Sırayla: yeni ve çok satan raflarda öncelik eklenir; her biri hazır olunca çizilir
  settled(priceDropProducts({ limit: 16 }), (rows) => shelf("drop", rows, { title: "Fiyatı düşenler", sub: "Son günlerde fiyatını indiren üreticilerden", href: "#/urunler?sirala=yeni", dedupe: false, min: 2 }));

  // Size özel: gezilenler + favoriler → kategori puanı; veri azsa "Mahallede çok sevilenler"
  Promise.all([recentP, favP]).then(async ([rec, favs]) => {
    learn(rec);
    const weights = {};
    rec.forEach((p, i) => { weights[p.category] = (weights[p.category] || 0) + Math.max(0.3, 1 - i * 0.1); });
    favs.forEach((p) => { weights[p.category] = (weights[p.category] || 0) + 1.5; });
    const exclude = [...rec, ...favs].map((p) => p.id);
    const picks = Object.keys(weights).length ? await forYouProducts({ weights, exclude, limit: 16 }) : [];
    if (picks.length >= 4) return shelf("foryou", picks, { title: "Senin için seçtiklerimiz", sub: "Baktıklarınıza ve beğendiklerinize yakın el emekleri", href: "#/urunler?sirala=onerilen", dedupe: false });
    shelf("foryou", await popularProducts({ limit: 16 }), { title: "Mahallede çok sevilenler", sub: "Komşuların en çok baktığı el emekleri", href: "#/urunler?sirala=onerilen", dedupe: false });
  }).catch(() => hide("foryou"));

  // Son baktıkların
  recentP.then((rec) => {
    if (rec.length < 1) return hide("recent");
    shelf("recent", rec, { title: "Son baktıklarım", sub: "Kaldığınız yerden devam edin", dedupe: false, min: 1 });
  });

  // Yakınında
  if (nearCity) {
    const qs = new URLSearchParams({ il: nearCity }); if (nearDistrict) qs.set("ilce", nearDistrict);
    settled(listProducts({ city: nearCity, district: nearDistrict, sort: "yeni", limit: 12 }).then((r) => r.rows), (rows) =>
      shelf("near", rows, { title: "Yakınınızdaki ürünler", sub: `${[nearDistrict, nearCity].filter(Boolean).join(", ")} çevresindeki el emekleri`, href: `#/urunler?${qs}`, dedupe: false }));
  } else hide("near");

  settled(newestProducts({ limit: 30 }), (rows) => {
    learn(rows);
    if (!rows.length) {
      hide("fresh");
      return;
    }
    shelf("fresh", rows, { title: "Yeni eklenenler", sub: "Bu hafta mutfaktan, atölyeden yeni çıkanlar", href: "#/urunler?sirala=yeni" });
  });
  settled(bestSellers({ limit: 30 }), (rows) => shelf("best", rows, { title: "En çok satanlar", sub: "Komşuların tekrar tekrar sipariş verdiği el emekleri", href: "#/urunler?sirala=satan" }));
  settled(budgetProducts({ max: 150, limit: 30 }), (rows) => shelf("budget", rows, { title: "Bütçe dostu: 150 TL altı", sub: "Küçük harcamalara büyük emek", href: "#/urunler?max=150&sirala=onerilen" }));
  settled(topSellers({ limit: 12 }), (rows) => {
    if (rows.length < 3) return hide("sellers");
    secs.sellers.hidden = false;
    const { rail, arrows } = plainRail(rows.map(sellerCard), "Mahallemizin üreticileri", stops);
    bleed(rail);
    slots.sellers.replaceChildren(head({ title: "Mahallemizin üreticileri", sub: "Tezgâhına uğrayın, ürünlerinin hepsine bakın", href: "#/urunler?sirala=onerilen", extra: arrows }), rail);
  });
  if (state.user) {
    settled(followedProducts(16), (rows) => shelf("followed", rows, { title: "Takip ettiklerinizden", sub: "Takip ettiğiniz tezgâhların yeni ürünleri", href: "#/favoriler", dedupe: false }));
  }

  // Cinsiyet seçmemiş (eski) hesaplara bir kerelik hatırlatma
  if (state.user && state.profile && !state.profile.gender) {
    slots.extras.replaceChildren(h("div", { class: WRAP + " w-full" }, h("a", { href: "#/ayarlar?hitap=1", class: "flex items-center gap-4 rounded-2xl border border-line bg-surface p-5 hover:border-wine transition-colors" },
      h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("user", 24)),
      h("div", { class: "flex-1" }, h("h3", { class: "font-display text-lg font-semibold text-ink" }, "Size nasıl hitap edelim?"),
        h("p", { class: "text-sm text-muted" }, "Cinsiyetinizi seçerseniz size “Hanım” ya da “Bey” diye hitap ederiz. Başkalarına gösterilmez.")),
      icon("chevron-right", 20))));
  }

  // Giriş yapmış, hiç ürünü olmayan üyeye küçük "Siz de satın" kartı (tek hafif sorgu; hata olursa hiçbir şey eklenmez)
  if (state.user) {
    applyPendingReferral(); // davetle gelip e-posta onayından dönenler: kod sessizce uygulanır
    myProductCount().then((n) => {
      if (n !== 0) return;
      slots.extras.append(h("div", { class: WRAP + " w-full", "data-sell-promo": "" },
        h("div", { class: "flex flex-col gap-3 rounded-none border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between" },
          h("div", { class: "min-w-0" },
            h("h3", { class: "m-0 text-xl font-bold text-ink" }, "Siz de satın"),
            h("p", { class: "m-0 mt-1 text-base leading-snug text-muted" }, "Evde yaptığınız şeyi komşularınıza ulaştırın. İlan açmak ücretsiz.")),
          h("a", { href: "#/sat", class: "inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-wine px-6 text-base font-bold text-white hover:bg-wine-hover" }, "Satmaya başla"))));
    }).catch(() => {});
  }

  return () => stops.forEach((s) => s && s());
}
