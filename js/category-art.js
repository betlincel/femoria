// Renkli kategori görselleri: her ana kategori için canlı, düz renkli bir çizim + gradyanlı yuvarlak zemin.
// (Çizgi simgelerin yerine ana sayfada ve fotoğrafı olmayan ürün kartlarında kullanılır.)
import { h } from "./ui.js";
import { groupSlugOf } from "./categories-data.js";

const S = (inner) => `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${inner}</svg>`;

const ART = {
  // Reçel kavanozu
  yemek: S(`<rect x="16" y="8" width="32" height="9" rx="2" fill="#FFD166"/><rect x="18" y="17" width="28" height="3" fill="#E39B0B"/>
    <path d="M15 23h34v27a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7z" fill="#E11D48"/><rect x="21" y="30" width="22" height="15" rx="2" fill="#fff"/>
    <circle cx="32" cy="37.5" r="4.5" fill="#FF6B8B"/><path d="M19 27v20" stroke="#FF9DB4" stroke-width="2.5" stroke-linecap="round"/>`),
  // Yün yumağı ve şişler
  orgu: S(`<circle cx="31" cy="36" r="19" fill="#FFC93C"/><path d="M14 31c10 2 22 8 31 19M13 40c10 0 20 5 27 14M22 20c9 3 18 10 24 21" stroke="#F08A00" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M46 8L22 54" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><path d="M54 24L16 50" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="46" cy="8" r="3.4" fill="#FF3D8B"/><circle cx="54" cy="24" r="3.4" fill="#FF3D8B"/>`),
  // Pırlanta
  taki: S(`<path d="M12 25l9-13h22l9 13-20 28z" fill="#8FF2FF"/><path d="M12 25h40L32 53z" fill="#2FB8F2"/><path d="M21 12l-3 13h28l-3-13" fill="#C9F8FF"/>
    <path d="M23 25l9 28 9-28z" fill="#1B8FD0" opacity=".65"/><path d="M50 8l1.6 4 4 1.6-4 1.6L50 19l-1.6-3.8-4-1.6 4-1.6z" fill="#fff"/>`),
  // Vazo ve çiçekler
  "ev-susu": S(`<path d="M24 34h16l5 18a4 4 0 0 1-4 5H23a4 4 0 0 1-4-5z" fill="#00B8A9"/><path d="M24 34c1-4 15-4 16 0z" fill="#008C80"/>
    <path d="M32 33V18M32 30l-9-10M32 28l10-12" stroke="#1B7A3A" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="32" cy="13" r="6.5" fill="#FF3D8B"/><circle cx="32" cy="13" r="2.6" fill="#FFE082"/><circle cx="21" cy="18" r="5.5" fill="#fff"/><circle cx="21" cy="18" r="2" fill="#FFB300"/><circle cx="43" cy="14" r="5.5" fill="#FF6B6B"/>`),
  // Kuru kayısı ve güneş
  kurutmalik: S(`<circle cx="46" cy="16" r="8" fill="#FFE066"/><path d="M46 3v4M46 25v4M33 16h4M55 16h4M37 7l3 3M52 22l3 3M55 7l-3 3M40 22l-3 3" stroke="#FFE066" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="26" cy="38" r="17" fill="#FF9F1C"/><circle cx="26" cy="38" r="12" fill="#FFB84D"/><ellipse cx="26" cy="38" rx="5" ry="6.5" fill="#B5651D"/><path d="M26 20c1-5 6-8 10-8-1 5-4 8-10 8z" fill="#2E9E4F"/>`),
  // Tişört
  giyim: S(`<path d="M21 10l-14 9 7 12 7-4v27h26V27l7 4 7-12-14-9c-2 4-6 7-11 7s-9-3-11-7z" fill="#fff"/>
    <path d="M24 10c2 4 6 7 8 7s6-3 8-7" fill="none" stroke="#FFB3CF" stroke-width="2.6"/><path d="M32 46c-6-4-8-8-6-11 2-3 5-2 6 0 1-2 4-3 6 0 2 3 0 7-6 11z" fill="#FF3D8B"/>`),
  // Ayıcık
  bebek: S(`<circle cx="15" cy="17" r="8" fill="#B8742E"/><circle cx="49" cy="17" r="8" fill="#B8742E"/><circle cx="15" cy="17" r="4" fill="#F3C48C"/><circle cx="49" cy="17" r="4" fill="#F3C48C"/>
    <circle cx="32" cy="35" r="23" fill="#C98A3D"/><ellipse cx="32" cy="43" rx="11" ry="8.5" fill="#F7D9A8"/><circle cx="23" cy="31" r="3" fill="#3B2412"/><circle cx="41" cy="31" r="3" fill="#3B2412"/>
    <ellipse cx="32" cy="40" rx="4" ry="3" fill="#3B2412"/><path d="M32 43v3M28 47c2 2 6 2 8 0" stroke="#3B2412" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="20" cy="39" r="3" fill="#FF8FA3" opacity=".7"/><circle cx="44" cy="39" r="3" fill="#FF8FA3" opacity=".7"/>`),
  // Sabun ve baloncuklar
  bakim: S(`<rect x="10" y="28" width="38" height="22" rx="7" fill="#FF8FB1"/><rect x="10" y="28" width="38" height="8" rx="4" fill="#FFB3CC"/><path d="M18 43h22" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <circle cx="46" cy="18" r="8" fill="#fff" opacity=".9"/><circle cx="46" cy="18" r="3" fill="#BDF3FF"/><circle cx="29" cy="15" r="5.5" fill="#fff" opacity=".85"/><circle cx="54" cy="36" r="4.5" fill="#fff" opacity=".8"/><circle cx="19" cy="21" r="3.5" fill="#fff" opacity=".7"/>`),
  // Hediye kutusu
  hediyelik: S(`<rect x="11" y="29" width="42" height="26" fill="#FFD166"/><rect x="9" y="21" width="46" height="11" fill="#FFC233"/><rect x="29" y="21" width="6" height="34" fill="#E11D48"/>
    <path d="M32 21c-10-1-15-4-12-9 3-4 9 1 12 9zM32 21c10-1 15-4 12-9-3-4-9 1-12 9z" fill="#FF3D68"/><circle cx="32" cy="21" r="3.4" fill="#B3123A"/>`),
  // Saksıda bitki
  bahce: S(`<path d="M20 40h24l-3 16H23z" fill="#E4572E"/><rect x="18" y="35" width="28" height="7" fill="#F2703E"/>
    <path d="M32 36V18" stroke="#166534" stroke-width="3" stroke-linecap="round"/><path d="M32 30c-11 0-16-8-15-15 10 0 15 6 15 15z" fill="#16A34A"/><path d="M32 24c9 0 14-6 14-13-9 0-14 5-14 13z" fill="#4ADE80"/>`),
  // Yıldız
  diger: S(`<path d="M32 8l6.5 14.5L54 24l-11.5 10.5L46 50 32 42 18 50l3.5-15.5L10 24l15.5-1.5z" fill="#FFD166"/><path d="M32 8l6.5 14.5L54 24 32 28z" fill="#FFE8A3"/><circle cx="50" cy="12" r="3" fill="#fff"/>`),
};

// Yuvarlak zeminin gradyanı (ring rengi = ilk renk)
const COLORS = {
  yemek: ["#FF9A62", "#FF3D68"], orgu: ["#9B6BFF", "#D24BF5"], taki: ["#41B0FF", "#6C5CE7"], "ev-susu": ["#FFD35A", "#FF9F43"],
  kurutmalik: ["#8BE15B", "#17B26A"], giyim: ["#FF74B4", "#FF3D8B"], bebek: ["#82D6FF", "#3A8DFF"], bakim: ["#34E0C8", "#00A8A0"],
  hediyelik: ["#B58CFF", "#7C4DFF"], bahce: ["#B5F04D", "#3DD16F"], diger: ["#FF9EBB", "#E8336D"],
};

const groupOf = (slug) => { const g = groupSlugOf(slug); return ART[g] ? g : "diger"; };
export const categoryColors = (slug) => COLORS[groupOf(slug)];
export const categoryArtSvg = (slug) => ART[groupOf(slug)];

/** Gradyanlı, halkalı yuvarlak kategori görseli. size: piksel. */
export function categoryBadge(slug, { size = 72, cls = "" } = {}) {
  const [c1, c2] = categoryColors(slug);
  return h("span", {
    class: `cat-badge ${cls}`, "aria-hidden": "true",
    style: { width: `${size}px`, height: `${size}px`, background: `linear-gradient(145deg, ${c1}, ${c2})`, boxShadow: `0 0 0 2.5px ${c1}, 0 8px 18px rgba(74, 12, 33, .18)` },
    html: categoryArtSvg(slug),
  });
}

/** "Tümü" yuvarlağı: ana renkte zemin, renkli noktalar */
export function allBadge(size = 72) {
  const dots = ["#FF5E7E", "#FFC933", "#5BE1C6", "#7DB8FF", "#C58BFF", "#FF9F43", "#7BE05B", "#FF74B4", "#41B0FF"];
  const svg = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${dots.map((c, i) => `<circle cx="${18 + (i % 3) * 14}" cy="${18 + Math.floor(i / 3) * 14}" r="5" fill="${c}"/>`).join("")}</svg>`;
  return h("span", { class: "cat-badge cat-badge-all", "aria-hidden": "true", style: { width: `${size}px`, height: `${size}px`, background: "linear-gradient(145deg, #4A0C21, #8E1B45)", boxShadow: "0 0 0 2.5px #4A0C21, 0 8px 18px rgba(74, 12, 33, .18)" }, html: svg });
}
