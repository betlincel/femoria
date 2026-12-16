// Bakım modu: js/config.js → MAINTENANCE.on = true iken site yerine yalnız bu ekran görünür.
// Üst çubuk, alt menü, alt bilgi, Ayşe Abla düğmesi gizlenir; yönlendirici ve oturum açılışı hiç başlatılmaz.
import { h, emptyState } from "./ui.js";
import { MAINTENANCE, LEGAL } from "./config.js";

export function showMaintenance() {
  for (const id of ["site-header", "site-footer", "bottom-nav", "assistant-fab", "assistant-panel", "config-banner"]) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }
  document.title = "Bakımdayız — Femoria";
  const until = MAINTENANCE.until ? ` Tahmini dönüş: ${MAINTENANCE.until}.` : "";
  const app = document.getElementById("app");
  app.className = "app app-narrow";
  app.replaceChildren(emptyState("clock", "Kısa bir bakımdayız", MAINTENANCE.message + until,
    h("div", { class: "stack" },
      h("button", { class: "btn btn-primary", type: "button", onclick: () => location.reload() }, "Yeniden dene"),
      LEGAL.email ? h("a", { class: "btn btn-secondary", href: `mailto:${LEGAL.email}` }, "Bize yazın") : null)));
}
