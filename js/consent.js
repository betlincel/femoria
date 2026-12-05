// Aydınlatma metni onay kontrolü: giriş yapmış kullanıcı metni HİÇ onaylamadıysa
// (ör. onay kaydı tutulmadan önce açılmış eski hesap) bir kez kapatılamayan onay ekranı gösterilir.
// Bir kez "Okudum, anladım" diyen kullanıcıya — metin sonradan güncellense de — bir daha sorulmaz.
// Hangi sürümün ne zaman onaylandığı profiles.kvkk_version / kvkk_accepted_at'te kayıtlı kalır.
import { h, sheet, toast, setBusy } from "./ui.js";
import { state, updateProfile } from "./store.js";
import { KVKK_VERSION } from "./kvkk.js";
import { kvkkArticle } from "./views/aydinlatma.js";
import { track } from "./api.js";

let open = false;

export function ensureKvkkConsent() {
  const p = state.profile;
  if (!state.user || !p || p.kvkk_accepted_at || open) return;
  if (location.hash.startsWith("#/aydinlatma") || location.hash.startsWith("#/sifre-yenile")) return;
  open = true;

  const check = h("input", { type: "checkbox", id: "kvkk-reaccept", class: "consent-box" });
  const btn = h("button", { class: "btn btn-primary btn-xl", type: "button", disabled: true }, "Okudum, anladım");
  check.addEventListener("change", () => (btn.disabled = !check.checked));

  // Metin kendi kutusunda kaydırılır; onay kutusu ve düğme her zaman ekranda kalır (sticky alt alan)
  const close = sheet("Aydınlatma metni", h("div", { class: "consent-body" },
    h("p", { class: "muted consent-lead" }, "Devam etmeden önce kişisel verilerinizi nasıl koruduğumuzu okumanızı rica ederiz. Konum bilgisi için ayrıca izniniz istenir."),
    h("div", { class: "kvkk-scroll", tabindex: "0", role: "region", "aria-label": "Aydınlatma metni" }, kvkkArticle()),
    h("div", { class: "consent-actions" },
      h("label", { for: "kvkk-reaccept", class: "row consent-check" }, check,
        h("span", { class: "consent-check-text" }, "Aydınlatma metnini okudum ve anladım.")),
      btn,
    ),
  ), { dismissible: false, className: "consent-sheet" });

  btn.addEventListener("click", async () => {
    setBusy(btn, true);
    try {
      await updateProfile({ kvkk_version: KVKK_VERSION, kvkk_accepted_at: new Date().toISOString() });
      track("kvkk_accepted", { version: KVKK_VERSION });
      open = false;
      close();
    } catch {
      setBusy(btn, false);
      toast("Kaydedemedik, bir daha dener misiniz?");
    }
  });
}
