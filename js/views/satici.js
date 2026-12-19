// Satıcı paneli (#/satici): satışla ilgili her şey tek yerde. Hesabım sayfası yalnız buraya bağlanır.
// Bölümler: bu hafta özeti ve yapılacaklar, kazanç, hızlı bağlantılar, ürünlerim (Yayında / Yayına alınmayanlar / Satıldı).
import { paymentsEnabled } from "../config.js";
import { h, loading, formatPrice, icon } from "../ui.js";
import { state } from "../store.js";
import { myEarnings, myProducts, moderationNotes } from "../api.js";
import { productCard, pageTitle } from "../components.js";
import { requireAuth } from "../router.js";
import { needsPayout, payoutBadge, payoutBand } from "../payout-nudge.js";
import { sellerPanelTop, loadViews } from "../seller-panel.js";
import { row, group } from "../account-ui.js";

const STATUS = { satista: "Satışta", satildi: "Satıldı", taslak: "Taslak", incelemede: "İncelemede", reddedildi: "Reddedildi" };
const FILTERS = [
  ["yayinda", "Yayında", (it) => it.status === "satista"],
  ["alinmayan", "Yayına alınmayanlar", (it) => ["incelemede", "reddedildi", "taslak"].includes(it.status)],
  ["satildi", "Satıldı", (it) => it.status === "satildi"],
];

// Satıcının kendi ürün kartı: durum rozeti; incelemede / reddedilen ürünler "Satıldı" gibi görünmez
function sellerCard(it) {
  const review = it.status === "incelemede" || it.status === "reddedildi";
  const c = productCard(review ? { ...it, status: "satista" } : it);
  const meta = c.querySelector(".meta");
  const MOD = {
    incelemede: ["İncelemede", "bg-[#FFF4DC] text-[#8A5A00]"],
    satista: ["Yayında", "bg-[#EFF5F0] text-[#275633]"],
    reddedildi: ["Yayına alınamadı", "bg-[#FBEAEA] text-[#9A2E2E]"],
  }[it.status];
  meta.prepend(h("span", { class: `inline-flex w-fit items-center rounded-none px-2 py-1 text-xs font-bold ${MOD ? MOD[1] : "bg-surface text-muted"}`, "data-status": it.status }, MOD ? MOD[0] : STATUS[it.status] || it.status));
  if (it.status === "incelemede") meta.append(h("p", { class: "m-0 mt-1 text-xs leading-snug text-muted" }, "Genellikle birkaç dakika içinde sonuçlanır."));
  if (it.status === "reddedildi") meta.append(
    h("p", { class: "m-0 mt-1 text-xs leading-snug text-[#9A2E2E]", "data-mod-reason": it.id }, it.moderation_reason || "Ürün kurallara uygun görünmüyor."),
    h("a", { class: "mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-none bg-wine px-3 text-sm font-bold text-white", href: `#/sat?duzenle=${it.id}` }, "Düzenle ve tekrar gönder"));
  if (it.status === "taslak") meta.append(h("a", { class: "mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-none border border-wine px-3 text-sm font-bold text-wine", href: `#/sat?duzenle=${it.id}` }, "Taslağı tamamla"));
  if (it.status === "satista") {
    const vEl = h("div", { class: "m-0 mt-1 text-xs leading-snug text-muted", "data-views-7d": it.id, hidden: true });
    meta.append(vEl);
    loadViews().then((v) => { if (v) { vEl.textContent = `${v.perProduct.get(it.id) || 0} görüntülenme (7 gün)`; vEl.hidden = false; } });
  }
  if (review) c.classList.add("opacity-90");
  return c;
}

export default async function render(root, { query = {} } = {}) {
  if (!requireAuth("/satici")) return;
  const earningsEl = h("div", { class: "bg-white border border-line rounded-2xl p-4 md:p-5" }, loading());
  const listEl = h("div", { class: "space-y-3" }, loading());
  const chips = h("div", { class: "no-scrollbar flex gap-2 overflow-x-auto pb-1", role: "tablist", "aria-label": "Ürün durumu" });
  let items = [], filter = FILTERS.some(([k]) => k === query.sekme) ? query.sekme : null;

  const links = group("Satış",
    row("#/siparislerim?sekme=satislarim", "package", "Satışlarım", "Gelen siparişler ve kargo"),
    paymentsEnabled() ? row("#/kazanclarim", "receipt", "Kazançlarım / Hakediş", "Ne zaman yatar, sipariş sipariş") : null,
    paymentsEnabled() ? row("#/kuponlarim", "tag", "Kuponlarım", "İndirim kodları ve ilk sipariş indirimi") : null,
    paymentsEnabled() ? row("#/odeme-hesabi", "wallet", "Ödeme hesabım", state.profile?.payout_ready ? "Kartla ödeme alıyorsunuz" : needsPayout() ? null : "Online satış için", needsPayout() ? { badge: payoutBadge("Açın") } : {}) : null,
    row(`#/magaza/${state.user.id}`, "bag", "Mağazamı gör", "Alıcıların gördüğü sayfa"),
    row("#/sat", "plus", "Yeni ürün ekle", "Fotoğrafını çekin, gerisini birlikte hazırlarız"));

  root.append(h("div", { class: "tw-scope mx-auto w-full max-w-5xl space-y-5 pb-4" },
    pageTitle("Satıcı paneli", { back: "/profil" }),
    sellerPanelTop(),
    h("div", { class: "grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start" },
      h("section", { class: "min-w-0 max-w-full space-y-3" },
        h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Ürünlerim"),
        chips, listEl),
      h("div", { class: "space-y-5" }, earningsEl, links))));

  const count = (k) => items.filter(FILTERS.find(([f]) => f === k)[2]).length;
  const drawChips = () => chips.replaceChildren(...FILTERS.map(([k, label]) => {
    const n = count(k), on = filter === k;
    return h("button", {
      type: "button", role: "tab", "aria-selected": String(on), "data-filter": k,
      class: `inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-wine bg-wine text-white" : "border-line bg-white text-ink"}`,
      onclick: () => { filter = k; drawChips(); drawList(); },
    }, label, h("span", { class: `tabular-nums text-xs ${on ? "text-white/90" : n && k === "alinmayan" ? "font-bold text-[#8A5A00]" : "text-muted"}` }, String(n)));
  }));
  const drawList = () => {
    const pass = FILTERS.find(([k]) => k === filter)[2];
    const rows = items.filter(pass);
    if (!rows.length) {
      const msg = {
        yayinda: ["Yayında ürününüz yok", "İlk ürününüzü bugün çekin; gerisini birlikte hallederiz."],
        alinmayan: ["Yayına alınmayan ürününüz yok", "İncelemede, reddedilen ya da taslak ürünleriniz burada görünür."],
        satildi: ["Henüz satılan ürününüz yok", "Satılan ürünleriniz burada toplanır."],
      }[filter];
      listEl.replaceChildren(h("div", { class: "rounded-2xl border border-line bg-white p-6 text-center" },
        h("p", { class: "m-0 font-display text-lg text-ink" }, msg[0]), h("p", { class: "m-0 mt-1 text-sm text-muted" }, msg[1]),
        filter === "yayinda" ? h("a", { class: "mt-4 inline-grid min-h-12 place-items-center rounded-full bg-wine px-6 font-bold text-white", href: "#/sat" }, "Ürün ekle") : null));
      return;
    }
    listEl.replaceChildren(payoutBand() || h("span", { hidden: true }), h("div", { class: "pgrid lg:grid-cols-2" }, rows.map(sellerCard)));
    const rejectedIds = rows.filter((it) => it.status === "reddedildi").map((it) => it.id);
    if (rejectedIds.length) moderationNotes(rejectedIds).then((notes) => rejectedIds.forEach((id) => {
      const el = listEl.querySelector(`[data-mod-reason="${id}"]`);
      if (el && notes[id]?.moderation_reason) el.textContent = notes[id].moderation_reason;
    }));
  };

  myProducts().catch(() => []).then((rows) => {
    items = rows || [];
    if (!filter) filter = count("yayinda") ? "yayinda" : count("alinmayan") ? "alinmayan" : "yayinda";
    drawChips(); drawList();
  });

  myEarnings().then((e) => {
    earningsEl.replaceChildren(
      h("div", { class: "mb-3 flex items-center justify-between" }, h("h2", { class: "font-display text-lg text-ink" }, "Kazancım"), h("span", { class: "rounded-full bg-wine-soft px-2.5 py-1 text-xs font-semibold text-wine" }, "Emek Defteri")),
      h("div", { class: "grid grid-cols-2 gap-3" },
        h("div", { class: "rounded-xl bg-wine-soft/60 p-3" }, h("div", { class: "font-display text-2xl text-wine" }, String(e.items_sold ?? 0)), h("div", { class: "text-xs text-muted" }, "ürün sattınız")),
        h("div", { class: "rounded-xl bg-wine-soft/60 p-3" }, h("div", { class: "font-display text-2xl text-wine" }, formatPrice(e.total)), h("div", { class: "text-xs text-muted" }, "toplam kazanç"))),
      e.new_neighbors ? h("p", { class: "mt-3 flex items-center gap-1.5 text-xs text-muted" }, icon("users", 14), `Bu ay ${e.new_neighbors} yeni komşuya ulaştınız.`) : null);
  }).catch(() => earningsEl.replaceChildren(h("p", { class: "text-sm text-muted" }, "Kazanç bilgisi şu an yüklenemedi.")));
}
