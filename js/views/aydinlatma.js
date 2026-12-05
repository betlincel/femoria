// Aydınlatma metni (KVKK) — tam metin sayfası. Bölümlere #/aydinlatma#konum gibi bağlanılabilir.
import { h, speak, withIcon, canSpeak, stopSpeaking, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { KVKK_SECTIONS, KVKK_VERSION, kvkkPlainText } from "../kvkk.js";
import { state } from "../store.js";
import { track } from "../api.js";

// Okunur tipografi: ~60 karakterlik satır, 16px yazı, rahat satır aralığı
export const ARTICLE = "guide mx-auto text-base leading-7 text-ink [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:scroll-mt-24 [&_h2]:text-[1.35rem] [&_h2]:leading-tight [&_p]:my-3 [&_li]:leading-7 [&_a]:font-semibold [&_a]:text-wine [&_a]:underline";

/** İçindekiler: makaledeki her h2 için kapalı gelen, dokununca açılan bir bağlantı listesi (çapa kimlikleri yoksa verir). */
export function tocCard(article, label = "İçindekiler") {
  const heads = [...article.querySelectorAll("h2")];
  if (heads.length < 3) return null;
  heads.forEach((el, i) => { if (!el.id) el.id = `bolum-${i + 1}`; el.classList.add("scroll-mt-24"); });
  return h("details", { class: "mx-auto my-4 max-w-[60ch] overflow-hidden rounded-2xl border border-line bg-white" },
    h("summary", { class: "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-bold text-wine" },
      icon("list", 20), h("span", { class: "flex-1" }, label, h("span", { class: "ml-1.5 font-medium text-muted" }, `(${heads.length} bölüm)`)), icon("chevron-down", 20)),
    h("ol", { class: "border-t border-line" }, heads.map((el, i) => h("li", { class: "border-t border-line first:border-t-0" },
      h("a", { href: `#${el.id}`, class: "flex min-h-12 items-center gap-3 px-4 py-2 text-[15px] leading-snug text-ink active:bg-wine-soft", onclick: (e) => {
        e.preventDefault(); el.scrollIntoView({ behavior: "smooth", block: "start" }); e.currentTarget.closest("details").open = false;
      } }, h("span", { class: "w-6 shrink-0 text-sm font-bold text-wine" }, `${i + 1}`), el.textContent)))));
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
  root.append(
    pageTitle("Aydınlatma metni", { back: true }),
    h("p", { class: "lead mx-auto max-w-[60ch]" }, `Kişisel verilerinizin işlenmesi hakkında · Son güncelleme: ${date}`),
    p?.kvkk_accepted_at
      ? h("p", { class: "mx-auto mb-3 max-w-[60ch]" }, h("span", { class: "chip chip-ok" }, `Bu metni ${new Date(p.kvkk_accepted_at).toLocaleDateString("tr-TR")} tarihinde onayladınız`))
      : null,
    canSpeak ? h("button", { class: "btn btn-secondary", onclick: () => speak(kvkkPlainText(), { force: true }) }, ...withIcon("volume", "Sesli dinle")) : null,
    tocCard(article),
    article,
  );
  const anchor = location.hash.split("#")[2];
  if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" }), 100);
  return stopSpeaking;
}
