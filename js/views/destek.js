// Destek ve iletişim: mağaza gereği herkese açık, giriş istemeyen sayfa.
import { h, icon, withIcon } from "../ui.js";
import { pageTitle } from "../components.js";
import { LEGAL } from "../config.js";

export default async function render(root) {
  document.title = "Destek ve iletişim — Femoria";
  const mail = LEGAL.email;
  const card = (iconName, title, text, action) => h("section", { class: "card stack" },
    h("h2", { class: "row", style: { margin: 0 } }, icon(iconName, 20), " ", title), h("p", { class: "muted", style: { margin: 0 } }, text), action || null);
  root.append(
    pageTitle("Destek ve iletişim", { back: true }),
    h("p", { class: "lead" }, "Takıldığınız bir yer mi var? Size en hızlı yardım edecek yolu seçin."),
    h("div", { class: "stack" },
      card("sparkles", "Ayşe Abla'ya sorun", "Sağ alttaki Ayşe Abla düğmesine dokunun; ne yapmak istediğinizi yazın ya da söyleyin, adım adım yönlendirsin."),
      card("book", "Kullanım rehberi", "Alışveriş, satış, ödeme ve güvenlik hakkında sık sorulan sorular.",
        h("a", { class: "btn btn-secondary", href: "#/rehber" }, "Rehbere git")),
      card("flag", "Bir sorun mu bildirmek istiyorsunuz?", "İlan ya da mağaza için ilan/mağaza sayfasındaki \"Şikâyet et\" bağlantısını, sohbet için sohbetteki kalkan simgesini kullanın. Siparişle ilgili sorun için Siparişlerim'de \"Sorun bildir\" düğmesi var; talep incelenene kadar ödeme satıcıya aktarılmaz."),
      card("mail", "E-posta", mail ? "Hesap, ödeme ve kişisel verilerinizle ilgili sorular için bize yazın." : "Destek e-posta adresi çok yakında burada olacak.",
        mail ? h("a", { class: "btn btn-secondary", href: `mailto:${mail}` }, ...withIcon("mail", mail)) : null),
      h("nav", { class: "legal-links", "aria-label": "Yasal metinler" },
        h("a", { href: "#/yasal/gizlilik" }, "Gizlilik politikası"), h("a", { href: "#/aydinlatma" }, "Aydınlatma metni (KVKK)"),
        h("a", { href: "#/yasal/kullanim-kosullari" }, "Kullanım koşulları"), h("a", { href: "#/yasal/iade-politikasi" }, "İade ve iptal"))));
}
