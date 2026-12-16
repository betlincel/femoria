// İlk kez satıcı yolculuğu: 4 adımlı ilerleme kartı. Hepsi gerçek veriden hesaplanır (uydurma yok):
//  1) profil: ad + tanıtım + fotoğraf   2) ödeme hesabı bağlı   3) en az bir ürün   4) mağaza bağlantısı paylaşıldı
// Hepsi bitince kutlama kartı gösterilir; "Kapat" ile kalıcı kapanır (localStorage, try/catch).
import { h, icon } from "./ui.js";
import { paymentsEnabled } from "./config.js";
import { state, LS } from "./store.js";
import { wasShared } from "./share-card.js";

const BTN = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-wine px-5 text-base font-bold text-white active:bg-wine-hover";
const BAR_W = ["w-0", "w-1/4", "w-1/2", "w-3/4", "w-full"];
const dismissKey = () => `journey_done_${state.user?.id}`;

/** Profil adımının eksikleri: { missing: ["fotoğraf", "tanıtım"], href|click } */
export function profileGaps(p = state.profile || {}) {
  const missing = [];
  if (!String(p.full_name || "").trim()) missing.push("adınız");
  if (!String(p.bio || "").trim()) missing.push("kısa tanıtım");
  if (!p.avatar_url) missing.push("fotoğraf");
  return missing;
}

/**
 * @param {{productCount:number|null}} o  productCount null = bilinmiyor (adım işaretlenmez, kart yine de çizilir)
 * @returns {HTMLElement|null}
 */
export function journeyCard({ productCount }) {
  if (!state.user || !state.profile) return null;
  if (LS.get(dismissKey())) return null;
  const gaps = profileGaps();
  const steps = [
    { done: gaps.length === 0, title: "Profilinizi tamamlayın",
      sub: gaps.length ? `Eksik: ${gaps.join(", ")}.` : "Adınız, tanıtımınız ve fotoğrafınız hazır.",
      label: "Profilimi tamamla",
      // Fotoğraf eksikse profil sayfasındaki fotoğraf düğmesini aç; yoksa tanıtım düzenleyiciye git
      href: gaps.length === 1 && gaps[0] === "fotoğraf" ? null : "#/ayarlar?bolum=magaza",
      click: gaps.length === 1 && gaps[0] === "fotoğraf" ? () => document.querySelector('[aria-label="Profil fotoğrafını değiştir"]')?.click() : null },
    paymentsEnabled() ? { done: !!state.profile.payout_ready, title: "Ödeme hesabınızı bağlayın",
      sub: state.profile.payout_ready ? "Alıcılar kartla ödeme yapabiliyor." : "Alıcılar kartla ödeme yapabilsin.",
      label: "Ödeme hesabımı bağla", href: "#/odeme-hesabi" } : null,
    { done: (productCount || 0) > 0, title: "İlk ürününüzü yükleyin",
      sub: (productCount || 0) > 0 ? "Ürününüz yüklendi." : "Fotoğrafını çekin, gerisini birlikte hazırlarız.",
      label: "Ürün yükle", href: "#/sat" },
    { done: wasShared(), title: "Mağaza bağlantınızı paylaşın",
      sub: wasShared() ? "Bağlantınızı paylaştınız." : "Tanıdıklarınız ürünlerinizi görsün.",
      label: "Mağazamı paylaş", href: null,
      click: () => document.getElementById("magaza-paylas")?.scrollIntoView({ behavior: "smooth", block: "center" }) },
  ].filter(Boolean);
  const n = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);

  if (!next) {
    return h("section", { class: "tw-scope rounded-none border border-wine bg-wine-soft p-4", "data-journey": "done" },
      h("div", { class: "flex items-start gap-3" },
        h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("sparkles", 26)),
        h("div", { class: "min-w-0 flex-1 space-y-1" },
          h("h2", { class: "m-0 text-xl font-bold leading-snug text-wine" }, "Tebrikler, tezgâhınız hazır!"),
          h("p", { class: "m-0 text-base leading-snug text-ink" }, "Dört adımı da tamamladınız. Artık siparişleri bu sayfadan takip edebilirsiniz."))),
      h("button", { type: "button", class: `${BTN} mt-3`, "data-journey-close": "", onclick: (e) => { LS.set(dismissKey(), true); e.currentTarget.closest("section")?.remove(); } }, "Kapat"));
  }

  const action = next.href
    ? h("a", { class: `${BTN} mt-3`, href: next.href, "data-journey-action": "" }, next.label)
    : h("button", { type: "button", class: `${BTN} mt-3`, "data-journey-action": "", onclick: next.click }, next.label);
  const intro = (productCount || 0) === 0 && n === 0 ? "Siz de satın" : "Satışa hazırlanın";
  return h("section", { class: "tw-scope rounded-none border border-line bg-white p-4", "data-journey": `${n}/4` },
    h("div", { class: "flex items-baseline justify-between gap-3" },
      h("h2", { class: "m-0 text-xl font-bold leading-snug text-ink" }, intro),
      h("span", { class: "shrink-0 text-base font-bold tabular-nums text-wine", "data-journey-count": "" }, `${n}/4`)),
    h("div", { class: "mt-2 h-3 w-full overflow-hidden rounded-full bg-wine-soft", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "4", "aria-valuenow": String(n), "aria-label": `${n} / 4 adım tamam` },
      h("div", { class: `h-full rounded-full bg-wine ${BAR_W[n]}`, "data-journey-bar": String(n) })),
    h("ol", { class: "m-0 mt-3 grid list-none gap-1 p-0" }, ...steps.map((s) =>
      h("li", { class: `flex min-h-11 items-start gap-3 py-1.5 ${s.done ? "text-muted" : "text-ink"}`, "data-step-done": String(s.done) },
        h("span", { class: `mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${s.done ? "bg-[#275633] text-white" : "border-2 border-line text-transparent"}`, "aria-hidden": "true" }, icon("check", 16)),
        h("span", { class: "min-w-0" },
          h("strong", { class: `block text-base leading-snug ${s.done ? "font-semibold line-through decoration-1" : "font-bold"}` }, s.title),
          h("span", { class: "block text-sm leading-snug text-muted" }, s.sub))))),
    h("div", { class: "mt-3 text-sm font-semibold text-wine" }, "Sıradaki adım"),
    action);
}
