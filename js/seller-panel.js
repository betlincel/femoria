// Satıcı paneli üst bölümü: "Bu hafta" özet kartları + "Yapılması gereken işler".
// Veri sellerWeekSummary() ile satıcının kendi kayıtlarından gelir; uydurma sayı yok, veri alınamayan kart gizlenir.
import { h, icon, formatPrice } from "./ui.js";
import { state } from "./store.js";
import { sellerWeekSummary } from "./api.js";
import { COMMISSION_RATE } from "./config.js";
import { needsPayout } from "./payout-nudge.js";

const BOX = "rounded-none border border-line bg-white";

function statCard(label, value, sub, tone) {
  const color = tone === "ok" ? "text-[#275633]" : tone === "warn" ? "text-[#8A5A00]" : "text-wine";
  return h("div", { class: `${BOX} flex min-h-[96px] min-w-0 flex-col justify-between gap-1 p-3.5`, "data-stat": label },
    h("div", { class: "text-sm leading-snug text-muted" }, label),
    h("div", { class: `text-2xl font-bold tabular-nums leading-tight ${color}` }, value),
    sub ? h("div", { class: "text-xs leading-snug text-muted" }, sub) : null);
}

function todoRow(href, ico, title, sub, tone) {
  const warn = tone === "warn";
  return h("a", { href, class: `flex min-h-14 items-center gap-3 rounded-none border-t border-line px-4 py-2.5 first:border-t-0 active:bg-wine-soft hover:bg-wine-soft/60 ${warn ? "bg-wine-soft/50" : ""}`, "data-todo": "" },
    h("span", { class: "shrink-0 text-wine" }, icon(ico, 24)),
    h("span", { class: "min-w-0 flex-1" },
      h("strong", { class: "block text-base leading-snug text-ink" }, title),
      sub ? h("span", { class: "block text-sm leading-snug text-muted" }, sub) : null),
    h("span", { class: "shrink-0 text-wine" }, icon("chevron-right", 20)));
}

function build(s) {
  const cards = [];
  if (s.newOrders != null) cards.push(statCard("Yeni sipariş", String(s.newOrders), "son 7 günde"));
  if (s.toShip != null) cards.push(statCard("Kargolanacak", String(s.toShip), s.toShip ? "bir an önce gönderin" : "bekleyen yok", s.toShip ? "warn" : ""));
  if (s.earnedWeek != null) cards.push(statCard("Bu hafta kazanç", formatPrice(s.earnedWeek), `komisyon düşülmüş net tutar`, "ok"));
  if (s.pendingPayout != null && s.pendingPayout > 0) cards.push(statCard("Bekleyen ödeme", formatPrice(s.pendingPayout), "alıcı onaylayınca hesabınıza geçer"));
  if (s.live != null) cards.push(statCard("Yayındaki ürün", String(s.live), s.inReview ? `${s.inReview} ürün incelemede` : null));
  const empty = !cards.length || (!(s.newOrders || s.toShip || s.earnedWeek || s.pendingPayout || s.live));

  const todos = [];
  if (needsPayout()) todos.push(todoRow("#/odeme-hesabi", "wallet", "Ödeme hesabınızı bağlayın", "Alıcılar kartla ödeme yapabilsin.", "warn"));
  if (s.toShip > 0) todos.push(todoRow("#/siparislerim?sekme=satislarim", "package", `${s.toShip} sipariş kargolanmayı bekliyor`, "Kargo bilgisini girin."));
  if (s.unread > 0) todos.push(todoRow("#/mesajlar", "message", `${s.unread} cevaplanmamış mesaj`, "Alıcılar cevabınızı bekliyor."));
  if (s.rejected > 0) todos.push(todoRow("#/profil", "alert", `${s.rejected} ürün yayına alınamadı`, "Aşağıdaki listeden düzenleyip tekrar gönderin."));

  return h("div", { class: "space-y-4", "data-seller-panel": "" },
    h("section", { class: "space-y-2" },
      h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Bu hafta"),
      empty
        ? h("p", { class: `${BOX} m-0 p-4 text-base text-muted` }, "Henüz veri yok. İlk siparişiniz geldiğinde burada görürsünüz.")
        : h("div", { class: "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" }, ...cards)),
    h("section", { class: "space-y-2" },
      h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Yapılması gereken işler"),
      todos.length
        ? h("div", { class: `${BOX} overflow-hidden` }, ...todos)
        : h("p", { class: `${BOX} m-0 flex min-h-14 items-center gap-2 px-4 text-base text-muted` }, h("span", { class: "text-[#275633]" }, icon("check", 20)), "Şu an yapmanız gereken bir iş yok.")),
    h("a", { href: "#/kazanclarim", "data-earnings-link": "", class: `${BOX} flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-wine-soft/60 active:bg-wine-soft` },
      h("span", { class: "shrink-0 text-wine" }, icon("receipt", 24)),
      h("span", { class: "min-w-0 flex-1" },
        h("strong", { class: "block text-base leading-snug text-ink" }, "Kazançlarım / Hakediş"),
        h("span", { class: "block text-sm leading-snug text-muted" }, "Paranız ne zaman yatar, sipariş sipariş görün")),
      h("span", { class: "shrink-0 text-wine" }, icon("chevron-right", 20))));
}

/** Panelin en üstüne konacak öğe; veri sonradan dolar. Giriş yoksa null. */
export function sellerPanelTop() {
  if (!state.user) return null;
  const box = h("div", { class: "tw-scope" });
  // Önce yalnız ödeme işi (veri beklemeden), sonra gerçek veriyle yenilenir.
  box.append(build({}));
  sellerWeekSummary(COMMISSION_RATE).then((s) => box.replaceChildren(build(s))).catch(() => {});
  return box;
}
