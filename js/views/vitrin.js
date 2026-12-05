// Vitrin (Ana sayfa) — Stitch tasarımı: giriş, yuvarlak kategori şeridi, öne çıkan satırlar, iki afiş, güven şeridi,
// sana özel bölümler, "Tarzını bul", 3 adım, galeri, satıcı bandı ve rehber kartı.
import { h, emptyState, icon } from "../ui.js";
import { state } from "../store.js";
import {
  latestProducts, followedProducts, recentProducts, recommendedProducts, getCategories, categoryTree, listProducts, photoUrl,
} from "../api.js";
import { productRow, productCard } from "../components.js";
import { recentIds } from "../recent.js";
import { listFavoriteProducts } from "../favorites.js";
import { categoryBadge, categoryGlyphSvg, categoryTint, allBadge } from "../category-art.js";
import { getBrowsePlace } from "../components.js";
import { COMMISSION_RATE } from "../config.js";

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

// Bölüm başlığı: serif başlık + alt yazı + sağda "Tümünü gör" (ve oklar)
function head({ title, sub, href, extra }) {
  return h("div", { class: "flex items-end justify-between gap-3 mb-3 sm:mb-5" },
    h("div", { class: "min-w-0" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, title), sub ? h("p", { class: "hidden sm:block mt-1 text-base text-muted" }, sub) : null),
    h("div", { class: "flex items-center gap-3 shrink-0" }, extra || null,
      href ? h("a", { href, class: "inline-flex items-center gap-0.5 text-sm sm:text-base font-semibold text-wine hover:underline whitespace-nowrap min-h-[44px] pl-2 -mr-1" }, "Tümünü gör", icon("chevron-right", 16)) : null));
}

// Yüklenirken gösterilen iskelet satırları
const skelRow = (n = 3) => h("div", { class: "animate-pulse", "aria-hidden": "true" },
  h("div", { class: "h-6 w-44 rounded-md bg-line mb-4" }),
  h("div", { class: "flex gap-3 sm:gap-5 overflow-hidden" }, Array.from({ length: n }, () => h("div", { class: "w-[168px] sm:w-[240px] shrink-0" },
    h("div", { class: "aspect-square rounded-xl bg-line" }), h("div", { class: "h-3 w-3/4 rounded bg-line mt-3" }), h("div", { class: "h-3 w-1/3 rounded bg-line mt-2" })))));
const skelCircles = () => h("div", { class: "flex gap-3 overflow-hidden animate-pulse -mx-4 px-4 sm:mx-0 sm:px-0", "aria-hidden": "true" },
  Array.from({ length: 7 }, () => h("div", { class: "flex flex-col items-center gap-2 w-[72px] shrink-0" }, h("div", { class: "w-[60px] h-[60px] rounded-full bg-line" }), h("div", { class: "h-2.5 w-12 rounded bg-line" }))));

// Telefonda hero altındaki kısa güven şeridi
const trustChip = (ico, tint, fg, text) => h("a", { href: "#/rehber#mesajlasmak", class: "flex items-center gap-2 pl-2 pr-3.5 min-h-[44px] rounded-full bg-white border border-line shrink-0 whitespace-nowrap" },
  h("span", { class: "w-7 h-7 rounded-full flex items-center justify-center", style: { backgroundColor: tint, color: fg } }, icon(ico, 16)),
  h("span", { class: "text-[13px] font-semibold text-ink" }, text));

const trust = (ico, tint, fg, title, text) => h("div", { class: "flex items-start gap-3.5 p-2 rounded-2xl" },
  h("span", { class: "w-11 h-11 rounded-2xl flex items-center justify-center shrink-0", style: { backgroundColor: tint, color: fg } }, icon(ico, 20)),
  h("div", {}, h("h3", { class: "text-base font-semibold text-ink" }, title), h("p", { class: "mt-1 text-sm text-muted leading-relaxed" }, text)));


// Giriş kaydırıcısı: yeni slayt eklemek için bu listeye bir satır ekleyin.
// photo: assets/images altına koyduğunuz fotoğraf; yoksa kategori simgeleriyle renkli bir sahne çizilir.
const SLIDES = [
  { photo: "assets/images/hero-atolye.jpg", alt: "Güneşli bir mutfak masasında ev yapımı reçel kavanozları ve el örgüsü şal",
    short: "Komşunun sofrasına el emeği", kicker: "Türkiye’nin kadın emeği mahalle pazarı", title: "Ev mutfağından ve atölyeden komşunun sofrasına",
    text: "Reçeller, el açması mantılar, doğal sabunlar ve örgüler. Paran teslim onayına kadar güvende, teslimat kapında ya da mahallende.",
    cta: ["Alışverişe başla", "#/urunler"] },
  { scene: ["yemek", ["kurutmalik", "hediyelik", "bahce", "bakim"]], short: "Anne eli değmiş lezzetler", kicker: "Mutfaktan taze", title: "Ev yapımı lezzetler, anne eli değmiş gibi",
    text: "Katkısız reçeller, turşular, mantılar ve baklavalar. Mahalleden ya da özenli kargoyla kapında.", cta: ["Lezzetlere bak", "#/urunler?kategori=yemek"] },
  { scene: ["orgu", ["taki", "giyim", "bebek", "ev-susu"]], short: "Her ilmekte emek var", kicker: "Her ilmekte emek var", title: "El örgüsü ve takılar, tek tek yapıldı",
    text: "Bebek patiğinden hırkaya, doğal taş kolyeden amigurumiye kadar eşi olmayan parçalar.", cta: ["El işlerine bak", "#/urunler?kategori=orgu"] },
  { scene: ["bakim", ["hediyelik", "bahce", "yemek", "taki"]], short: "Doğal bakım ve hediyeler", kicker: "Doğal ve özel", title: "Doğal bakım ve hediyelik ürünler",
    text: "Zeytinyağlı sabunlar, kolonyalar ve sevdiklerinize özel hazırlanmış hediye setleri.", cta: ["Keşfet", "#/urunler?kategori=bakim"] },
];
const ORBIT = ["top-[10%] left-[10%]", "top-[14%] right-[10%]", "bottom-[12%] left-[16%]", "bottom-[10%] right-[14%]"];
const glyphDisc = (slug, cls, size) => h("span", { class: `absolute flex items-center justify-center rounded-full bg-white shadow-lg [&_svg]:w-[62%] [&_svg]:h-[62%] ${cls}`, style: { width: size, height: size },
  html: categoryGlyphSvg(slug) });

function slideVisual(sl) {
  if (sl.photo) return h("img", { src: sl.photo, alt: sl.alt || "", class: "w-full h-full object-cover absolute inset-0", loading: "lazy", decoding: "async" });
  const [main, others] = sl.scene; const { bg } = categoryTint(main);
  return h("div", { class: "absolute inset-0 overflow-hidden", style: { background: `linear-gradient(135deg, ${bg}, #fff 120%)` }, "aria-hidden": "true" },
    h("span", { class: "absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/60" }),
    h("span", { class: "absolute -bottom-12 -left-8 w-56 h-56 rounded-full bg-white/50" }),
    glyphDisc(main, "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2", "clamp(76px, 18vw, 220px)"),
    ...others.map((slug, i) => glyphDisc(slug, ORBIT[i], "clamp(32px, 7vw, 84px)")));
}

function heroCarousel(stops) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cur = 0, timer = null, paused = false;
  const panes = SLIDES.map((sl, i) => h("div", { class: `col-start-1 row-start-1 grid grid-cols-[minmax(0,1fr)_116px] sm:grid-cols-1 lg:grid-cols-12 items-stretch transition-opacity duration-500 ${i ? "opacity-0 pointer-events-none" : ""}`, "aria-hidden": String(!!i), role: "group", "aria-label": `Slayt ${i + 1} / ${SLIDES.length}` },
    h("div", { class: "lg:col-span-6 p-4 pr-2 sm:p-10 lg:p-12 pb-11 sm:pb-16 flex flex-col justify-center order-1 sm:order-2 lg:order-1 min-w-0" },
      h("p", { class: "hidden sm:block text-sm font-medium text-wine mb-2.5" }, sl.kicker),
      h(i === 0 ? "h1" : "h2", { class: "font-display text-xl min-[380px]:text-[22px] sm:text-4xl lg:text-[42px] font-semibold text-ink leading-[1.15] tracking-tight" },
        h("span", { class: "sm:hidden" }, sl.short), h("span", { class: "hidden sm:inline" }, sl.title)),
      h("p", { class: "hidden sm:block mt-4 text-base sm:text-lg text-muted leading-relaxed max-w-xl" }, sl.text),
      h("div", { class: "mt-3.5 sm:mt-7 flex flex-wrap items-center gap-3.5" },
        h("a", { href: sl.cta[1], ...(i === 0 ? { "data-highlight": "bir-sey-sat" } : {}), class: "group inline-flex items-center gap-2 px-4 sm:px-7 min-h-[44px] sm:min-h-[48px] whitespace-nowrap rounded-full bg-wine text-white text-sm sm:text-base font-semibold hover:bg-wine-hover transition-all duration-200" },
          h("span", {}, sl.cta[0]), h("span", { class: "hidden sm:inline group-hover:translate-x-0.5 transition-transform duration-200" }, icon("arrow-right", 20))),
        h("a", { href: "#/rehber", class: "hidden sm:inline-flex items-center gap-2 px-5 min-h-[48px] rounded-full border border-line bg-white text-base font-medium text-ink hover:border-wine hover:text-wine transition-colors" }, "Nasıl çalışır?"))),
    h("div", { class: "lg:col-span-6 min-h-[176px] sm:min-h-[300px] lg:min-h-[420px] relative order-2 sm:order-1 lg:order-2" }, slideVisual(sl))));
  const dots = SLIDES.map((_, i) => h("button", { type: "button", "aria-label": `${i + 1}. slayta git`, class: "w-2.5 h-2.5 rounded-full bg-line transition-all", onclick: () => { go(i); restart(); } }));
  function go(n) {
    cur = (n + SLIDES.length) % SLIDES.length;
    panes.forEach((p, i) => {
      p.classList.toggle("opacity-0", i !== cur); p.classList.toggle("pointer-events-none", i !== cur);
      p.setAttribute("aria-hidden", String(i !== cur)); p.toggleAttribute("inert", i !== cur);
    });
    dots.forEach((d, i) => { d.className = `h-2 sm:h-2.5 rounded-full transition-all ${i === cur ? "w-5 sm:w-6 bg-wine" : "w-2 sm:w-2.5 bg-line hover:bg-muted"}`; d.setAttribute("aria-current", String(i === cur)); });
  }
  const restart = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => { if (!paused && !document.hidden) go(cur + 1); }, 6500); };
  const arrow = (dir, side, ico) => h("button", { type: "button", "aria-label": dir < 0 ? "Önceki slayt" : "Sonraki slayt", onclick: () => { go(cur + dir); restart(); },
    class: `hidden sm:flex absolute top-1/2 -translate-y-1/2 ${side} z-10 w-10 h-10 items-center justify-center rounded-full bg-white/90 border border-line text-ink shadow-sm hover:bg-white` }, icon(ico, 18));
  const box = h("div", { class: "relative bg-surface rounded-2xl border border-line overflow-hidden grid touch-pan-y", "aria-roledescription": "carousel", "aria-label": "Öne çıkanlar",
      onmouseenter: () => (paused = true), onmouseleave: () => (paused = false), onfocusin: () => (paused = true), onfocusout: () => (paused = false) },
    ...panes,
    h("div", { class: "absolute bottom-3.5 left-4 sm:bottom-4 sm:left-10 lg:left-12 flex items-center gap-2 z-10" }, ...dots),
    arrow(-1, "left-3", "chevron-left"), arrow(1, "right-3", "chevron-right"));
  // Dokunmayla kaydırma
  let tx = 0, ty = 0;
  box.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(cur + (dx < 0 ? 1 : -1)); restart(); }
  }, { passive: true });
  go(0); restart(); stops.push(() => clearInterval(timer));
  return box;
}

export default async function render(root) {
  const stops = [];
  const slots = Object.fromEntries(["circles", "near", "loved", "fresh", "personal", "recent", "followed", "style", "gallery", "extras"].map((k) => [k, h("div")]));

  slots.circles.replaceChildren(skelCircles());
  slots.loved.replaceChildren(skelRow());
  // Telefonda önce kategori daireleri (Trendyol gibi), sonra afiş
  const heroSec = h("section", { class: `${WRAP} pt-1 sm:pt-8 w-full` }, heroCarousel(stops));
  const circlesSec = h("section", { class: `${WRAP} pt-3 sm:pt-0 w-full`, "aria-label": "Ana kategoriler" }, slots.circles);
  const topSecs = matchMedia("(max-width: 639px)").matches ? [circlesSec, heroSec] : [heroSec, circlesSec];

  root.append(h("div", { class: "tw-scope space-y-5 sm:space-y-16" },
    ...topSecs,

    // Telefonda kısa güven şeridi
    h("section", { class: "sm:hidden w-full", "aria-label": "Güvence" },
      h("div", { class: "flex gap-2 overflow-x-auto no-scrollbar px-4" },
        trustChip("shield-check", "#F9EEF2", "#6E1E39", "Güvenli ödeme"),
        trustChip("truck", "#EFF5F0", "#355E3B", "Mahalle satıcıları"),
        trustChip("repeat", "#FDF5E8", "#925812", "Kolay iade"))),

    // 3-4. Satırlar
    h("section", { class: WRAP + " w-full" }, slots.near),
    h("section", { class: WRAP + " w-full" }, slots.loved),
    h("section", { class: WRAP + " w-full" }, slots.fresh),

    // 5. İki afiş
    h("section", { class: WRAP + " w-full" },
      h("div", { class: "grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6" },
        h("div", { class: "group rounded-2xl p-5 sm:p-8 border border-line bg-[#FDF5E8] hover:-translate-y-0.5 hover:shadow-md transition-all duration-300 flex flex-col justify-between gap-4 sm:gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-[#925812]" }, "Mutfaktan taze"), h("h3", { class: "mt-1.5 font-display text-xl sm:text-2xl font-semibold text-ink" }, "Ev yapımı lezzetler"),
            h("p", { class: "mt-1.5 text-sm sm:text-base text-[#524336] leading-relaxed" }, "Katkısız reçeller, el açması mantılar, turşular ve baklavalar mahalleden ya da özenli kargoyla kapında.")),
          h("div", {}, h("a", { href: "#/urunler?kategori=yemek", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-white text-ink border border-[#E5D5BC] font-semibold text-base hover:bg-surface transition-colors" }, h("span", {}, "Lezzetleri gör"), icon("arrow-right", 16)))),
        h("div", { class: "group rounded-2xl p-5 sm:p-8 border border-line bg-[#F9EEF2] hover:-translate-y-0.5 hover:shadow-md transition-all duration-300 flex flex-col justify-between gap-4 sm:gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-wine" }, "Ayşe Abla yanında"), h("h3", { class: "mt-1.5 font-display text-xl sm:text-2xl font-semibold text-ink" }, "Ücretsiz ilan aç, evden kazan"),
            h("p", { class: "mt-1.5 text-sm sm:text-base text-[#4D363E] leading-relaxed" }, `İlan açmak ücretsizdir. Yalnızca kartlı satışlarda %${PCT} güvenli ödeme payı alınır; elden nakit satışlar komisyonsuzdur.`)),
          h("div", {}, h("a", { href: "#/sat", "data-highlight": "bir-sey-sat", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-wine text-white font-semibold text-base hover:bg-wine-hover transition-colors" }, h("span", {}, "Ücretsiz ilan aç"), icon("arrow-right", 16)))))),

    // 6. Sana özel / gezdiklerin / takip ettiklerin
    h("section", { class: WRAP + " w-full" }, slots.personal),
    h("section", { class: WRAP + " w-full" }, slots.recent),
    h("section", { class: WRAP + " w-full" }, slots.followed),
    slots.extras,

    // 7. Güven şeridi
    h("section", { class: "hidden sm:block bg-surface border-y border-line py-10" },
      h("div", { class: WRAP }, h("div", { class: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" },
        trust("shield-check", "#F9EEF2", "#6E1E39", "Güvenli ödeme", "Ödemeniz siz “Teslim aldım” diyene kadar emanet hesabında güvende bekler."),
        trust("truck", "#EFF5F0", "#355E3B", "Kargo veya elden teslim", "İster komşunuzdan elden alın, ister Türkiye’nin her yerine kargoyla."),
        trust("repeat", "#FDF5E8", "#925812", "Kolay iptal ve iade", "Kargo öncesi tek tuşla iptal, sorun bildirildiğinde ödemeniz dondurulur."),
        trust("message", "#F3F0FA", "#553C8B", "Ayşe Abla yanınızda", "İlan açmaktan fotoğraf düzenlemeye kadar her adımda sesli ve sıcak yardım.")))),

    // 8. Tarzını bul
    h("section", { class: WRAP + " w-full" }, slots.style),

    // 9. 3 adımda satışa çık
    h("section", { class: WRAP + " w-full", id: "nasil" },
      h("div", { class: "text-center max-w-2xl mx-auto mb-5 sm:mb-9" },
        h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "3 adımda satışa çık"),
        h("p", { class: "mt-1 sm:mt-2 text-sm sm:text-base text-muted" }, "Karmaşık formlar yok. Fotoğraf, ses ve yayınla.")),
      h("div", { class: "grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6" }, [
        ["camera", "1", "Fotoğraf", "Ürünün fotoğrafını çek veya galeriden seç. İstersen yapay zeka ile arka planı kaldır ya da değiştir."],
        ["mic", "2", "Ses", "Ne yaptığını sesinle anlat; başlık, açıklama, kategori ve fiyat önerisi otomatik dolsun."],
        ["sparkles", "3", "Yayınla", "Fiyatını ve teslimat şeklini onayla, ilanını mahallenle ve tüm Türkiye’yle paylaş."],
      ].map(([ico, n, t, d]) => h("div", { class: "p-4 sm:p-6 rounded-xl bg-white border border-line flex sm:block items-start gap-3.5" },
        h("div", { class: "flex items-center gap-3 sm:mb-3 shrink-0" },
          h("span", { class: "w-10 h-10 rounded-full bg-wine-soft text-wine flex items-center justify-center font-semibold tabular-nums" }, n),
          h("span", { class: "hidden sm:inline text-wine" }, icon(ico, 20))),
        h("div", { class: "min-w-0" }, h("h3", { class: "text-base sm:text-lg font-semibold text-ink" }, t), h("p", { class: "mt-1 sm:mt-2 text-sm sm:text-base text-muted leading-relaxed" }, d)))))),

    // 10. Galeri
    h("section", { class: WRAP + " w-full" }, slots.gallery),

    // 11. Satıcı bandı + rehber kartı
    h("section", { class: `${WRAP} w-full space-y-6` },
      h("div", { class: "rounded-2xl bg-wine text-white p-6 sm:p-11 flex flex-col md:flex-row items-start md:items-center justify-between gap-6" },
        h("div", { class: "max-w-xl" },
          h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-white" }, "Mutfaktaki lezzetini ya da el işini komşularınla paylaşmaya hazır mısın?"),
          h("p", { class: "mt-2 text-sm sm:text-base text-white/90 leading-relaxed" }, "Ücretsiz mağazanı 2 dakikada aç, Ayşe Abla ile ilk ilanını kolayca yayınla.")),
        h("a", { href: "#/sat", class: "px-8 min-h-[52px] rounded-full bg-white text-wine text-base font-semibold hover:bg-wine-soft transition-colors whitespace-nowrap shrink-0 inline-flex items-center" }, "Satışa başla")),
      h("div", { class: "rounded-2xl border border-line bg-surface p-4 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4" },
        h("div", { class: "flex items-start gap-4" },
          h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("book", 24)),
          h("div", {}, h("h3", { class: "font-display text-xl font-semibold text-ink" }, "Femoria’yı nasıl kullanırım?"),
            h("p", { class: "mt-1 text-base text-muted" }, "Sesli anlatımlı adım adım rehber, komisyon tablosu ve sık sorulan sorular."))),
        h("a", { href: "#/rehber", "data-highlight": "rehber", class: "px-6 min-h-[48px] rounded-full border border-wine text-wine text-base font-semibold hover:bg-wine-soft transition-colors whitespace-nowrap shrink-0 inline-flex items-center" }, "Rehberi aç"))),
  ));

  // ---------- Kategoriler: yuvarlak şerit + "Tarzını bul" ----------
  let groups = [];
  const photoOf = {};
  const paintCats = () => {
    if (!groups.length) return;
    const circle = (href, badge, name) => h("a", { href, class: "group flex flex-col items-center gap-1.5 w-[72px] sm:w-auto sm:min-w-[92px] py-1.5 sm:py-2 sm:px-1 rounded-xl sm:hover:bg-surface transition-colors shrink-0 active:opacity-70" },
      h("span", { class: "group-hover:scale-105 transition-transform duration-200" }, badge),
      h("span", { class: "text-xs sm:text-sm font-medium text-ink group-hover:text-wine text-center leading-tight whitespace-nowrap" }, name));
    slots.circles.replaceChildren(h("div", { class: "flex items-start sm:justify-between gap-1.5 sm:gap-4 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0" },
      circle("#/urunler", allBadge(60), "Tümü"),
      ...groups.map((g) => circle(`#/urunler?kategori=${g.slug}`, categoryBadge(g.slug, { size: 60 }), g.name))));
    const cards = groups.slice(0, 8);
    slots.style.replaceChildren(
      h("div", { class: "mb-4 sm:mb-6" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Tarzını bul"),
        h("p", { class: "mt-1 text-sm sm:text-base text-muted" }, `${groups.length} ana kategori, ${groups.reduce((n, g) => n + g.children.length, 0)} el emeği bölüm içinde aradığını keşfet`)),
      h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4" }, cards.map((g) => h("a", {
        href: `#/urunler?kategori=${g.slug}`,
        class: "group text-left p-3.5 sm:p-5 rounded-xl bg-white border border-line hover:-translate-y-1 hover:border-wine/40 hover:shadow-[0_10px_24px_-8px_rgba(110,30,57,0.12)] transition-all duration-300 flex flex-col sm:flex-row items-start gap-2.5 sm:gap-4",
      },
        h("span", { class: "group-hover:scale-105 transition-transform duration-200 shrink-0" }, categoryBadge(g.slug, { size: 48 })),
        h("div", { class: "min-w-0" }, h("h3", { class: "text-base font-semibold text-ink group-hover:text-wine transition-colors" }, g.name),
          h("p", { class: "hidden sm:block mt-1 text-sm text-muted leading-snug line-clamp-2" }, GROUP_TEXT[g.slug] || ""))))));
  };
  getCategories().then((list) => { groups = categoryTree(list).filter((g) => g.slug !== "diger"); paintCats(); }).catch(() => {});

  // ---------- Galeri: satıcıların yüklediği fotoğraflar ----------
  const seen = new Map();
  const learn = (rows) => {
    for (const p of rows || []) { const url = photoUrl(p.photos?.[0]); if (url && !seen.has(p.id)) seen.set(p.id, { url, id: p.id, title: p.title }); }
    const list = [...seen.values()].slice(0, 5);
    if (list.length < 3) return;
    slots.gallery.replaceChildren(
      h("div", { class: "mb-3 sm:mb-5" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Bugün neler yapılmış?"), h("p", { class: "mt-1 text-base text-muted" }, "Üretici kadınların tezgâhlarından taze kareler")),
      h("div", { class: "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-4" }, list.map((x, i) => h("a", { href: `#/urun/${x.id}`, class: `${i === 4 ? "hidden sm:block " : ""}group relative aspect-square rounded-xl overflow-hidden border border-line bg-surface block` },
        h("img", { src: x.url, alt: x.title, loading: "lazy", class: "w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" }),
        h("div", { class: "absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/75 via-black/35 to-transparent text-left" }, h("p", { class: "text-xs font-medium text-white truncate" }, x.title))))));
  };

  const addRow = (slot, items, { title, sub, href }) => {
    const row = productRow(items, title);
    stops.push(row.stop);
    slot.replaceChildren(head({ title, sub, href, extra: row.arrows }), row.rail);
  };
  const addGrid = (slot, items, { title, sub, href }) => {
    slot.replaceChildren(head({ title, sub, href }), h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6" }, items.slice(0, 4).map(productCard)));
  };

  // ---------- Yeni gelenler + en çok sevilenler ----------
  const place = getBrowsePlace();
  const nearCity = place?.city || state.profile?.city || null;
  const nearDistrict = place?.city ? place.district || null : state.profile?.district || null;
  const nearP = nearCity ? listProducts({ city: nearCity, district: nearDistrict, sort: "yeni", limit: 12 }).then((r) => r.rows).catch(() => []) : Promise.resolve([]);
  const [latest, topRows] = await Promise.all([
    latestProducts({ limit: 16 }).catch(() => []),
    listProducts({ sort: "favori", limit: 12 }).then((r) => r.rows.filter((p) => Number(p.favorite_count) > 0 || Number(p.sold_count) > 0)).catch(() => []),
  ]);
  learn(latest);
  nearP.then((rows) => {
    if (rows.length < 2) return;
    const qs = new URLSearchParams({ il: nearCity }); if (nearDistrict) qs.set("ilce", nearDistrict);
    addRow(slots.near, rows, { title: "Yakınımdaki ürünler", sub: `${[nearDistrict, nearCity].filter(Boolean).join(", ")} çevresindeki el emekleri`, href: `#/urunler?${qs}` });
  });
  if (!latest.length) {
    slots.loved.replaceChildren(h("div", { class: "rounded-2xl border border-line bg-white p-6" }, emptyState("bag", "Henüz ürün yok", "İlk ürünü siz koyun.", h("a", { class: "btn btn-primary", href: "#/sat" }, "İlk ürünü koy"))));
  } else if (topRows.length >= 3) {
    addRow(slots.loved, topRows, { title: "En çok sevilenler", sub: "Komşuların tekrar tekrar seçtiği favori el emekleri", href: "#/urunler?sirala=favori" });
    addRow(slots.fresh, latest, { title: "Yeni gelenler", sub: "Bu hafta tezgâha yeni eklenen taze el emeği ürünler", href: "#/urunler?sirala=yeni" });
  } else {
    addRow(slots.loved, latest, { title: "Yeni gelenler", sub: "Bu hafta tezgâha yeni eklenen taze el emeği ürünler", href: "#/urunler?sirala=yeni" });
  }

  // ---------- Sana özel: gezdiklerin + beğendiklerine göre öneriler ----------
  const recentList = await recentProducts(recentIds()).catch(() => []);
  learn(recentList);
  if (recentList.length) addGrid(slots.recent, recentList, { title: "Önceden gezdiklerin" });
  const favs = state.user ? await listFavoriteProducts().catch(() => []) : [];
  const forYou = await recommendedProducts({ categories: [...recentList, ...favs].map((p) => p.category), exclude: recentList.map((p) => p.id), limit: 16 }).catch(() => []);
  learn(forYou);
  if (forYou.length) addGrid(slots.personal, forYou, { title: "Sana özel ürünler", sub: "Beğenilerinize ve gezdiklerinize göre öne çıkan el emekleri", href: "#/urunler?sirala=onerilen" });

  const followed = await followedProducts().catch(() => []);
  if (followed.length) addGrid(slots.followed, followed, { title: "Takip ettiklerim" });

  // Cinsiyet seçmemiş (eski) hesaplara bir kerelik hatırlatma
  if (state.user && state.profile && !state.profile.gender) {
    slots.extras.replaceChildren(h("div", { class: WRAP + " w-full" }, h("a", { href: "#/ayarlar?hitap=1", class: "flex items-center gap-4 rounded-2xl border border-line bg-surface p-5 hover:border-wine transition-colors" },
      h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("user", 24)),
      h("div", { class: "flex-1" }, h("h3", { class: "font-display text-lg font-semibold text-ink" }, "Size nasıl hitap edelim?"),
        h("p", { class: "text-sm text-muted" }, "Cinsiyetinizi seçerseniz size “Hanım” ya da “Bey” diye hitap ederiz. Başkalarına gösterilmez.")),
      icon("chevron-right", 20))));
  }

  return () => stops.forEach((s) => s && s());
}
