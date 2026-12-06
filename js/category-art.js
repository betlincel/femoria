// Kategori çizimleri: her ana kategori için elle çizilmiş gibi duran küçük bir ürün resmi.
// Dil: koyu erik rengi hafif titrek kontur, konturun biraz dışına kaymış düz dolgu (baskı kayması gibi),
// iki ton dolgu, beyaz vurgu çizgisi ve altta küçük bir gölge. Hepsi 48×48; renk için nitelik kullanılır (style yok).
import { h } from "./ui.js";
import { groupSlugOf } from "./categories-data.js";

const INK = "#4A2B33";
// Konturlu şekil: dolgu ~1 birim kaydırılır (elle baskı hissi), kontur üstüne biner.
const sh = (d, fill, w = 1.8) => `<path d="${d}" fill="${fill}" transform="translate(.8 .9)"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
const ci = (cx, cy, r, fill, w = 1.6) => `<circle cx="${cx + 0.7}" cy="${cy + 0.8}" r="${r}" fill="${fill}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
const ln = (d, w = 1.5, c = INK, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}"/>`;
const hi = (d, w = 1.7) => ln(d, w, "#fff", 0.7);
const dot = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const shadow = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="1.9" fill="${INK}" fill-opacity=".13"/>`;
const svg = (body) => `<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const GLYPHS = {
  // Reçel kavanozu: çilek rengi reçel, hardal kapak, kalpli etiket
  yemek: svg(
    shadow(24, 44, 13) +
    sh("M13 17.6C11.4 20 11 22.2 11.2 26.4L11.6 38.6C11.7 41.1 13.4 42.4 16 42.4L32.2 42.2C34.6 42.2 36.2 40.8 36.3 38.4L36.8 26.2C37 22.2 36.6 20 35 17.6Z", "#C9473F") +
    ln("M11.6 25C16 23 20.4 25.8 24.2 24.6C28 23.4 32 25.4 36.6 24.2", 1.5, "#fff", .5) +
    sh("M12.7 11.4C12.5 9.9 13.3 9 14.8 9L33.5 8.8C35 8.8 35.8 9.6 35.6 11.2L35.3 15.8C35.2 17.2 34.6 17.9 33.4 17.9L15 18.1C13.7 18.1 13 17.4 12.9 16Z", "#E6B445") +
    ln("M15.5 12.4L32.6 12.3", 1.2, INK, .45) +
    sh("M16.4 28.4L32 27.8L32.4 36.2L16.6 36.8Z", "#FFF3DD", 1.4) +
    `<path d="M24.2 34.4C21.2 32.4 19.8 31 19.9 29.4A2 2 0 0 1 24.2 28.6A2 2 0 0 1 28.5 29.4C28.6 31 27.2 32.4 24.2 34.4Z" fill="#C9473F"/>` +
    hi("M14 21.5C13.6 25 13.7 29 14.2 33", 1.8)),

  // Yün yumağı ve iki şiş
  orgu: svg(
    shadow(23, 44, 13) +
    ln("M20 31L41.6 8.4", 4.6, INK) + ln("M20 31L41.6 8.4", 2.2, "#F0C27B") + ci(42.6, 7.4, 2.3, "#F0C27B", 1.5) +
    ln("M27 33.4L44.2 18", 4.6, INK) + ln("M27 33.4L44.2 18", 2.2, "#F0C27B") + ci(45, 17.2, 2.2, "#F0C27B", 1.5) +
    sh("M21.6 15.4C29.4 14.8 35.6 20.6 35.4 28.2C35.2 35.8 29.2 41.8 21.8 41.6C14.2 41.4 8.4 35.2 8.8 27.6C9.2 20.4 14.6 15.9 21.6 15.4Z", "#D9718A") +
    ln("M10 24.4C16.4 27.4 26 26.6 34.8 21.4", 1.5, "#fff", .55) +
    ln("M9.4 30.6C17 33.8 27.4 32.8 35.3 27.2", 1.5, "#fff", .55) +
    ln("M14.4 37.8C20 36 25.2 31.4 26 16", 1.5, "#A8405B", .8) +
    ln("M19 41C24.4 35 28.6 26 26.4 15.6", 1.4, "#A8405B", .7) +
    ln("M32 37.6C36.4 39.6 39.2 35.6 42.6 38C43.8 38.8 44.4 38.2 45 37.2", 1.6, INK) +
    hi("M12.2 21.4C13.6 19.4 15.6 18 18 17.2", 1.8)),

  // Boncuklu kolye, damla taş
  taki: svg(
    ln("M7 9C8.2 25.8 16 33 24 33C32 33 39.8 25.8 41 9", 1.6, INK) +
    ci(7, 8.4, 1.5, "#E0A624", 1.3) + ci(41, 8.4, 1.5, "#E0A624", 1.3) +
    ci(7.9, 16.4, 2.1, "#E0A624") + ci(40.1, 16.4, 2.1, "#C65A3A") +
    ci(9.6, 22.2, 2.5, "#C65A3A") + ci(38.4, 22.2, 2.5, "#7FA27A") +
    ci(12, 26.8, 2.7, "#7FA27A") + ci(36, 26.8, 2.7, "#E0A624") +
    ci(14.9, 30.2, 2.7, "#F4E1B5") + ci(33.1, 30.2, 2.7, "#C65A3A") +
    ci(19, 32.3, 2.4, "#E0A624") + ci(29, 32.3, 2.4, "#F4E1B5") +
    sh("M24 33.4C28 37 29.6 40.4 24 45C18.4 40.4 20 37 24 33.4Z", "#C65A3A") +
    hi("M22.2 38.2C22.6 39.6 23 40.4 23.6 41.2", 1.5) + ln("M24 30.8V33.6", 1.5, INK)),

  // Seramik vazo, kurutulmuş çiçek ve pampas
  "ev-susu": svg(
    ln("M24 18C21 14 16.4 10.4 13.8 7", 1.5) + ln("M24 18C23 12 21.4 8 20.6 4.6", 1.5) + ln("M25 18C27 13 28.6 9 29 5.4", 1.5) + ln("M25.6 18.6C29 15.6 32.6 12.4 35.4 9.6", 1.5) +
    sh("M12.4 8.2C10.4 5.8 11.8 2.6 14.6 2.8C17.4 3 18 6.6 16 8.2C15 9 13.2 9 12.4 8.2Z", "#D9A21B", 1.4) +
    sh("M20.6 5.4C18.2 4 18.4 0.8 20.8 1C23.2 1.2 23.4 4.6 20.6 5.4Z", "#E9D3A8", 1.2) +
    sh("M29.6 6.4C27 4.8 27.2 1.2 29.6 1.4C32 1.6 32.2 5 29.6 6.4Z", "#E9D3A8", 1.2) +
    sh("M35.6 10.4C34.4 8 36.2 5.6 38.2 6.4C40.4 7.4 39.2 10.4 37.4 10.8C36.8 10.9 36 10.8 35.6 10.4Z", "#C65A3A", 1.4) +
    sh("M19.2 22.4C19.2 19.8 20.6 18.8 21.2 17.4L27.2 17.2C27.8 18.8 29.4 19.8 29.4 22.4C34.4 26.4 35.2 33 33.2 38C32.2 41 29.2 42.8 24.2 42.8C19.2 42.8 16.2 41 15.2 38C13.2 33 14.2 26.4 19.2 22.4Z", "#3F7F86") +
    ln("M15.4 31.4C20 33.4 28.4 33.4 33.4 31", 2.8, "#F4E8CF") +
    ln("M17.4 36.6L19.6 38.8L21.8 36.6L24 38.8L26.2 36.6L28.4 38.8L30.6 36.6", 1.2, INK, .55) +
    hi("M17.2 26C16 29 15.8 32 16.4 35", 1.8)),

  // Kuru biber ve kayısı dizisi
  kurutmalik: svg(
    ln("M4.6 8C14 11.6 33 11.8 43.4 6.8", 1.7) +
    ln("M10 9.8V10.6", 1.4) + ln("M28 10.6V11.4", 1.4) +
    sh("M10 10C7.6 14.6 8.2 22 11.8 29.4C13.6 33 15.8 32.6 15.4 29.4C14.4 22.6 15 15.4 13 10.2Z", "#C2392F") +
    sh("M8.8 10.2C8.8 8.2 9.6 7.2 10.9 7.2C12.2 7.2 13.2 8.2 13.2 10.2Z", "#7A8A3E", 1.5) +
    hi("M9.8 14C9.6 18 10.4 22 12 25.6", 1.5) +
    ln("M19.6 10.4V12.6", 1.4) + ci(19.6, 18, 5.4, "#EDA23B") + ln("M19.6 13.2C18 16 18 19.6 19.8 22.8", 1.2, INK, .55) + hi("M16 15.4C15.4 17 15.4 18.4 15.8 19.6", 1.4) +
    sh("M28.2 11.4C25.4 18 26 29.4 30.2 38.6C32 42.4 34.4 42 34 38.4C32.6 29.6 33.8 19 31.8 11.6Z", "#B5352B") +
    sh("M26.9 11.6C26.9 9.4 27.9 8.4 29.4 8.4C30.9 8.4 32 9.4 32 11.6Z", "#7A8A3E", 1.5) +
    hi("M28.2 17C27.8 22 28.8 28 31 33", 1.5) +
    ln("M38 9.6V11.6", 1.4) + ci(38, 16.6, 4.8, "#F3B65A") + ln("M38 12C36.6 14.6 36.6 18 38.2 20.8", 1.2, INK, .55)),

  // Elbise: lavanta renkli, kuşaklı
  giyim: svg(
    shadow(24, 44.4, 14) +
    ln("M18.4 4.8L20.2 14.2", 1.7) + ln("M29.8 4.8L28 14.2", 1.7) +
    sh("M19.6 13.6C21.8 15.8 26.2 15.8 28.6 13.6L30.4 22.4C30.4 23.4 30.2 24 29.4 24.6L18.8 24.6C18 24 17.8 23.4 17.8 22.4Z", "#8E7BB8") +
    sh("M18 24.4L29.8 24.6C31.6 31.4 35.4 38.4 39.8 42.2C32.4 44.2 16.4 44.4 8.6 42.4C13 38.6 16.4 31.6 18 24.4Z", "#B7A6D6") +
    sh("M17.4 23.6L30.6 23.8L30.4 27L17.6 26.8Z", "#C65A7C", 1.5) +
    ln("M22 28.6C21 33.6 19.6 38 16.8 41.4", 1.2, INK, .5) + ln("M26.8 28.8C27.4 33.8 28.8 38 31.4 41.4", 1.2, INK, .5) +
    dot(13.8, 39, 1.1, "#F7ECD6") + dot(22.6, 41, 1.1, "#F7ECD6") + dot(34.2, 38.4, 1.1, "#F7ECD6") + dot(27.6, 36, 1, "#F7ECD6") +
    hi("M20.6 17.4C20.4 19.4 20.4 20.8 20.6 22", 1.5)),

  // Örgü bebek patiği
  bebek: svg(
    shadow(25, 43.4, 15) +
    sh("M11.4 10.6L27.8 10.2L28.6 22.4C28.8 25.2 31.2 26.4 34.8 27.6C39.8 29.4 41.8 32.8 40.2 36.2C39 38.8 35.2 39.8 30.2 39.8L15.2 40C11.6 40 9.8 37.8 10 34.6Z", "#F6E7D0") +
    sh("M10.4 8.8C16 6.8 23 7 28.2 8.6L28.4 15.6C23 14.6 16 14.6 10.6 15.8Z", "#8FB6D4") +
    ln("M13 11.4L13.6 13.6M17.4 10.4L17.8 12.8M21.8 10.4L22 12.6M26 10.8L26.2 13", 1.3, "#fff", .75) +
    ln("M13.6 19.4l1.6 2 1.6-2M19 19l1.6 2 1.6-2M13.2 25l1.6 2 1.6-2M18.8 24.6l1.6 2 1.6-2M24 24.8l1.6 2 1.6-2M31.4 31.4l1.4 1.8 1.4-1.8M26 31.6l1.4 1.8 1.4-1.8M20.6 30.8l1.4 1.8 1.4-1.8", 1.1, INK, .42) +
    sh("M11 29.2L28.4 26.4L28.6 29.8L11 32.8Z", "#8FB6D4", 1.5) + ci(26.2, 28.2, 2.1, "#E7A3B0", 1.4) +
    ln("M10.2 37.2C18 38.4 33 38.2 39.6 35.4", 2.2, "#8FB6D4") +
    hi("M13.4 17.6L13.2 21", 1.5)),

  // Doğal sabun, köpük ve lavanta dalı
  bakim: svg(
    ln("M37.2 38C39.2 30 39.8 19 37.4 7.4", 1.6) + ln("M37.2 34C33.8 32.4 32 30.4 31.4 27.8", 1.5) + ln("M37.6 34.6C40.6 33.4 42.4 31.4 43 28.8", 1.5) +
    [[36.6, 9.6], [38.6, 12.4], [36.4, 15.4], [38.8, 18.4], [36.2, 21.6], [38.8, 24.6], [36.4, 27.6]].map(([x, y], i) => sh(`M${x} ${y - 2.2}C${x + 2} ${y - 1.2} ${x + 2} ${y + 1.2} ${x} ${y + 2.2}C${x - 2} ${y + 1.2} ${x - 2} ${y - 1.2} ${x} ${y - 2.2}Z`, i % 2 ? "#8F76B8" : "#A892CE", 1.3)).join("") +
    shadow(21, 44.4, 15) +
    sh("M6.8 31.6C6.6 29 8.2 27.6 10.4 27.4L28.2 25.6C30.8 25.4 32.4 26.8 32.6 29.2L33.6 38.6C33.8 41 32.4 42.4 30 42.6L11.6 43.4C9.2 43.6 7.8 42 7.6 39.8Z", "#B8C47A") +
    sh("M6.8 31.6C6.6 29 8.2 27.6 10.4 27.4L28.2 25.6C30.8 25.4 32.4 26.8 32.6 29.2L32.8 31C24 29.4 15 30.4 7 32.4Z", "#D5DDA0", 0) +
    ci(20.4, 35, 4.4, "#E7ECC4", 1.3) + ln("M18.2 36.6C19.8 36.8 21.6 35.4 22.4 33.2C20.4 33.2 18.4 34.4 18.2 36.6Z", 1.2, "#6F7F3C") +
    ci(10.6, 17.4, 5.2, "#E4F2F5", 1.4) + hi("M7.8 15.4C8.4 14 9.6 13.2 10.8 13", 1.4) +
    ci(19.4, 11.2, 3.2, "#E4F2F5", 1.3) + ci(5.8, 24.6, 2.3, "#E4F2F5", 1.2)),

  // Hediye kutusu, mürdüm kurdele
  hediyelik: svg(
    shadow(24, 44.6, 15) +
    sh("M9.8 22.6L38.6 22.4L37.8 40.8C37.7 42.2 36.8 43 35.4 43L12.8 43.2C11.4 43.2 10.4 42.4 10.3 41Z", "#E2796B") +
    sh("M7 16.4L41.2 16.2L40.8 22.8L7.4 23Z", "#EF9A8C") +
    sh("M21.4 16.4L27.2 16.3L27 43L21.8 43.1Z", "#6E1E39", 1.6) +
    sh("M24.2 16C18.4 15.2 12.4 12.8 13.2 8.6C14 5 19.2 6.4 24.2 16Z", "#8A2B4A", 1.6) +
    sh("M24.2 16C30 15 35.8 12.4 35 8.2C34.2 4.8 29 6.2 24.2 16Z", "#8A2B4A", 1.6) +
    ci(24.2, 15.8, 2.3, "#6E1E39", 1.5) +
    dot(14, 29.4, 1.2, "#FBE3DD") + dot(15.6, 36.4, 1.2, "#FBE3DD") + dot(33.8, 31, 1.2, "#FBE3DD") + dot(32.2, 38.4, 1.2, "#FBE3DD") + dot(12.4, 19.8, .9, "#fff") + dot(36.8, 19.6, .9, "#fff") +
    hi("M11.6 25.4C11.4 29 11.6 32 12 35", 1.6)),

  // Saksıda fide
  bahce: svg(
    shadow(24, 44.2, 12) +
    ln("M24 24.6C24.2 19 23 14.6 24.4 8.4", 1.7) +
    sh("M24 20.2C16 21.4 10.4 17 10 10.2C17.4 9.8 23.2 13.2 24 20.2Z", "#6FA05A") +
    ln("M23 18.4C19.6 16.6 15.6 14 12.4 11.6", 1.1, INK, .55) +
    sh("M24.4 14.6C25 8 30.2 4.2 37.4 4.6C37.8 11.4 32.2 15.6 24.4 14.6Z", "#8DBB6A") +
    ln("M26 12.6C28.6 10 31.6 7.6 34.8 6.4", 1.1, INK, .55) +
    sh("M13.4 29.2L34.8 29L32.4 41.2C32.2 42.4 31.2 43.2 30 43.2L18.2 43.2C17 43.2 16 42.4 15.8 41.2Z", "#C9663E") +
    sh("M11.4 24.6L36.6 24.4L36.4 29.6L11.8 29.8Z", "#DE8456") +
    ln("M14.2 34.4C20.6 36.4 28 36.4 34.2 34", 1.9, "#F7E4C6") +
    hi("M15.2 38.6L16 40.6", 1.4) + hi("M14 26.6L21 26.4", 1.4)),

  // Makara ve düğme (diğer)
  diger: svg(
    shadow(23, 44.6, 14) +
    sh("M10 9.6C10 8.2 13 7.2 21 7.2C29 7.2 32 8.2 32 9.6C32 11 29 12 21 12C13 12 10 11 10 9.6Z", "#D9A765") +
    sh("M12.4 11.8L12.4 36C15 37.6 27 37.6 29.6 36L29.6 11.8", "#5E9A9A", 1.8) +
    ln("M13 15.4L29 13.4M13 19.4L29 17.4M13 23.4L29 21.4M13 27.4L29 25.4M13 31.4L29 29.4", 1.3, "#fff", .5) +
    sh("M10 38.4C10 37 13 36 21 36C29 36 32 37 32 38.4C32 39.8 29 40.8 21 40.8C13 40.8 10 39.8 10 38.4Z", "#D9A765") +
    ln("M25.4 13.4C30 11 32 7.4 31 4.4", 1.4) +
    ci(37.4, 35, 6, "#E7806A") + ci(37.4, 35, 3.2, "#E7806A", 1.2) + dot(36.2, 34, 1, INK) + dot(38.8, 34, 1, INK) + dot(36.2, 36.6, 1, INK) + dot(38.8, 36.6, 1, INK) +
    hi("M33.6 31.4C34.4 30.2 35.4 29.6 36.4 29.4", 1.3)),
};

// [zemin, yazı/koyu ton]: toprak tonları: kiremit, gül, hardal, petrol, kum, lavanta, gök, adaçayı, pembe, zeytin, bal.
const TINTS = {
  yemek: ["#FBE0D0", "#9A3A2C"], orgu: ["#F8D9E1", "#9A3E57"], taki: ["#F8E7AE", "#8A5E0C"], "ev-susu": ["#CFE5E6", "#2C666D"],
  kurutmalik: ["#EFD7BC", "#8E3125"], giyim: ["#E4DCF1", "#5E4A8A"], bebek: ["#D6E5F1", "#3F6A8C"], bakim: ["#DDE5CE", "#566A2E"],
  hediyelik: ["#F6D3CD", "#8A2B4A"], bahce: ["#E3E9BE", "#4E6B2E"], diger: ["#F1E2C6", "#7C5A2C"],
};

const groupOf = (slug) => { const g = groupSlugOf(slug); return GLYPHS[g] ? g : "diger"; };
export const categoryTint = (slug) => { const [bg, fg] = TINTS[groupOf(slug)]; return { bg, fg }; };
export const categoryGlyphSvg = (slug) => GLYPHS[groupOf(slug)];
export const categoryArtSvg = categoryGlyphSvg;
export const categoryColors = (slug) => { const [bg, fg] = TINTS[groupOf(slug)]; return [bg, fg]; };

/** Yuvarlak, düz zeminli kategori resmi. size: piksel (varsayılan 56). Resim dairenin %80'ini kaplar. */
export function categoryBadge(slug, { size = 56, cls = "" } = {}) {
  const { bg, fg } = categoryTint(slug);
  return h("span", {
    class: `cat-badge [&_svg]:w-[82%] [&_svg]:h-[82%] ${cls}`, "aria-hidden": "true",
    style: { width: `${size}px`, height: `${size}px`, backgroundColor: bg, color: fg },
    html: GLYPHS[groupOf(slug)],
  });
}

// Fotoğrafsız kartın arkasında dağınık, elle atılmış birkaç işaret (yıldız, nokta, tire)
const PH_MARKS = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 w-full h-full" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
  + '<path d="M14 18c.5 3 1.8 4.4 4.6 4.8-2.8.5-4.1 1.8-4.6 4.6-.5-2.8-1.8-4.1-4.6-4.6 2.8-.4 4.1-1.8 4.6-4.8Z" fill="currentColor" fill-opacity=".35" stroke="none"/>'
  + '<path d="M80 12c.4 2.4 1.4 3.4 3.6 3.8-2.2.4-3.2 1.4-3.6 3.6-.4-2.2-1.4-3.2-3.6-3.6 2.2-.4 3.2-1.4 3.6-3.8Z" fill="currentColor" fill-opacity=".3" stroke="none"/>'
  + '<path d="M82 78c3 1 5.4 1 8 0M12 80c2.6 1.4 5 1.6 8 .4" stroke-width="1.6" stroke-opacity=".3"/>'
  + '<circle cx="88" cy="46" r="1.6" fill="currentColor" fill-opacity=".3" stroke="none"/><circle cx="9" cy="52" r="1.3" fill="currentColor" fill-opacity=".3" stroke="none"/>'
  + '<path d="M16 92c20-3 46 2 70-1" stroke-width="1.2" stroke-opacity=".18" stroke-dasharray="1 5"/>'
  + "</svg>";
const PH_BLOB = '<svg viewBox="0 0 100 100" class="absolute left-1/2 top-1/2 w-[78%] -translate-x-1/2 -translate-y-1/2" aria-hidden="true" focusable="false"><path d="M50 8C72 6 93 24 92 48C91 72 74 93 49 92C25 91 7 74 8 49C9 27 28 10 50 8Z" fill="#fff" fill-opacity=".62"/></svg>';

/** Fotoğrafsız ürün görseli: kategori renginde zemin, ortada hafif eğik elle çizilmiş ürün resmi. */
export function categoryPlaceholder(slug, label = "") {
  const { bg, fg } = categoryTint(slug);
  return h("div", { class: "cat-ph", style: { backgroundColor: bg, color: fg }, role: "img", "aria-label": label },
    h("span", { class: "contents", "aria-hidden": "true", html: PH_MARKS + PH_BLOB }),
    h("span", { class: "relative block w-[56%] max-w-[9rem] aspect-square -rotate-3 [&_svg]:w-full [&_svg]:h-full", "aria-hidden": "true", html: GLYPHS[groupOf(slug)] }));
}

/** Koleksiyon kutusu görseli: kategori renginde zemin, dağınık işaretler ve köşeden taşan büyük çizim. */
export function collectionArt(slug, { cls = "" } = {}) {
  const { bg, fg } = categoryTint(slug);
  return h("span", { class: `absolute inset-0 overflow-hidden ${cls}`, style: { backgroundColor: bg, color: fg }, "aria-hidden": "true" },
    h("span", { class: "contents", html: PH_MARKS }),
    h("span", { class: "absolute -right-3 -bottom-3 block w-[56%] sm:w-[46%] lg:w-[50%] aspect-square rotate-6 [&_svg]:w-full [&_svg]:h-full transition-transform duration-300 group-hover:rotate-3 group-hover:scale-105", html: GLYPHS[groupOf(slug)] }));
}

/** "Tümü" yuvarlağı */
export function allBadge(size = 56) {
  return h("span", { class: "cat-badge", "aria-hidden": "true", style: { width: `${size}px`, height: `${size}px`, backgroundColor: "#6E1E39", color: "#fff" },
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>' });
}
