// Yasal metinler (kullanım koşulları, mesafeli satış, iade, çerez)
import { h, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { LEGAL_PAGES, LEGAL_UPDATED, LEGAL_VERSION } from "../legal.js";
import { legalMissing } from "../config.js";
import { ARTICLE, tocCard, docLayout } from "./aydinlatma.js";

export default async function render(root, { params: [slug] }) {
  const page = LEGAL_PAGES[slug];
  if (!page) return (await import("./yok.js")).default(root);
  document.title = `${page.title} — Femoria`;
  const article = h("article", { class: ARTICLE }, ...page.sections().flatMap(([t, paras]) => [h("h2", {}, t), ...paras.map((x) => h("p", {}, x))]));
  const link = "flex min-h-14 items-center gap-3 border-t border-line px-4 text-[15px] font-semibold text-ink first:border-t-0 active:bg-wine-soft";
  root.append(docLayout(root, article, {
    head: [
      pageTitle(page.title, { back: true }),
      h("p", { class: "lead" }, `Son güncelleme: ${new Date(LEGAL_UPDATED).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })} · Sürüm ${LEGAL_VERSION}`),
      // İşletme bilgileri js/config.js'te doldurulana dek herkese "taslak" notu görünür (yayında bu not kendiliğinden kalkar)
      legalMissing().length ? h("p", { class: "lead", role: "note" }, "Bu metin taslaktır; işletme bilgileri tamamlanınca güncellenecektir. Köşeli parantezli alanlar henüz doldurulmamıştır.") : null,
      tocCard(article),
    ],
    tail: [h("nav", { class: "tw-scope mb-6 mt-10 max-w-[60ch]", "aria-label": "Diğer metinler" },
      h("div", { class: "mb-2 px-1 text-[13px] font-bold uppercase tracking-wide text-muted" }, "Diğer metinler"),
      h("div", { class: "overflow-hidden rounded-2xl border border-line bg-white" },
        Object.entries(LEGAL_PAGES).filter(([k]) => k !== slug).map(([k, p]) => h("a", { href: `#/yasal/${k}`, class: link }, h("span", { class: "flex-1" }, p.title), icon("chevron-right", 18))),
        h("a", { href: "#/aydinlatma", class: link }, h("span", { class: "flex-1" }, "Aydınlatma metni (KVKK)"), icon("chevron-right", 18))))],
  }));
}
