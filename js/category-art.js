// Kategori simgeleri ve pastel tonları (Stitch tasarımından). Her ana kategori için çizgi simge + arka plan/yazı tonu.
import { h } from "./ui.js";
import { groupSlugOf } from "./categories-data.js";

const GLYPHS = {"yemek": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M4 13h16a7 7 0 0 1-14 0Z\"/><path d=\"M3 13h18\"/><path d=\"M9 6c0 1.5-1.5 2-1.5 3.5\"/><path d=\"M12.5 5c0 1.5-1.5 2-1.5 3.5\"/><path d=\"M16 6c0 1.5-1.5 2-1.5 3.5\"/></svg>", "orgu": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"11\" cy=\"13\" r=\"6.5\"/><path d=\"M7.5 8.5c2 2 5 4 8.5 4.5\"/><path d=\"M6.5 13c2.5.5 6 2 8.5 4.5\"/><path d=\"M17.5 19.5c2 0 3.5-1 3.5-2.5\"/><path d=\"m16 5 4-2\"/></svg>", "taki": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M6 5a8 8 0 0 0 12 0\"/><circle cx=\"12\" cy=\"15\" r=\"3\"/><circle cx=\"12\" cy=\"15\" r=\"0.9\" fill=\"currentColor\" stroke=\"none\"/></svg>", "ev-susu": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M8 4h8l-1 5c2.5 2 3 5.5 1.5 8.5-.6 1.2-1.8 2.5-4.5 2.5s-3.9-1.3-4.5-2.5C6 14.5 6.5 11 9 9L8 4Z\"/><path d=\"M9.5 14h5\"/></svg>", "kurutmalik": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 3v18\"/><path d=\"M12 8c-3-1-4-3-4-5 2 0 4 2 4 5Z\"/><path d=\"M12 8c3-1 4-3 4-5-2 0-4 2-4 5Z\"/><path d=\"M12 14c-3-1-4-3-4-5 2 0 4 2 4 5Z\"/><path d=\"M12 14c3-1 4-3 4-5-2 0-4 2-4 5Z\"/></svg>", "giyim": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M8 4h8l2 4-3 2v10H9V10L6 8l2-4Z\"/><path d=\"M10 4c0 1.5 4 1.5 4 0\"/></svg>", "bebek": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 20s-7-4.5-7-9.5A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7 3.5C19 15.5 12 20 12 20Z\"/><path d=\"M10 12.5c.8.8 3.2.8 4 0\"/></svg>", "bakim": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"4\" y=\"9\" width=\"16\" height=\"10\" rx=\"3\"/><path d=\"M8 13h8\"/><circle cx=\"9\" cy=\"5.5\" r=\"1.5\"/><circle cx=\"14.5\" cy=\"4.5\" r=\"1\"/><circle cx=\"17\" cy=\"6.5\" r=\"1\"/></svg>", "hediyelik": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"4\" y=\"9\" width=\"16\" height=\"11\" rx=\"1.5\"/><path d=\"M12 9v11\"/><path d=\"M4 13h16\"/><path d=\"M12 9c-2.5 0-4.5-1.2-4.5-2.8S9 4 10.5 5.2L12 9Z\"/><path d=\"M12 9c2.5 0 4.5-1.2 4.5-2.8S15 4 13.5 5.2L12 9Z\"/></svg>", "bahce": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M7 20h10l1-6H6l1 6Z\"/><path d=\"M12 14V7\"/><path d=\"M12 10c-3.5 0-5-2.5-5-5 3 0 5 1.8 5 5Z\"/><path d=\"M12 8c3.5 0 5-2.5 5-5-3 0-5 1.8-5 5Z\"/></svg>", "diger": "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 3l2.2 5.2L19.5 10l-5.3 1.8L12 17l-2.2-5.2L4.5 10l5.3-1.8L12 3Z\"/><circle cx=\"18\" cy=\"18\" r=\"1.5\"/></svg>"};
const TINTS = {"yemek": ["#FDF5E8", "#925812"], "orgu": ["#EFF5F0", "#355E3B"], "taki": ["#FCF7E6", "#856404"], "ev-susu": ["#EDF5F6", "#245D66"], "kurutmalik": ["#FBEFE9", "#9A4322"], "giyim": ["#F4F1FA", "#5B408E"], "bebek": ["#FDF0ED", "#9E3F31"], "bakim": ["#F3F0FA", "#553C8B"], "hediyelik": ["#FCEFF3", "#8C2D4D"], "bahce": ["#EEF6EE", "#2E6930"], "diger": ["#F4F2F3", "#4A3D42"]};

const groupOf = (slug) => { const g = groupSlugOf(slug); return GLYPHS[g] ? g : "diger"; };
export const categoryTint = (slug) => { const [bg, fg] = TINTS[groupOf(slug)]; return { bg, fg }; };
export const categoryGlyphSvg = (slug) => GLYPHS[groupOf(slug)];
export const categoryArtSvg = categoryGlyphSvg;
export const categoryColors = (slug) => { const [bg, fg] = TINTS[groupOf(slug)]; return [bg, fg]; };

/** Yuvarlak, pastel zeminli kategori simgesi. size: piksel (varsayılan 56). */
export function categoryBadge(slug, { size = 56, cls = "" } = {}) {
  const { bg, fg } = categoryTint(slug);
  return h("span", {
    class: `cat-badge ${cls}`, "aria-hidden": "true",
    style: { width: `${size}px`, height: `${size}px`, backgroundColor: bg, color: fg },
    html: GLYPHS[groupOf(slug)],
  });
}

/** Fotoğrafsız ürün görseli: kategori tonunda zemin, ortada beyaz yuvarlak içinde simge. */
export function categoryPlaceholder(slug, label = "") {
  const { bg, fg } = categoryTint(slug);
  return h("div", { class: "cat-ph", style: { backgroundColor: bg, color: fg }, role: "img", "aria-label": label },
    h("span", { class: "cat-ph-dots", "aria-hidden": "true" }),
    h("span", { class: "cat-ph-disc", "aria-hidden": "true", html: GLYPHS[groupOf(slug)] }));
}

/** "Tümü" yuvarlağı */
export function allBadge(size = 56) {
  return h("span", { class: "cat-badge", "aria-hidden": "true", style: { width: `${size}px`, height: `${size}px`, backgroundColor: "#6E1E39", color: "#fff" },
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>' });
}
