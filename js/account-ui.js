// Hesabım ve Satıcı paneli sayfalarının ortak parçaları: liste satırı, grup kutusu, hızlı kutucuk.
import { h, icon } from "./ui.js";

const ROW = "flex items-center gap-3.5 w-full min-h-14 px-4 text-left border-t border-line first:border-t-0 active:bg-wine-soft hover:bg-wine-soft/60 transition-colors";

/** Liste satırı. href verilirse bağlantı, yoksa düğme (opts.onclick). opts: { danger, badge } */
export function row(href, ico, label, sub, opts = {}) {
  const inner = [
    h("span", { class: `shrink-0 w-9 h-9 rounded-full grid place-items-center ${opts.danger ? "bg-red-50 text-red-700" : "bg-wine-soft text-wine"}` }, icon(ico, 20)),
    h("span", { class: "flex-1 min-w-0" },
      h("span", { class: `block font-semibold text-[15px] ${opts.danger ? "text-red-700" : "text-ink"}` }, label),
      sub ? h("span", { class: "block text-xs text-muted truncate" }, sub) : null),
    opts.badge || null,
    opts.danger ? null : h("span", { class: "text-muted/60 shrink-0" }, icon("chevron-right", 18)),
  ];
  return href ? h("a", { class: ROW, href }, ...inner) : h("button", { type: "button", class: ROW, onclick: opts.onclick }, ...inner);
}

/** Başlıklı, çerçeveli satır grubu */
export const group = (title, ...rows) => h("section", {},
  title ? h("h2", { class: "px-1 mb-2 text-xs font-bold uppercase tracking-wide text-muted" }, title) : null,
  h("div", { class: "bg-white border border-line rounded-2xl overflow-hidden" }, ...rows.filter(Boolean)));

/** Hızlı erişim kutucuğu (ikon üstte, ad altta; isteğe bağlı sayaç rozeti) */
export function tile(href, ico, label, badge = null) {
  return h("a", { href, class: "relative flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-white px-1 py-3 text-center text-ink active:bg-wine-soft hover:border-wine transition-colors" },
    h("span", { class: "grid h-10 w-10 place-items-center rounded-full bg-wine-soft text-wine" }, icon(ico, 22)),
    h("span", { class: "text-[13px] font-semibold leading-tight" }, label),
    badge || null);
}
