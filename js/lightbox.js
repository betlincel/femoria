// Tam ekran, yatay kaydırmalı fotoğraf görüntüleyici (ürün galerisi ve yorum fotoğrafları ortak kullanır).
import { h, icon } from "./ui.js";

// Dokununca büyütme: tam ekran, yatay kaydırmalı fotoğraf görüntüleyici
export function openLightbox(photos, start, title, onClose) {
  let cur = start;
  const close = () => {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("hashchange", close);
    document.body.classList.remove("overflow-hidden");
    box.remove();
    onClose?.(cur);
  };
  const onKey = (e) => e.key === "Escape" && close();
  const count = h("span", { class: "text-white/90 text-sm font-semibold tabular-nums" }, `${cur + 1}/${photos.length}`);
  const rail = h("div", { class: "flex w-full flex-1 min-h-0 overflow-x-auto snap-x snap-mandatory no-scrollbar" },
    ...photos.map((u) => h("div", { class: "w-full h-full shrink-0 snap-center flex items-center justify-center p-2" }, h("img", { src: u, alt: title, class: "max-w-full max-h-full object-contain" }))));
  rail.addEventListener("scroll", () => { cur = Math.round(rail.scrollLeft / (rail.clientWidth || 1)); count.textContent = `${cur + 1}/${photos.length}`; }, { passive: true });
  const box = h("div", { class: "tw-scope fixed inset-0 z-[70] bg-black flex flex-col", role: "dialog", "aria-modal": "true", "aria-label": "Fotoğraf görüntüleyici" },
    h("div", { class: "flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2" }, count,
      h("button", { type: "button", class: "inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/15 text-white", "aria-label": "Kapat", onclick: close }, icon("x", 22))),
    rail);
  document.body.append(box);
  document.body.classList.add("overflow-hidden");
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", close);
  requestAnimationFrame(() => { rail.scrollLeft = start * rail.clientWidth; });
}

