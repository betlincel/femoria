// Satıcı paneli üst bölümü: "Bu hafta" özet kartları + "Yapılması gereken işler".
// Veri sellerWeekSummaryNet() ile (kupon indirimi düşülmüş ödenen tutar) satıcının kendi kayıtlarından gelir; uydurma sayı yok, veri alınamayan kart gizlenir.
import { h, icon, formatPrice } from "./ui.js";
import { state } from "./store.js";
import { sellerWeekSummaryNet, myViewStats, myProducts, photoUrl } from "./api.js";
import { journeyCard } from "./journey.js";
import { shareCard } from "./share-card.js";
import { inviteCard } from "./referral.js";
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


// ---------- Görüntülenme (ürün + gün toplamları; kişi bilgisi yok) ----------
const DAY_NAMES = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const istDay = (offset = 0) => {
  const t = new Date(Date.now() - offset * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
};
let viewsCache = null;
/** { days:[{day,views}] (eski→yeni, 7), cur, prev, perProduct: Map(id→7 gün toplamı) } ya da hiç veri yoksa null. */
export function loadViews() {
  if (viewsCache && Date.now() - viewsCache.at < 30000) return viewsCache.p;
  const p = myViewStats(14).then((rows) => {
    const by = new Map(), perProduct = new Map();
    const last7 = new Set(Array.from({ length: 7 }, (_, i) => istDay(i)));
    let prev = 0;
    for (const r of rows || []) {
      const v = Number(r.views) || 0, d = String(r.day).slice(0, 10);
      by.set(d, (by.get(d) || 0) + v);
      if (last7.has(d)) perProduct.set(r.product_id, (perProduct.get(r.product_id) || 0) + v);
      else prev += v;
    }
    const days = Array.from({ length: 7 }, (_, i) => { const day = istDay(6 - i); return { day, views: by.get(day) || 0 }; });
    const cur = days.reduce((t, d) => t + d.views, 0);
    return cur + prev > 0 ? { days, cur, prev, perProduct } : null;
  }).catch(() => null);
  viewsCache = { at: Date.now(), p };
  return p;
}

function trendText(cur, prev) {
  if (!prev) return { text: "geçen hafta veri yoktu", cls: "text-muted" };
  const pc = Math.round(((cur - prev) / prev) * 100);
  if (pc === 0) return { text: "geçen haftayla aynı", cls: "text-muted" };
  return pc > 0 ? { text: `▲ %${pc} geçen haftaya göre`, cls: "text-[#275633]" } : { text: `▼ %${Math.abs(pc)} geçen haftaya göre`, cls: "text-[#8A5A00]" };
}

const SVGNS = "http://www.w3.org/2000/svg";
function barChart(days) {
  const W = 224, H = 64, gap = 8, bw = (W - gap * 6) / 7;
  const max = Math.max(1, ...days.map((d) => d.views));
  const alt = `Son 7 günde günlük görüntülenme: ${days.map((d) => `${DAY_NAMES[new Date(`${d.day}T12:00:00Z`).getUTCDay()]} ${d.views}`).join(", ")}.`;
  const svg = document.createElementNS(SVGNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", alt);
  svg.setAttribute("class", "block h-16 w-full max-w-md text-wine");
  svg.setAttribute("preserveAspectRatio", "none");
  days.forEach((d, i) => {
    const bh = d.views ? Math.max(3, Math.round((d.views / max) * (H - 2))) : 2;
    const r = document.createElementNS(SVGNS, "rect");
    r.setAttribute("x", String(i * (bw + gap)));
    r.setAttribute("y", String(H - bh));
    r.setAttribute("width", String(bw));
    r.setAttribute("height", String(bh));
    r.setAttribute("fill", "currentColor");
    r.setAttribute("opacity", d.views ? "1" : "0.25");
    svg.append(r);
  });
  const labels = h("div", { class: "mt-1 grid grid-cols-7 gap-2 text-center text-xs text-muted", "aria-hidden": "true" },
    ...days.map((d) => h("span", {}, DAY_NAMES[new Date(`${d.day}T12:00:00Z`).getUTCDay()])));
  return h("div", { class: "min-w-0" }, svg, labels);
}

function viewsSection(v) {
  const t = trendText(v.cur, v.prev);
  return h("section", { class: "space-y-2", "data-views": "" },
    h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Görüntülenme"),
    h("div", { class: `${BOX} grid gap-4 p-3.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-end` },
      h("div", { class: "min-w-0" },
        h("div", { class: "text-sm leading-snug text-muted" }, "Bu hafta görüntülenme"),
        h("div", { class: "text-2xl font-bold tabular-nums leading-tight text-wine", "data-views-total": "" }, String(v.cur)),
        h("div", { class: `text-xs leading-snug ${t.cls}` }, t.text)),
      barChart(v.days)));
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
  if (s.toShip > 0) todos.push(todoRow("#/siparislerim?sekme=satislarim", "package", `${s.toShip} sipariş kargolanmayı bekliyor`, "Paketi hazırlayıp \"Paketi hazırladım\" deyin; gönderi kodunu Femoria hazırlar."));
  if (s.unread > 0) todos.push(todoRow("#/mesajlar", "message", `${s.unread} cevaplanmamış mesaj`, "Alıcılar cevabınızı bekliyor."));
  if (s.rejected > 0) todos.push(todoRow("#/satici?sekme=alinmayan", "alert", `${s.rejected} ürün yayına alınamadı`, "Aşağıdaki listeden düzenleyip tekrar gönderin."));

  return h("div", { class: "space-y-4", "data-seller-panel": "" },
    h("section", { class: "space-y-2" },
      h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Bu hafta"),
      empty
        ? h("p", { class: `${BOX} m-0 p-4 text-base text-muted` }, "Henüz veri yok. İlk siparişiniz geldiğinde burada görürsünüz.")
        : h("div", { class: "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" }, ...cards)),
    s.views ? viewsSection(s.views) : null,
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
      h("span", { class: "shrink-0 text-wine" }, icon("chevron-right", 20))),
    h("section", { class: "space-y-2" },
      h("div", { class: `${BOX} overflow-hidden` }, todoRow("#/kuponlarim", "tag", "Kuponlarım", "İndirim kodu ya da \"yeni müşteriye %10\" oluşturun."))));
}

/** Panelin en üstüne konacak öğe; veri sonradan dolar. Giriş yoksa null. */
export function sellerPanelTop() {
  if (!state.user) return null;
  const wrap = h("div", { class: "space-y-4" });
  const journeySlot = h("div", { class: "empty:hidden" });
  const box = h("div", { class: "tw-scope" });
  const shareSlot = h("div", { class: "empty:hidden" });
  const inviteSlot = h("div", { class: "empty:hidden" });
  wrap.append(journeySlot, box, shareSlot, inviteSlot);

  // İlk satıcı yolculuğu + paylaşım kartı: ürün sayısı ve ilk fotoğraf gerçek ürünlerden gelir
  let productCount = null;
  const paintJourney = () => {
    const c = journeyCard({ productCount });
    if (c) journeySlot.replaceChildren(c); else journeySlot.replaceChildren();
  };
  paintJourney();
  const onShared = () => { if (!wrap.isConnected) return document.removeEventListener("femoria:journey", onShared); paintJourney(); };
  document.addEventListener("femoria:journey", onShared);
  const invite = inviteCard();
  if (invite) inviteSlot.replaceChildren(invite);
  myProducts().then((items) => {
    productCount = (items || []).length;
    paintJourney();
    if (!productCount) return;
    const live = items.find((it) => it.status === "satista" && it.photos?.length) || items.find((it) => it.photos?.length);
    shareSlot.replaceChildren(shareCard({ kind: "store", id: state.user.id, name: state.profile?.full_name || "Tezgâhım", photoUrl: live ? photoUrl(live.photos[0]) : null }));
  }).catch(() => {});

  // Önce yalnız ödeme işi (veri beklemeden), sonra gerçek veriyle yenilenir.
  box.append(build({}));
  Promise.all([sellerWeekSummaryNet(COMMISSION_RATE), loadViews()]).then(([s, views]) => box.replaceChildren(build({ ...s, views }))).catch(() => {
    loadViews().then((views) => { if (views) box.replaceChildren(build({ views })); });
  });
  return wrap;
}
