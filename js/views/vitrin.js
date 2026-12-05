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
import { categoryBadge, categoryGlyphSvg, categoryTint } from "../category-art.js";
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

// Elle çizilmiş küçük süsler: dalgalı alt çizgi (üç ayrı el yazısı) ve dört kollu yıldız
const SQUIGGLES = [
  "M2 6C10 1.5 14 9 24 4.4S40 2 50 6.2 68 8 78 3.6 96 3 106 6.4",
  "M2 4.4C12 8.4 18 1.6 30 5.2S48 8.6 60 4 78 1.4 90 5.6",
  "M2 5.6C9 2.4 16 3.4 22 6.4S36 8 44 4.6 60 2.2 70 5.8 84 7 100 3.6",
];
const MARK_COLORS = ["text-[#D9A21B]", "text-[#C4503A]", "text-[#6E8F5E]", "text-[#6E1E39]"];
let markN = 0;
export const squiggle = (n = markN++) => h("span", { class: `block mt-1 ${MARK_COLORS[n % MARK_COLORS.length]}`, "aria-hidden": "true",
  html: `<svg width="${72 + (n % 3) * 14}" height="9" viewBox="0 0 108 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="${SQUIGGLES[n % SQUIGGLES.length]}"/></svg>` });
const sparkle = (cls = "") => h("span", { class: `inline-block ${cls}`, "aria-hidden": "true",
  html: '<svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M10 1.5c.8 5 3.2 7.7 8.5 8.5-5.3.9-7.7 3.6-8.5 8.5-.8-4.9-3.2-7.6-8.5-8.5 5.3-.9 7.7-3.5 8.5-8.5z"/></svg>' });

// Bölüm başlığı: serif başlık + elle çizilmiş çizgi + alt yazı + sağda "Hepsine bak" (ve oklar)
function head({ title, sub, href, extra }) {
  const more = (extra || href) ? h("div", { class: "flex items-center gap-3 shrink-0" }, extra || null,
    href ? h("a", { href, class: "text-[15px] font-semibold text-wine underline decoration-wine/30 underline-offset-4 hover:decoration-wine whitespace-nowrap min-h-[44px] flex items-center" }, "Hepsine bak") : null) : null;
  return h("div", { class: "mb-4" },
    h("h2", { class: "font-display text-[1.65rem] sm:text-3xl font-semibold text-ink leading-tight" }, title), squiggle(),
    h("div", { class: "mt-1.5 flex items-end justify-between gap-3" },
      sub ? h("p", { class: "text-[15px] sm:text-base text-muted leading-snug min-w-0" }, sub) : h("span"), more));
}

const trust = (ico, title, text) => h("div", { class: "flex items-start gap-3" },
  h("span", { class: "text-wine shrink-0 mt-0.5" }, icon(ico, 22)),
  h("div", {}, h("h3", { class: "text-[15px] font-semibold text-ink leading-snug" }, title), h("p", { class: "mt-0.5 text-[13px] sm:text-sm text-muted leading-snug" }, text)));


// Giriş kaydırıcısı: yeni slayt eklemek için bu listeye bir satır ekleyin.
// photo: assets/images altına koyduğunuz fotoğraf; yoksa kategori simgeleriyle renkli bir sahne çizilir.
const SLIDES = [
  { photo: "assets/images/hero-atolye.jpg", alt: "Güneşli bir mutfak masasında ev yapımı reçel kavanozları ve el örgüsü şal",
    kicker: "Türkiye’nin kadın emeği mahalle pazarı", title: "Ev mutfağından ve atölyeden komşunun sofrasına",
    text: "Reçeller, el açması mantılar, doğal sabunlar ve örgüler. Paran teslim onayına kadar güvende, teslimat kapında ya da mahallende.",
    cta: ["Alışverişe başla", "#/urunler"] },
  { scene: ["yemek", ["kurutmalik", "hediyelik", "bahce", "bakim"]], kicker: "Mutfaktan taze", title: "Anne eli değmiş gibi ev lezzetleri",
    text: "Katkısız reçeller, turşular, mantılar ve baklavalar. Mahalleden ya da özenli kargoyla kapında.", cta: ["Lezzetlere bak", "#/urunler?kategori=yemek"] },
  { scene: ["orgu", ["taki", "giyim", "bebek", "ev-susu"]], kicker: "Her ilmekte emek var", title: "Her ilmek, her boncuk tek tek elde",
    text: "Bebek patiğinden hırkaya, doğal taş kolyeden amigurumiye kadar eşi olmayan parçalar.", cta: ["El işlerine bak", "#/urunler?kategori=orgu"] },
  { scene: ["bakim", ["hediyelik", "bahce", "yemek", "taki"]], kicker: "Doğal ve özel", title: "Sabun kokusu, hediye paketi, el emeği",
    text: "Zeytinyağlı sabunlar, kolonyalar ve sevdiğine özel hazırlanmış hediye setleri.", cta: ["Tezgâha göz at", "#/urunler?kategori=bakim"] },
];
const ORBIT = ["top-[10%] left-[10%] -rotate-6", "top-[14%] right-[10%] rotate-3", "bottom-[12%] left-[16%] rotate-6", "bottom-[10%] right-[14%] -rotate-3"];
const glyphDisc = (slug, cls, size) => h("span", { class: `absolute flex items-center justify-center rounded-full bg-white border-2 border-white shadow-sm [&_svg]:w-[78%] [&_svg]:h-[78%] ${cls}`, style: { width: size, height: size },
  html: categoryGlyphSvg(slug) });

function slideVisual(sl) {
  if (sl.photo) return h("img", { src: sl.photo, alt: sl.alt || "", class: "w-full h-full object-cover absolute inset-0", loading: "lazy", decoding: "async" });
  const [main, others] = sl.scene; const { bg } = categoryTint(main);
  return h("div", { class: "absolute inset-0 overflow-hidden", style: { backgroundColor: bg }, "aria-hidden": "true" },
    h("span", { class: "absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/60" }),
    h("span", { class: "absolute -bottom-12 -left-8 w-56 h-56 rounded-full bg-white/50" }),
    glyphDisc(main, "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-3", "clamp(130px, 18vw, 220px)"),
    ...others.map((slug, i) => glyphDisc(slug, ORBIT[i], "clamp(52px, 7vw, 84px)")));
}

function heroCarousel(stops) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cur = 0, timer = null, paused = false;
  const panes = SLIDES.map((sl, i) => h("div", { class: `col-start-1 row-start-1 grid grid-cols-1 lg:grid-cols-12 items-stretch transition-opacity duration-500 ${i ? "opacity-0 pointer-events-none" : ""}`, "aria-hidden": String(!!i), role: "group", "aria-label": `Slayt ${i + 1} / ${SLIDES.length}` },
    h("div", { class: "lg:col-span-6 p-6 sm:p-10 lg:p-12 pb-14 sm:pb-16 flex flex-col justify-center order-2 lg:order-1" },
      h("p", { class: "text-sm font-medium text-wine mb-2.5" }, sl.kicker),
      i === 0 ? h("h1", { class: "font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-ink leading-[1.15] tracking-tight" }, sl.title)
        : h("h2", { class: "font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-ink leading-[1.15] tracking-tight" }, sl.title),
      h("p", { class: "mt-4 text-base sm:text-lg text-muted leading-relaxed max-w-xl" }, sl.text),
      h("div", { class: "mt-7 flex flex-wrap items-center gap-3.5" },
        h("a", { href: sl.cta[1], ...(i === 0 ? { "data-highlight": "bir-sey-sat" } : {}), class: "group inline-flex items-center gap-2 px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover transition-all duration-200" },
          h("span", {}, sl.cta[0]), h("span", { class: "group-hover:translate-x-0.5 transition-transform duration-200" }, icon("arrow-right", 20))),
        h("a", { href: "#/rehber", class: "inline-flex items-center gap-2 px-5 min-h-[48px] rounded-full border border-line bg-white text-base font-medium text-ink hover:border-wine hover:text-wine transition-colors" }, "Nasıl çalışır?"))),
    h("div", { class: "lg:col-span-6 min-h-[220px] sm:min-h-[300px] lg:min-h-[420px] relative order-1 lg:order-2" }, slideVisual(sl))));
  const dots = SLIDES.map((_, i) => h("button", { type: "button", "aria-label": `${i + 1}. slayta git`, class: "w-2.5 h-2.5 rounded-full bg-line transition-all", onclick: () => { go(i); restart(); } }));
  function go(n) {
    cur = (n + SLIDES.length) % SLIDES.length;
    panes.forEach((p, i) => {
      p.classList.toggle("opacity-0", i !== cur); p.classList.toggle("pointer-events-none", i !== cur);
      p.setAttribute("aria-hidden", String(i !== cur)); p.toggleAttribute("inert", i !== cur);
    });
    dots.forEach((d, i) => { d.className = `h-2.5 rounded-full transition-all ${i === cur ? "w-6 bg-wine" : "w-2.5 bg-line hover:bg-muted"}`; d.setAttribute("aria-current", String(i === cur)); });
  }
  const restart = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => { if (!paused && !document.hidden) go(cur + 1); }, 6500); };
  const arrow = (dir, side, ico) => h("button", { type: "button", "aria-label": dir < 0 ? "Önceki slayt" : "Sonraki slayt", onclick: () => { go(cur + dir); restart(); },
    class: `hidden sm:flex absolute top-1/2 -translate-y-1/2 ${side} z-10 w-10 h-10 items-center justify-center rounded-full bg-white/90 border border-line text-ink shadow-sm hover:bg-white` }, icon(ico, 18));
  const box = h("div", { class: "relative bg-surface rounded-2xl border border-line overflow-hidden grid", "aria-roledescription": "carousel", "aria-label": "Öne çıkanlar",
      onmouseenter: () => (paused = true), onmouseleave: () => (paused = false), onfocusin: () => (paused = true), onfocusout: () => (paused = false) },
    ...panes,
    h("div", { class: "absolute bottom-4 left-6 sm:left-10 lg:left-12 flex items-center gap-2 z-10" }, ...dots),
    arrow(-1, "left-3", "chevron-left"), arrow(1, "right-3", "chevron-right"));
  go(0); restart(); stops.push(() => clearInterval(timer));
  return box;
}

export default async function render(root) {
  const stops = [];
  const slots = Object.fromEntries(["circles", "loved", "fresh", "personal", "recent", "followed", "style", "gallery", "extras"].map((k) => [k, h("div")]));

  root.append(h("div", { class: "tw-scope space-y-12 sm:space-y-16" },
    // 1. Giriş
    h("section", { class: `${WRAP} pt-6 sm:pt-8 w-full` }, heroCarousel(stops)),

    // 2. Yuvarlak kategori şeridi
    h("section", { class: WRAP + " w-full -mb-3 sm:mb-0", "aria-label": "Ana kategoriler" }, slots.circles),

    // 3-4. Satırlar
    h("section", { class: WRAP + " w-full" }, slots.loved),
    h("section", { class: WRAP + " w-full" }, slots.fresh),

    // 5. İki afiş
    h("section", { class: WRAP + " w-full" },
      h("div", { class: "grid grid-cols-1 md:grid-cols-2 gap-6" },
        h("div", { class: "group rounded-[22px_14px_20px_16px] p-6 sm:p-8 border border-line bg-[#FDF5E8] sm:-rotate-[0.4deg] flex flex-col justify-between gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-[#925812]" }, "Mutfaktan taze"), h("h3", { class: "mt-2 font-display text-2xl font-semibold text-ink" }, "Komşunun sofrasına el emeği"),
            h("p", { class: "mt-2 text-base text-[#524336] leading-relaxed" }, "Reçeller, el açması mantılar, turşular, baklavalar. Mahalleden elden ya da özenle paketlenip kargoyla.")),
          h("div", {}, h("a", { href: "#/urunler?kategori=yemek", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-white text-ink border border-[#E5D5BC] font-semibold text-base hover:bg-surface transition-colors" }, h("span", {}, "Sofraya bak"), icon("arrow-right", 16)))),
        h("div", { class: "group rounded-[14px_22px_16px_20px] p-6 sm:p-8 border border-line bg-[#F9EEF2] sm:rotate-[0.3deg] flex flex-col justify-between gap-5" },
          h("div", {}, h("p", { class: "text-sm font-semibold text-wine" }, "Ayşe Abla yanında"), h("h3", { class: "mt-2 font-display text-2xl font-semibold text-ink" }, "Evde yaptığın şey, başkasının sofrasında"),
            h("p", { class: "mt-2 text-base text-[#4D363E] leading-relaxed" }, `İlan açmak ücretsiz. Sadece kartlı satışta %${PCT} güvenli ödeme payı kesilir; elden nakit satışta hiçbir şey kesilmez.`)),
          h("div", {}, h("a", { href: "#/sat", "data-highlight": "bir-sey-sat", class: "inline-flex items-center gap-2 px-6 min-h-[48px] rounded-full bg-wine text-white font-semibold text-base hover:bg-wine-hover transition-colors" }, h("span", {}, "İlk ilanını aç"), icon("arrow-right", 16)))))),

    // 6. Sana özel / gezdiklerin / takip ettiklerin
    h("section", { class: WRAP + " w-full" }, slots.personal),
    h("section", { class: WRAP + " w-full" }, slots.recent),
    h("section", { class: WRAP + " w-full" }, slots.followed),
    slots.extras,

    // 7. Güven şeridi
    h("section", { class: "border-y border-line py-7 sm:py-9" },
      h("div", { class: WRAP }, h("div", { class: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-5" },
        trust("shield-check", "Para emanette", "Sen “teslim aldım” diyene kadar ödeme güvende bekler."),
        trust("truck", "Elden ya da kargoyla", "Komşundan elden al, istersen Türkiye’nin her yerine kargola."),
        trust("repeat", "Kolay iptal, kolay iade", "Kargodan önce tek dokunuşla iptal; sorun olursa ödeme dondurulur."),
        trust("message", "Ayşe Abla yanında", "İlan açarken, fotoğraf çekerken sesle yardım eder.")))),

    // 8. Tarzını bul
    h("section", { class: WRAP + " w-full" }, slots.style),

    // 9. 3 adımda satışa çık
    h("section", { class: WRAP + " w-full", id: "nasil" },
      h("div", { class: "text-center max-w-2xl mx-auto mb-9" },
        h("h2", { class: "font-display text-[1.65rem] sm:text-3xl font-semibold text-ink leading-tight" }, "Satmak üç adım"), h("div", { class: "flex justify-center" }, squiggle(1)),
        h("p", { class: "mt-2 text-[15px] sm:text-base text-muted" }, "Uzun form yok. Fotoğrafını çek, ürününü anlat, yayına al.")),
      h("div", { class: "grid grid-cols-1 md:grid-cols-3 gap-6" }, [
        ["camera", "1", "Fotoğraf", "Ürününü çek ya da galeriden seç. Arka plan dağınıksa yapay zekayla değiştirebilirsin."],
        ["mic", "2", "Ses", "Ne yaptığını sesinle anlat. Başlık, açıklama ve kategori kendiliğinden dolsun."],
        ["sparkles", "3", "Yayınla", "Fiyatı ve teslimat şeklini onayla; ilanın mahallende ve Türkiye’de görünsün."],
      ].map(([ico, n, t, d], i) => h("div", { class: `p-5 sm:p-6 rounded-[14px_20px_16px_18px] bg-white border border-line ${["md:-rotate-[0.5deg]", "md:rotate-[0.4deg] md:mt-2", "md:-rotate-[0.3deg]"][i]}` },
        h("div", { class: "flex items-center gap-3 mb-2.5" },
          h("span", { class: "w-9 h-9 rounded-full bg-wine-soft text-wine flex items-center justify-center font-display text-lg font-semibold italic tabular-nums" }, n),
          h("h3", { class: "text-lg font-semibold text-ink flex-1" }, t),
          h("span", { class: "text-wine" }, icon(ico, 20))),
        h("p", { class: "text-[15px] text-muted leading-snug" }, d))))),

    // 10. Galeri
    h("section", { class: WRAP + " w-full" }, slots.gallery),

    // 11. Satıcı bandı + rehber kartı
    h("section", { class: `${WRAP} w-full space-y-6` },
      h("div", { class: "rounded-[22px_16px_20px_18px] bg-wine text-white p-7 sm:p-11 flex flex-col md:flex-row items-start md:items-center justify-between gap-6" },
        h("div", { class: "max-w-xl" },
          h("h2", { class: "font-display text-2xl sm:text-3xl font-semibold text-white" }, "Mutfaktaki lezzet, tezgâhtaki el işi: komşuların bekliyor."),
          h("p", { class: "mt-2 text-base text-white/90 leading-relaxed" }, "Mağazan iki dakikada açılır. İlk ilanı Ayşe Abla’yla birlikte hazırlarsın.")),
        h("a", { href: "#/sat", class: "px-8 min-h-[52px] rounded-full bg-white text-wine text-base font-semibold hover:bg-wine-soft transition-colors whitespace-nowrap shrink-0 inline-flex items-center" }, "Satmaya başla")),
      h("div", { class: "rounded-2xl border border-line bg-surface p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4" },
        h("div", { class: "flex items-start gap-4" },
          h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("book", 24)),
          h("div", {}, h("h3", { class: "font-display text-xl font-semibold text-ink" }, "Femoria’yı nasıl kullanırım?"),
            h("p", { class: "mt-1 text-base text-muted" }, "Sesli anlatımlı adım adım rehber, komisyon tablosu ve merak edilenler."))),
        h("a", { href: "#/rehber", "data-highlight": "rehber", class: "px-6 min-h-[48px] rounded-full border border-wine text-wine text-base font-semibold hover:bg-wine-soft transition-colors whitespace-nowrap shrink-0 inline-flex items-center" }, "Rehberi aç"))),
  ));

  // ---------- Kategoriler: yuvarlak şerit + "Tarzını bul" ----------
  let groups = [];
  const photoOf = {};
  const paintCats = () => {
    if (!groups.length) return;
    const TILT = ["-rotate-3", "rotate-2", "-rotate-1", "rotate-3", "-rotate-2", "rotate-1"];
    slots.circles.replaceChildren(
      h("div", { class: "flex items-center gap-2 mb-1 px-1" }, h("h2", { class: "font-display text-[1.35rem] sm:text-2xl font-semibold text-ink" }, "Hangi tezgâha uğrayalım?"), sparkle("text-[#D9A21B] -translate-y-1")),
      h("div", { class: "flex items-start gap-1 sm:gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0" },
        groups.map((g, i) => h("a", { href: `#/urunler?kategori=${g.slug}`, class: "group flex flex-col items-center gap-1.5 w-[76px] sm:w-[92px] pt-3 pb-1 rounded-xl shrink-0" },
          h("span", { class: `${TILT[i % TILT.length]} group-active:scale-95 sm:group-hover:-translate-y-0.5 transition-transform duration-200` }, categoryBadge(g.slug, { size: 64 })),
          h("span", { class: "text-[12.5px] sm:text-sm font-semibold text-ink group-hover:text-wine text-center leading-[1.2] text-balance" }, g.name)))));
    const cards = groups.slice(0, 8);
    slots.style.replaceChildren(
      h("div", { class: "mb-6" }, h("h2", { class: "font-display text-[1.65rem] sm:text-3xl font-semibold text-ink leading-tight" }, "Tezgâhları gez"), squiggle(2),
        h("p", { class: "mt-2 text-[15px] sm:text-base text-muted" }, "Reçelden örgüye, sabundan saksıya. Aradığın bir dokunuş ötede.")),
      h("div", { class: "grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" }, cards.map((g, gi) => h("a", {
        href: `#/urunler?kategori=${g.slug}`,
        class: `group text-left p-4 sm:p-5 bg-white border border-line hover:border-wine/40 transition-colors flex flex-col sm:flex-row items-start gap-2.5 sm:gap-4 ${["rounded-[14px_18px_14px_16px]", "rounded-[18px_14px_16px_14px]", "rounded-[14px_16px_18px_14px]"][gi % 3]}`,
      },
        h("span", { class: `shrink-0 ${gi % 2 ? "rotate-2" : "-rotate-2"}` }, categoryBadge(g.slug, { size: 60 })),
        h("div", { class: "min-w-0" }, h("h3", { class: "text-[15px] sm:text-base font-semibold text-ink group-hover:text-wine transition-colors" }, g.name),
          h("p", { class: "mt-0.5 text-[13px] sm:text-sm text-muted leading-snug line-clamp-3 sm:line-clamp-2" }, GROUP_TEXT[g.slug] || ""))))));
  };
  getCategories().then((list) => { groups = categoryTree(list).filter((g) => g.slug !== "diger"); paintCats(); }).catch(() => {});

  // ---------- Galeri: satıcıların yüklediği fotoğraflar ----------
  const seen = new Map();
  const learn = (rows) => {
    for (const p of rows || []) { const url = photoUrl(p.photos?.[0]); if (url && !seen.has(p.id)) seen.set(p.id, { url, id: p.id, title: p.title }); }
    const list = [...seen.values()].slice(0, 5);
    if (list.length < 3) return;
    slots.gallery.replaceChildren(
      h("div", { class: "mb-6" }, h("h2", { class: "font-display text-[1.65rem] sm:text-3xl font-semibold text-ink leading-tight" }, "Bugün tezgâhta neler var?"), squiggle(0), h("p", { class: "mt-2 text-[15px] sm:text-base text-muted" }, "Üretici kadınların tezgâhından birkaç kare.")),
      h("div", { class: "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-4 gap-y-6" }, list.map((x, i) => h("a", { href: `#/urun/${x.id}`, class: `group block bg-white p-1.5 pb-0 border border-line rounded-md shadow-sm ${["-rotate-1", "rotate-[1.2deg]", "rotate-0", "-rotate-[1.6deg]", "rotate-1"][i % 5]}` },
        h("img", { src: x.url, alt: x.title, loading: "lazy", class: "w-full aspect-square object-cover rounded-sm" }),
        h("p", { class: "text-[13px] font-medium text-ink truncate py-2 px-0.5" }, x.title)))));
  };

  const addRow = (slot, items, { title, sub, href }) => {
    const row = productRow(items, title);
    stops.push(row.stop);
    slot.replaceChildren(head({ title, sub, href, extra: row.arrows }), row.rail);
  };
  const addGrid = (slot, items, { title, sub, href }) => {
    slot.replaceChildren(head({ title, sub, href }), h("div", { class: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" }, items.slice(0, 4).map(productCard)));
  };

  // ---------- Yeni gelenler + en çok sevilenler ----------
  const [latest, topRows] = await Promise.all([
    latestProducts({ limit: 16 }).catch(() => []),
    listProducts({ sort: "favori", limit: 12 }).then((r) => r.rows.filter((p) => Number(p.favorite_count) > 0 || Number(p.sold_count) > 0)).catch(() => []),
  ]);
  learn(latest);
  if (!latest.length) {
    slots.loved.replaceChildren(h("div", { class: "rounded-2xl border border-line bg-white p-6" }, emptyState("bag", "Tezgâh henüz boş", "İlk ürünü sen koy, komşular görsün.", h("a", { class: "btn btn-primary", href: "#/sat" }, "İlk ürünümü koyayım"))));
  } else if (topRows.length >= 3) {
    addRow(slots.loved, topRows, { title: "Mahallenin gözdeleri", sub: "Komşuların tekrar tekrar sipariş verdiği el emekleri", href: "#/urunler?sirala=favori" });
    addRow(slots.fresh, latest, { title: "Tezgâha yeni konanlar", sub: "Bu hafta mutfaktan, atölyeden yeni çıkanlar", href: "#/urunler?sirala=yeni" });
  } else {
    addRow(slots.loved, latest, { title: "Tezgâha yeni konanlar", sub: "Bu hafta mutfaktan, atölyeden yeni çıkanlar", href: "#/urunler?sirala=yeni" });
  }

  // ---------- Sana özel: gezdiklerin + beğendiklerine göre öneriler ----------
  const recentList = await recentProducts(recentIds()).catch(() => []);
  learn(recentList);
  if (recentList.length) addGrid(slots.recent, recentList, { title: "Daha önce baktıkların" });
  const favs = state.user ? await listFavoriteProducts().catch(() => []) : [];
  const forYou = await recommendedProducts({ categories: [...recentList, ...favs].map((p) => p.category), exclude: recentList.map((p) => p.id), limit: 16 }).catch(() => []);
  learn(forYou);
  if (forYou.length) addGrid(slots.personal, forYou, { title: "Senin için ayırdıklarımız", sub: "Beğendiklerine ve baktıklarına yakın el emekleri", href: "#/urunler?sirala=onerilen" });

  const followed = await followedProducts().catch(() => []);
  if (followed.length) addGrid(slots.followed, followed, { title: "Takip ettiğin tezgâhlardan" });

  // Cinsiyet seçmemiş (eski) hesaplara bir kerelik hatırlatma
  if (state.user && state.profile && !state.profile.gender) {
    slots.extras.replaceChildren(h("div", { class: WRAP + " w-full" }, h("a", { href: "#/ayarlar?hitap=1", class: "flex items-center gap-4 rounded-2xl border border-line bg-surface p-5 hover:border-wine transition-colors" },
      h("span", { class: "w-12 h-12 rounded-2xl bg-wine-soft text-wine flex items-center justify-center shrink-0" }, icon("user", 24)),
      h("div", { class: "flex-1" }, h("h3", { class: "font-display text-lg font-semibold text-ink" }, "Sana nasıl hitap edelim?"),
        h("p", { class: "text-sm text-muted" }, "Cinsiyetinizi seçerseniz size “Hanım” ya da “Bey” diye hitap ederiz. Başkalarına gösterilmez.")),
      icon("chevron-right", 20))));
  }

  return () => stops.forEach((s) => s && s());
}
