// Yazılar / Rehber — #/yazilar (liste) ve #/yazilar/:slug (makale).
// Evde el işi üretip satmak isteyenler için yazılar. Uygulama içi "Femoria nasıl kullanılır" kılavuzu rehber.js'tedir; bu başka bir bölümdür.
// Makale gövdesi, veri dosyasındaki bloklardan DOM elemanları olarak üretilir (HTML dizgisi basılmaz).
import { h, icon, toast, emptyState, withIcon } from "../ui.js";
import { state } from "../store.js";
import { ARTICLES, CATEGORIES, bySlug, relatedTo, dateTr } from "../yazilar-data.js";

const CAT_ICON = { "Başlangıç": "book", "Fiyatlandırma": "tag", "Fotoğraf ve paketleme": "camera", "Güvenli satış": "shield-check", "Hukuk ve vergi": "file", "Femoria": "sparkles" };
const catIcon = (c) => CAT_ICON[c] || "book";
const trLower = (s) => String(s || "").toLocaleLowerCase("tr-TR");

// ---------- Başlık ve açıklama (sayfadan çıkınca eski değerine döner) ----------
function setMeta(title, description) {
  const prevTitle = document.title;
  let meta = document.querySelector('meta[name="description"]');
  const created = !meta;
  if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.append(meta); }
  const prevDesc = meta.getAttribute("content");
  document.title = title;
  meta.setAttribute("content", description);
  return () => {
    document.title = prevTitle;
    if (created) meta.remove(); else if (prevDesc != null) meta.setAttribute("content", prevDesc);
  };
}

// ---------- Kartlar ----------
export function articleCard(a, { compact = false } = {}) {
  return h("a", { href: `#/yazilar/${a.slug}`, class: "group flex h-full flex-col rounded-2xl border border-line bg-white p-4 sm:p-5 transition-colors hover:border-wine/40 active:bg-wine-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine" },
    h("div", { class: "mb-3 flex items-center gap-2" },
      h("span", { class: "grid h-9 w-9 shrink-0 place-items-center rounded-[2px] bg-wine-soft text-wine" }, icon(catIcon(a.category), 18)),
      h("span", { class: "text-xs font-semibold text-wine" }, a.category)),
    h("h3", { class: "font-display text-lg font-semibold leading-snug text-ink group-hover:text-wine" }, a.title),
    compact ? null : h("p", { class: "mt-2 line-clamp-3 text-sm leading-relaxed text-muted" }, a.summary),
    h("p", { class: "mt-auto pt-3 text-xs text-muted" }, `${a.minutes} dk okuma`));
}

// ---------- Makale gövdesi ----------
function body(blocks) {
  const out = [];
  for (const b of blocks) {
    switch (b.t) {
      case "p": out.push(h("p", { class: "mt-4" }, b.x)); break;
      case "h": out.push(h("h2", { class: "mt-9 font-display text-[1.375rem] font-semibold leading-snug text-ink" }, b.x)); break;
      case "ul": out.push(h("ul", { class: "mt-4 list-disc space-y-2.5 pl-5 marker:text-wine" }, b.items.map((x) => h("li", { class: "pl-1" }, x)))); break;
      case "ol": out.push(h("ol", { class: "mt-4 list-decimal space-y-2.5 pl-5 marker:font-semibold marker:text-wine" }, b.items.map((x) => h("li", { class: "pl-1" }, x)))); break;
      case "tip": out.push(h("aside", { class: "mt-6 flex gap-3 rounded-2xl bg-wine-soft p-4" },
        h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("sparkles", 20)),
        h("div", { class: "min-w-0" }, h("p", { class: "text-sm font-bold text-wine" }, b.title), h("p", { class: "mt-1 text-[15px] leading-relaxed text-ink" }, b.x)))); break;
      case "note": out.push(h("aside", { class: "mt-5 rounded-2xl border border-line bg-surface p-4 text-[15px] leading-relaxed text-ink" }, b.x)); break;
      case "faq": out.push(h("div", { class: "mt-6 overflow-hidden rounded-2xl border border-line bg-white" }, b.items.map(([q, a]) =>
        h("details", { class: "group border-t border-line first:border-t-0" },
          h("summary", { class: "flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden" },
            h("span", {}, q), h("span", { class: "shrink-0 text-muted transition-transform group-open:rotate-180" }, icon("chevron-down", 18))),
          h("p", { class: "px-4 pb-4 text-[15px] leading-relaxed text-muted" }, a))))); break;
      case "go": out.push(h("div", { class: "mt-5 print:hidden" }, h("a", { href: b.href, class: "inline-flex min-h-12 items-center gap-2 rounded-full border border-wine px-5 text-sm font-bold text-wine hover:bg-wine-soft" }, b.label, icon("arrow-right", 16)))); break;
      default: break;
    }
  }
  return out;
}

// ---------- Paylaş ----------
async function share(a) {
  const url = location.href;
  try {
    if (navigator.share) { await navigator.share({ title: a.title, text: a.summary, url }); return; }
  } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); toast("Bağlantı kopyalandı."); }
  catch {
    const t = h("textarea", { value: url, readonly: true, class: "fixed left-0 top-0 opacity-0" });
    document.body.append(t); t.select();
    try { document.execCommand("copy"); toast("Bağlantı kopyalandı."); } catch { toast("Bağlantıyı adres çubuğundan kopyalayabilirsiniz."); }
    t.remove();
  }
}

// ---------- Makale sayfası ----------
function articlePage(root, a) {
  root.className = "app app-medium";
  const restore = setMeta(`${a.title} — Femoria`, a.summary);
  const related = relatedTo(a, 3);
  const shopHref = state.user ? "#/sat" : `#/giris?mod=kayit&next=${encodeURIComponent("/sat")}`;
  const metaLine = a.updated && a.updated !== a.published ? `Güncellendi: ${dateTr(a.updated)}` : dateTr(a.published);

  root.append(h("div", { class: "tw-scope mx-auto w-full max-w-[680px] pb-4" },
    h("a", { href: "#/yazilar", class: "inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-wine print:hidden" }, icon("chevron-left", 18), "Tüm yazılar"),
    h("article", {},
      h("header", { class: "mt-1" },
        h("span", { class: "inline-flex items-center gap-1.5 rounded-full bg-wine-soft px-3 py-1 text-xs font-bold text-wine" }, icon(catIcon(a.category), 14), a.category),
        h("h1", { class: "mt-3 font-display text-[1.75rem] font-semibold leading-tight text-ink sm:text-4xl" }, a.title),
        h("p", { class: "mt-3 text-base leading-relaxed text-muted" }, a.summary),
        h("div", { class: "mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line py-3" },
          h("span", { class: "flex items-center gap-1.5 text-[13px] text-muted" }, icon("calendar", 15), metaLine),
          h("span", { class: "text-[13px] text-muted" }, `${a.minutes} dk okuma`),
          h("div", { class: "ml-auto flex items-center gap-1 print:hidden" },
            h("button", { type: "button", class: "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-wine hover:bg-wine-soft", onclick: () => share(a) }, icon("share", 18), "Paylaş"),
            h("button", { type: "button", class: "hidden min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-wine hover:bg-wine-soft md:inline-flex", onclick: () => window.print() }, icon("file", 18), "Yazdır")))),
      h("div", { class: "mt-2 text-[17px] leading-8 text-ink" }, ...body(a.body))),

    h("section", { class: "mt-10 rounded-2xl bg-wine p-5 text-white sm:p-7 print:hidden" },
      h("h2", { class: "font-display text-xl font-semibold text-white sm:text-2xl" }, "Siz de tezgâhınızı açın"),
      h("p", { class: "mt-2 text-[15px] leading-relaxed text-white/90" }, "Üyelik ve ürün eklemek ücretsiz. İlk ürününüzü Ayşe Abla ile sesle anlatarak birkaç dakikada ekleyebilirsiniz."),
      h("a", { href: shopHref, class: "mt-4 inline-flex min-h-12 items-center rounded-full bg-white px-6 text-base font-bold text-wine hover:bg-wine-soft" }, state.user ? "Ürünümü ekleyeyim" : "Mağazanı aç")),

    related.length ? h("section", { class: "mt-10 print:hidden", "aria-labelledby": "ilgili" },
      h("h2", { id: "ilgili", class: "mb-3 font-display text-xl font-semibold text-ink" }, "İlgili yazılar"),
      h("div", { class: "grid gap-3 sm:grid-cols-3" }, related.map((r) => articleCard(r, { compact: true })))) : null));
  window.scrollTo(0, 0);
  return restore;
}

// ---------- Liste sayfası ----------
function listPage(root, query) {
  root.className = "app app-wide";
  const restore = setMeta("Yazılar ve rehber — Femoria", "Evde el işi üretip satmak isteyen kadınlar için fiyatlandırma, fotoğraf, paketleme, güvenli ödeme ve başlangıç rehberleri.");
  let cat = CATEGORIES.includes(query.kategori) ? query.kategori : "Tümü";
  let q = "";

  const featuredBox = h("div");
  const grid = h("div", { class: "grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" });
  const empty = h("div", { hidden: true });
  const chipsBox = h("div", { class: "no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:flex-wrap", role: "group", "aria-label": "Kategori" });
  const countEl = h("p", { class: "text-sm text-muted", "aria-live": "polite" });

  const chip = (label) => h("button", { type: "button", "aria-pressed": String(cat === label),
    class: `min-h-11 shrink-0 whitespace-nowrap rounded-[2px] border px-4 text-sm font-semibold transition-colors ${cat === label ? "border-wine bg-wine text-white" : "border-line bg-white text-ink hover:border-wine"}`,
    onclick: () => { cat = label; paint(); } }, label);

  const matches = (a) => {
    if (cat !== "Tümü" && a.category !== cat) return false;
    const t = trLower(q.trim());
    return !t || trLower(`${a.title} ${a.summary} ${a.category}`).includes(t);
  };

  function paint() {
    chipsBox.replaceChildren(...["Tümü", ...CATEGORIES].map(chip));
    const list = ARTICLES.filter(matches);
    const plain = cat === "Tümü" && !q.trim();
    const feat = plain ? ARTICLES.find((a) => a.featured) : null;
    featuredBox.replaceChildren(...(feat ? [h("a", { href: `#/yazilar/${feat.slug}`, class: "group block rounded-2xl border border-wine/20 bg-wine-soft p-5 transition-colors hover:border-wine sm:p-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine" },
      h("span", { class: "text-xs font-bold uppercase tracking-wide text-wine" }, "Öne çıkan yazı"),
      h("h2", { class: "mt-2 max-w-2xl font-display text-2xl font-semibold leading-tight text-ink group-hover:text-wine sm:text-3xl" }, feat.title),
      h("p", { class: "mt-2 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base" }, feat.summary),
      h("span", { class: "mt-4 inline-flex items-center gap-1 text-sm font-bold text-wine" }, `${feat.minutes} dk okuma`, icon("arrow-right", 16)))] : []));
    const rest = feat ? list.filter((a) => a !== feat) : list;
    grid.replaceChildren(...rest.map((a) => articleCard(a)));
    empty.hidden = list.length > 0;
    if (!list.length) empty.replaceChildren(emptyState("search", "Bu aramaya uygun yazı bulamadık", "Başka bir kelime deneyin ya da kategoriyi Tümü yapın."));
    countEl.textContent = plain ? "" : `${list.length} yazı bulundu`;
  }

  const search = h("input", { type: "search", class: "w-full min-h-[52px] rounded-xl border border-line bg-white pl-11 pr-4 text-base text-ink outline-none focus:border-wine focus:ring-2 focus:ring-wine/20",
    placeholder: "Yazılarda ara: fiyat, fotoğraf, kargo…", "aria-label": "Yazılarda ara", enterkeyhint: "search", autocomplete: "off",
    oninput: (e) => { q = e.target.value; paint(); } });

  root.append(h("div", { class: "tw-scope mx-auto w-full max-w-5xl space-y-5 pb-4" },
    h("header", {},
      h("h1", { class: "font-display text-[1.75rem] font-semibold leading-tight text-wine sm:text-4xl" }, "Yazılar ve rehber"),
      h("p", { class: "mt-2 max-w-2xl text-base leading-relaxed text-muted" }, "Evde el işi üretip satmak isteyenler için fiyat, fotoğraf, paketleme ve güvenli satış üzerine kısa, sade yazılar.")),
    h("div", { class: "relative" }, h("span", { class: "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" }, icon("search", 20)), search),
    chipsBox, countEl, featuredBox, grid, empty,
    h("a", { href: "#/fiyat-hesaplayici", class: "flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-wine sm:p-6" },
      h("span", { class: "grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-wine-soft text-wine" }, icon("receipt", 24)),
      h("div", { class: "min-w-0 flex-1" },
        h("h2", { class: "font-display text-lg font-semibold text-ink" }, "Fiyat hesaplayıcı"),
        h("p", { class: "mt-0.5 text-sm text-muted" }, "Malzeme, emek, kargo ve komisyonu yazın; önerilen satış fiyatını görün.")),
      icon("chevron-right", 20))));
  paint();
  return restore;
}

export default async function render(root, { params = [], query = {} } = {}) {
  const slug = params[0];
  if (!slug) return listPage(root, query);
  const a = bySlug(slug);
  if (!a) {
    root.className = "app app-narrow";
    root.append(h("div", { class: "tw-scope py-10 text-center" },
      h("p", { class: "mb-4 text-ink" }, "Bu yazıyı bulamadık."),
      h("a", { class: "inline-flex min-h-12 items-center rounded-full bg-wine px-6 font-bold text-white", href: "#/yazilar" }, ...withIcon("book", "Tüm yazılara dön"))));
    return;
  }
  return articlePage(root, a);
}
