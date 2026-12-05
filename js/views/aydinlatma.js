// Aydınlatma metni (KVKK) — tam metin sayfası. Bölümlere #/aydinlatma#konum gibi bağlanılabilir.
import { h, speak, withIcon, canSpeak, stopSpeaking, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { KVKK_SECTIONS, KVKK_VERSION, kvkkPlainText } from "../kvkk.js";
import { state } from "../store.js";
import { track } from "../api.js";

// Okunur tipografi: ~60 karakterlik satır, 16px yazı, rahat satır aralığı
export const ARTICLE = "guide mx-auto lg:mx-0 lg:max-w-[68ch] text-base leading-7 text-ink [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:scroll-mt-24 [&_h2]:text-[1.35rem] [&_h2]:leading-tight [&_p]:my-3 [&_li]:leading-7 [&_a]:font-semibold [&_a]:text-wine [&_a]:underline";

/** İçindekiler: makaledeki her h2 için kapalı gelen, dokununca açılan bir bağlantı listesi (çapa kimlikleri yoksa verir). */
export function tocCard(article, label = "İçindekiler") {
  const heads = [...article.querySelectorAll("h2")];
  if (heads.length < 3) return null;
  heads.forEach((el, i) => { if (!el.id) el.id = `bolum-${i + 1}`; el.classList.add("scroll-mt-24"); });
  return h("details", { class: "mx-auto my-4 max-w-[60ch] lg:hidden overflow-hidden rounded-2xl border border-line bg-white" },
    h("summary", { class: "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-bold text-wine" },
      icon("list", 20), h("span", { class: "flex-1" }, label, h("span", { class: "ml-1.5 font-medium text-muted" }, `(${heads.length} bölüm)`)), icon("chevron-down", 20)),
    h("ol", { class: "border-t border-line" }, heads.map((el, i) => h("li", { class: "border-t border-line first:border-t-0" },
      h("a", { href: `#${el.id}`, class: "flex min-h-12 items-center gap-3 px-4 py-2 text-[15px] leading-snug text-ink active:bg-wine-soft", onclick: (e) => {
        e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" }); e.currentTarget.closest("details").open = false;
      } }, h("span", { class: "w-6 shrink-0 text-sm font-bold text-wine" }, `${i + 1}`), el.textContent)))));
}

/** Masaüstü: yapışkan içindekiler kenar çubuğu (kaydırdıkça geçerli bölüm vurgulanır) */
export function tocSide(article, label = "İçindekiler") {
  const heads = [...article.querySelectorAll("h2")];
  if (heads.length < 3) return null;
  heads.forEach((el, i) => { if (!el.id) el.id = `bolum-${i + 1}`; el.classList.add("scroll-mt-36"); });
  const links = heads.map((el, i) => h("a", { href: `#${el.id}`, "data-for": el.id, class: "flex items-start gap-2.5 rounded-lg border-l-2 border-transparent px-3 py-2 text-[14px] leading-snug text-ink/80 hover:bg-wine-soft hover:text-wine [&.on]:border-wine [&.on]:bg-wine-soft [&.on]:font-bold [&.on]:text-wine", onclick: (e) => {
    e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" });
  } }, h("span", { class: "w-5 shrink-0 text-xs font-bold text-wine" }, `${i + 1}`), el.textContent));
  const spy = () => {
    if (!nav.isConnected) return window.removeEventListener("scroll", spy);
    let cur = heads[0];
    heads.forEach((el) => { if (el.getBoundingClientRect().top < 180) cur = el; });
    links.forEach((a) => a.classList.toggle("on", a.dataset.for === cur.id));
  };
  window.addEventListener("scroll", spy, { passive: true });
  setTimeout(spy, 50);
  const nav = h("nav", { class: "tw-scope sticky top-36 hidden max-h-[calc(100vh-8rem)] overflow-y-auto lg:block", "aria-label": label },
    h("div", { class: "mb-2 px-3 text-xs font-bold uppercase tracking-wide text-muted" }, label), h("div", { class: "grid gap-0.5" }, links));
  return nav;
}

/** Okuma düzeni: dar ekranda tek kolon, masaüstünde sol yapışkan içindekiler + sağda metin */
export function docLayout(root, article, { head = [], tail = [] } = {}) {
  root.className = "app app-wide";
  return h("div", { class: "mx-auto md:max-w-[680px] lg:max-w-[1040px]" },
    ...head,
    h("div", { class: "lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-14" }, tocSide(article), h("div", { class: "min-w-0" }, article, ...tail)));
}

export function kvkkArticle() {
  return h("article", { class: "guide kvkk" },
    ...KVKK_SECTIONS.map((s) => h("section", { id: s.id || null },
      h("h2", {}, s.title),
      ...(s.body || []).map((t) => h("p", {}, t)),
      s.list ? h("ul", {}, s.list.map((t) => h("li", {}, t))) : null,
    )),
  );
}

export default async function render(root) {
  track("kvkk_opened");
  const p = state.profile;
  const date = new Date(KVKK_VERSION).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  const article = kvkkArticle();
  article.className = `${ARTICLE} kvkk`;
  root.append(docLayout(root, article, { head: [
    pageTitle("Aydınlatma metni", { back: true }),
    h("p", { class: "lead" }, `Kişisel verilerinizin işlenmesi hakkında · Son güncelleme: ${date}`),
    p?.kvkk_accepted_at
      ? h("p", { class: "mb-3" }, h("span", { class: "chip chip-ok" }, `Bu metni ${new Date(p.kvkk_accepted_at).toLocaleDateString("tr-TR")} tarihinde onayladınız`))
      : null,
    canSpeak ? h("button", { class: "btn btn-secondary", onclick: () => speak(kvkkPlainText(), { force: true }) }, ...withIcon("volume", "Sesli dinle")) : null,
    tocCard(article),
  ] }));
  const anchor = location.hash.split("#")[2];
  if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" }), 100);
  return stopSpeaking;
}
