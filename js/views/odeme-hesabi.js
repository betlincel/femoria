// Ödeme hesabım — satıcının online ödeme alabilmesi için iyzico'ya "alt üye işyeri" kaydı.
// T.C. kimlik numarası ve IBAN yalnızca iyzico'ya iletilir; Femoria saklamaz (IBAN'ın son 4 hanesi hariç).
import { h, loading, toast, icon, withIcon } from "../ui.js";
import { state } from "../store.js";
import { myPayoutAccount, setupPayout } from "../api.js";
import { breadcrumb } from "../components.js";
import { requireAuth } from "../router.js";

export default async function render(root) {
  if (!requireAuth("/odeme-hesabi")) return;
  root.className = "app app-wide";
  root.append(h("div", { class: "tw-scope hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Profilim", "#/profil"], ["Ödeme hesabım"])),
    h("h1", { class: "tw-scope font-display text-2xl sm:text-3xl font-semibold text-ink mb-3" }, "Ödeme hesabım"));
  const body = h("div", { class: "tw-scope pb-6 md:mx-auto md:max-w-2xl lg:mx-0 lg:max-w-none" }, loading());
  root.append(body);
  const account = await myPayoutAccount().catch(() => null);

  const name = (state.profile?.full_name || "").trim().split(/\s+/);
  const f = { name: name.slice(0, -1).join(" ") || name[0] || "", surname: name.length > 1 ? name.at(-1) : "", gsm: "", address: "", iban: "", identityNumber: "" };
  const FLD = "w-full min-h-[52px] px-4 rounded-xl border border-line bg-white text-base text-ink focus:outline-none focus:border-wine";
  const field = (id, label, key, attrs = {}, hint) => h("div", {},
    h("label", { for: id, class: "block text-sm font-medium text-ink mb-1.5" }, label),
    h(attrs.rows ? "textarea" : "input", { class: attrs.rows ? `${FLD} py-3` : FLD, id, ...(attrs.rows ? {} : { value: f[key] }), oninput: (e) => (f[key] = e.target.value), ...attrs }, attrs.rows ? f[key] : null),
    hint ? h("p", { class: "mt-1.5 text-sm text-muted m-0" }, hint) : null);

  const err = h("p", { class: "text-sm font-medium text-[#9A2E2E] bg-[#FDF0F0] p-3 rounded-xl m-0", hidden: true, role: "alert" });
  const btn = h("button", { type: "submit", class: "w-full min-h-[54px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60" }, ...withIcon("lock", account ? "Bilgilerimi güncelle" : "Ödeme hesabımı bağla"));

  const form = h("form", { class: "rounded-2xl border border-line bg-white p-4 sm:p-6 flex flex-col gap-4", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    err.hidden = true;
    btn.disabled = true;
    btn.replaceChildren("iyzico'ya kaydediliyor…");
    try {
      const r = await setupPayout({ ...f });
      state.profile && (state.profile.payout_ready = true);
      toast(`Ödeme hesabınız hazır. IBAN ••••${r.iban_last4}`);
      draw({ contact_name: `${f.name} ${f.surname}`, iban_last4: r.iban_last4 });
    } catch (e2) {
      err.textContent = e2.message || "Kaydedilemedi.";
      err.hidden = false;
      btn.disabled = false;
      btn.replaceChildren(...withIcon("lock", account ? "Bilgilerimi güncelle" : "Ödeme hesabımı bağla"));
    }
  } },
    h("div", { class: "grid grid-cols-2 gap-3" }, field("pa-name", "Ad", "name", { autocomplete: "given-name" }), field("pa-surname", "Soyad", "surname", { autocomplete: "family-name" })),
    field("pa-gsm", "Cep telefonu", "gsm", { type: "tel", inputmode: "tel", placeholder: "05xx xxx xx xx", autocomplete: "tel" }),
    field("pa-addr", "Adres", "address", { rows: 2, placeholder: "Mahalle, sokak, kapı no, ilçe / il" }),
    field("pa-iban", "IBAN", "iban", { placeholder: "TR00 0000 0000 0000 0000 0000 00", autocomplete: "off", spellcheck: "false" }, "Hesap sizin adınıza olmalı."),
    field("pa-tc", "T.C. kimlik numarası", "identityNumber", { inputmode: "numeric", maxlength: 11, autocomplete: "off" }, "iyzico, yasal zorunluluk gereği satıcının kimliğini doğrular."),
    err, btn,
    h("div", { class: "flex flex-col gap-2.5 text-sm text-muted bg-surface p-4 rounded-xl" },
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 16)), "T.C. kimlik numaranız ve IBAN'ınız yalnızca iyzico'ya iletilir; Femoria bunları saklamaz."),
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("lock", 16)), "Satış ödemesi, alıcı ürünü teslim aldığını onaylayınca iyzico tarafından IBAN'ınıza gönderilir.")),
  );

  function draw(acc) {
    body.replaceChildren(h("div", { class: "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,680px)_minmax(0,380px)] lg:items-start lg:gap-10" },
      h("div", { class: "lg:order-2 lg:sticky lg:top-36" }, acc ? h("div", { class: "notice ok m-0" }, icon("check", 20), h("span", {}, h("strong", {}, "Online ödeme alabiliyorsunuz. "),
        `${acc.contact_name || ""} · IBAN ••••${acc.iban_last4 || ""}. Bilgileriniz değiştiyse aşağıdan güncelleyin.`))
        : h("div", { class: "rounded-2xl bg-wine-soft border border-line p-4 sm:p-6 flex flex-col gap-2" },
          h("h2", { class: "font-display text-xl font-semibold text-ink m-0 flex items-center gap-2" }, h("span", { class: "text-wine" }, icon("wallet", 22)), "Online ödeme almak için hesabını bağla"),
          h("p", { class: "text-sm text-ink/80 leading-relaxed m-0" },
            "Alıcılar ürününüzü kartla öder. Para iyzico güvencesinde bekler; alıcı ürünü teslim aldığını onaylayınca hizmet bedeli düşülerek IBAN'ınıza geçer."))),
      h("div", { class: "lg:order-1 min-w-0" }, form)));
  }
  draw(account);
}
