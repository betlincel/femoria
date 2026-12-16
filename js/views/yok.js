// 404: adres bulunamadı. Router, tanımsız "#/..." adreslerinde bu sayfayı açar.
import { h, emptyState } from "../ui.js";

export default async function render(root) {
  document.title = "Sayfa bulunamadı — Femoria";
  root.append(emptyState("search", "Aradığınız sayfa bulunamadı",
    "Adres yanlış yazılmış ya da bu sayfa kaldırılmış olabilir. Ana sayfaya dönüp oradan devam edebilirsiniz.",
    h("a", { class: "btn btn-primary", href: "#/" }, "Ana sayfaya dön")));
}
