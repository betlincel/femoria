// Şikâyet et: ürün sayfası ve satıcı mağazası için ortak pencere. Sohbetteki "Rahatsız oldum" ile aynı reports tablosuna yazar.
import { h, sheet, toast, icon, withIcon } from "./ui.js";
import { state } from "./store.js";
import { reportUser } from "./api.js";
import { requireAuth } from "./router.js";

const REASONS = [
  "Sahte ya da yanıltıcı ürün/ilan",
  "Dolandırıcılık şüphesi",
  "Uygunsuz ya da rahatsız edici içerik",
  "Yasak ya da güvenli olmayan ürün",
  "Başka bir sorun",
];

/** Küçük, sade "Şikâyet et" bağlantısı. kendi ilanında/mağazasında görünmez. */
export function reportLink({ reportedId, productId = null, label = "Şikâyet et", next }) {
  if (!reportedId || state.user?.id === reportedId) return null;
  return h("button", {
    type: "button",
    class: "tw-scope inline-flex items-center gap-1.5 text-sm text-muted hover:text-wine underline-offset-2 hover:underline cursor-pointer",
    onclick: () => { if (requireAuth(next)) openReport({ reportedId, productId }); },
  }, icon("flag", 14), label);
}

export function openReport({ reportedId, productId = null }) {
  sheet("Şikâyet et", (close) => {
    let reason = REASONS[0];
    const note = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: "İsterseniz kısaca anlatın (zorunlu değil)", "aria-label": "Açıklama" });
    const list = h("div", { class: "stack", role: "radiogroup", "aria-label": "Şikâyet nedeni" });
    const paint = () => list.replaceChildren(...REASONS.map((r) => h("button", {
      type: "button", role: "radio", "aria-checked": String(r === reason),
      class: `btn ${r === reason ? "btn-primary" : "btn-secondary"}`, onclick: () => { reason = r; paint(); },
    }, r)));
    paint();
    const send = h("button", { type: "button", class: "btn btn-primary", onclick: async () => {
      send.disabled = true;
      try {
        await reportUser({ reportedId, productId, reason, note: note.value.trim() || null });
        close();
        toast("İlettiniz, teşekkürler. Ekibimiz bakacak.");
      } catch { send.disabled = false; toast("Şu an iletilemedi, biraz sonra tekrar deneyin."); }
    } }, ...withIcon("flag", "Şikâyeti gönder"));
    return h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Şikâyetiniz yalnızca Femoria ekibine gider; karşı taraf kimin bildirdiğini görmez."),
      list, note, send);
  });
}
