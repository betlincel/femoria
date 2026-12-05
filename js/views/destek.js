// Destek ve iletişim: mağaza gereği herkese açık, giriş istemeyen sayfa.
import { h, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { LEGAL } from "../config.js";

export default async function render(root) {
  document.title = "Destek ve iletişim — Femoria";
  const mail = LEGAL.email;
  const btn = "mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-wine px-5 text-[15px] font-bold text-wine active:bg-wine-soft";
  const card = (id, ico, title, text, action) => h("section", { class: "rounded-2xl border border-line bg-white p-4", id },
    h("div", { class: "flex items-center gap-3" },
      h("span", { class: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-wine-soft text-wine" }, icon(ico, 22)),
      h("h2", { class: "text-[17px] font-bold leading-snug text-ink" }, title)),
    h("p", { class: "mt-2.5 text-[15px] leading-relaxed text-muted" }, text), action || null);
  const link = "flex min-h-14 items-center gap-3 border-t border-line px-4 text-[15px] font-semibold text-ink first:border-t-0 active:bg-wine-soft";
  root.append(
    pageTitle("Destek ve iletişim", { back: true }),
    h("div", { class: "tw-scope mx-auto grid max-w-xl gap-3 pb-6" },
      h("p", { class: "mb-1 text-base leading-relaxed text-muted" }, "Takıldığınız bir yer mi var? Size en hızlı yardım edecek yolu seçin."),
      card("ayse", "sparkles", "Ayşe Abla'ya sorun", "Sağ alttaki Ayşe Abla düğmesine dokunun; ne yapmak istediğinizi yazın ya da söyleyin, adım adım yönlendirsin."),
      card("rehber", "book", "Kullanım rehberi", "Alışveriş, satış, ödeme ve güvenlik hakkında sık sorulan sorular.",
        h("a", { class: btn, href: "#/rehber" }, "Rehbere git", icon("chevron-right", 18))),
      card("sorun", "flag", "Bir sorun mu bildirmek istiyorsunuz?", "İlan ya da mağaza için ilan/mağaza sayfasındaki “Şikâyet et” bağlantısını, sohbet için sohbetteki kalkan simgesini kullanın. Siparişle ilgili sorun için Siparişlerim'de “Sorun bildir” düğmesi var; talep incelenene kadar ödeme satıcıya aktarılmaz."),
      card("eposta", "mail", "E-posta", mail ? "Hesap, ödeme ve kişisel verilerinizle ilgili sorular için bize yazın." : "Destek e-posta adresi çok yakında burada olacak.",
        mail ? h("a", { class: btn, href: `mailto:${mail}` }, icon("mail", 20), h("span", { class: "min-w-0 truncate" }, mail)) : null),
      h("nav", { class: "mt-3", "aria-label": "Yasal metinler" },
        h("div", { class: "mb-2 px-1 text-[13px] font-bold uppercase tracking-wide text-muted" }, "Yasal metinler"),
        h("div", { class: "overflow-hidden rounded-2xl border border-line bg-white" },
          [["#/yasal/gizlilik", "Gizlilik politikası"], ["#/aydinlatma", "Aydınlatma metni (KVKK)"], ["#/yasal/kullanim-kosullari", "Kullanım koşulları"], ["#/yasal/iade-politikasi", "İade ve iptal"]]
            .map(([href, t]) => h("a", { href, class: link }, h("span", { class: "flex-1" }, t), icon("chevron-right", 18)))))));
}
