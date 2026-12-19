// Ödeme hesabım — satıcının online ödeme alabilmesi için iyzico'ya "alt üye işyeri" kaydı.
// T.C. kimlik numarası ve IBAN yalnızca iyzico'ya iletilir; Femoria saklamaz (IBAN'ın son 4 hanesi hariç).
import { h, loading, toast, icon, withIcon } from "../ui.js";
import { state } from "../store.js";
import { myPayoutAccount, setupPayout, recordConsent } from "../api.js";
import { LEGAL_VERSION } from "../legal.js";
import { breadcrumb } from "../components.js";
import { navigate, requireAuth } from "../router.js";
import { COMMISSION_RATE, paymentsEnabled } from "../config.js";

// Sunucudaki zamanlayıcıyla aynı süreler (siparislerim.js: SHIP_DAYS, CONFIRM_DAYS)
const SHIP_DAYS = 5, CONFIRM_DAYS = 7;
const pct = Math.round(COMMISSION_RATE * 100);

// Sunucudan Türkçe bir açıklama geldiyse onu, teknik / yabancı bir hata geldiyse sade bir cümle göster
function friendly(e) {
  const m = String(e?.message || "").trim();
  if (!m || /non-2xx|edge function|failed to fetch|network|load failed|iyzico|jwt|undefined|\[object|status code|timeout/i.test(m) || !/[a-zçğıöşü]/i.test(m))
    return "Ödeme hesabınız şu an kaydedilemedi. Bilgilerinizi kontrol edip biraz sonra tekrar deneyin.";
  return m;
}

export default async function render(root) {
  if (!requireAuth("/odeme-hesabi")) return;
  if (!paymentsEnabled()) { toast("Ödeme hesabı şimdilik gerekmiyor. Ürünlerinizi doğrudan yayınlayabilirsiniz."); return navigate("/sat"); }
  root.className = "app app-wide";
  root.append(h("div", { class: "tw-scope hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Satıcı paneli", "#/satici"], ["Ödeme hesabım"])),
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

  const sellerOk = h("input", { type: "checkbox", id: "pa-sozlesme", class: "w-6 h-6 mt-0 accent-wine shrink-0", "aria-required": "true" });
  const form = h("form", { class: "rounded-2xl border border-line bg-white p-4 sm:p-6 flex flex-col gap-4", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    err.hidden = true;
    const missing = [[f.name.trim() && f.surname.trim(), "Adınızı ve soyadınızı yazın."], [f.gsm.trim(), "Cep telefonu numaranızı yazın."], [f.address.trim(), "Adresinizi yazın."], [f.iban.trim(), "IBAN'ınızı yazın."], [f.identityNumber.trim(), "T.C. kimlik numaranızı yazın."]].find(([ok]) => !ok);
    if (missing) { err.textContent = missing[1]; err.hidden = false; return; }
    if (!sellerOk.checked) { err.textContent = "Devam etmek için satıcı sözleşmesini onaylayın."; err.hidden = false; return; }
    btn.disabled = true;
    btn.replaceChildren("iyzico'ya kaydediliyor…");
    try {
      const r = await setupPayout({ ...f });
      recordConsent("satici_sozlesmesi", LEGAL_VERSION); // onay kaydı; başarısızlık işlemi engellemez
      state.profile && (state.profile.payout_ready = true);
      toast(`Ödeme hesabınız hazır. IBAN ••••${r.iban_last4}`);
      const next = new URLSearchParams((location.hash.split("?")[1] || "")).get("next");
      if (next && /^\/[a-z0-9\-/]*$/i.test(next) && !next.startsWith("//")) return navigate(next);
      draw({ contact_name: `${f.name} ${f.surname}`, iban_last4: r.iban_last4 });
    } catch (e2) {
      err.textContent = friendly(e2);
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
    h("label", { class: "flex items-start gap-3 p-3.5 min-h-[48px] rounded-xl bg-surface border border-line cursor-pointer text-sm text-ink/90 leading-snug [&_a]:text-wine [&_a]:underline", for: "pa-sozlesme" }, sellerOk,
      h("span", {}, h("a", { href: "#/yasal/satici-sozlesmesi", target: "_blank", rel: "noopener" }, "Satıcı sözleşmesini"), ", ", h("a", { href: "#/yasal/komisyon", target: "_blank", rel: "noopener" }, "komisyon bilgisini"), " ve ", h("a", { href: "#/yasal/yasakli-urunler", target: "_blank", rel: "noopener" }, "yasaklı ürünler politikasını"), " okudum, kabul ediyorum.")),
    err, btn,
    h("div", { class: "flex flex-col gap-2.5 text-sm text-muted bg-surface p-4 rounded-xl" },
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 16)), "T.C. kimlik numaranız ve IBAN'ınız yalnızca iyzico'ya iletilir; Femoria bunları saklamaz."),
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("lock", 16)), "Satış ödemesi, alıcı ürünü teslim aldığını onaylayınca iyzico tarafından IBAN'ınıza gönderilir.")),
  );

  const li = (ic, t) => h("li", { class: "flex items-start gap-2.5" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon(ic, 18)), h("span", {}, t));
  const summary = () => h("div", { class: "rounded-2xl bg-wine-soft border border-line p-4 sm:p-6 flex flex-col gap-4" },
    h("h2", { class: "font-display text-xl font-semibold text-ink m-0 flex items-center gap-2" }, h("span", { class: "text-wine" }, icon("wallet", 22)), "Kartla satış için kısa özet"),
    h("p", { class: "text-sm text-ink/80 leading-relaxed m-0" }, "Hesabınızı bir kez açarsınız; alıcılar ürünlerinizi doğrudan kartla satın alır, ödeme siparişle birlikte güvenceye alınır."),
    h("div", {}, h("h3", { class: "text-sm font-semibold text-ink m-0 mb-2" }, "Ne gerekir?"),
      h("ul", { class: "list-none p-0 m-0 flex flex-col gap-2 text-sm text-ink/90 leading-snug" },
        li("user", "Ad, soyad, cep telefonu ve adres"),
        li("wallet", "Kendi adınıza kayıtlı bir IBAN"),
        li("shield-check", "T.C. kimlik numarası (iyzico yasal olarak kimliği doğrular)"),
        li("message", "Onaylanmış e-posta adresi"))),
    h("div", {}, h("h3", { class: "text-sm font-semibold text-ink m-0 mb-2" }, "Para ne zaman geçer?"),
      h("ul", { class: "list-none p-0 m-0 flex flex-col gap-2 text-sm text-ink/90 leading-snug" },
        li("package", `Sipariş ödenince ürünü ${SHIP_DAYS} gün içinde göndermeniz gerekir.`),
        li("check", `Alıcı teslim aldığını onaylayınca para iyzico tarafından IBAN'ınıza aktarılır; onaylamazsa kargoya verdikten ${CONFIRM_DAYS} gün sonra kendiliğinden onaylanır.`),
        li("receipt", `Her online satıştan %${pct} hizmet bedeli düşülür; elden satışlarda kesinti yoktur.`))));

  function draw(acc) {
    body.replaceChildren(h("div", { class: "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,680px)_minmax(0,380px)] lg:items-start lg:gap-10" },
      h("div", { class: "lg:order-2 lg:sticky lg:top-36" }, acc ? h("div", { class: "notice ok m-0" }, icon("check", 20), h("span", {}, h("strong", {}, "Online ödeme alabiliyorsunuz. "),
        `${acc.contact_name || ""} · IBAN ••••${acc.iban_last4 || ""}. Bilgileriniz değiştiyse aşağıdan güncelleyin.`))
        : summary(),
      acc ? h("p", { class: "mt-3 text-sm leading-relaxed text-muted m-0" }, `Para, alıcı teslimi onaylayınca iyzico tarafından IBAN'ınıza aktarılır; onaylamazsa kargoya verdikten ${CONFIRM_DAYS} gün sonra kendiliğinden onaylanır.`) : null),
      h("div", { class: "lg:order-1 min-w-0" }, form)));
  }
  draw(account);
}
