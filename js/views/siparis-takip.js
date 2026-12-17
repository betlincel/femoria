// Sipariş takibi (#/siparis/:id): zaman çizelgesi, kargo bilgisi (kopyala + firma takip bağlantısı), "Teslim aldım", sorun bildirme.
// Yalnız siparişin alıcısı ve satıcısı görür (RLS). Teslimat adresi bu sayfada gösterilmez.
import { reportError } from "../errors.js";
import { h, loading, toast, icon, withIcon, formatPrice, ask } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state } from "../store.js";
import { orderForTracking, confirmOrder, cancelPaidOrder, photoUrl, track } from "../api.js";
import { breadcrumb, emptyBlock, PILL_PRIMARY, PILL_SECONDARY } from "../components.js";
import { requireAuth } from "../router.js";
import { trackingUrl } from "../shipping.js";
import { starLine, dateTr } from "../reviews.js";

const dateTime = (d) => (d ? new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "");

/** Mevcut alanlardan zaman çizelgesi. Her adım: { label, date, sub, done } ; ilk bitmemiş adım "şu an". */
export function buildTimeline(o) {
  const paidFlow = o.payment_status === "odendi" || o.payment_status === "iade";
  const cancelled = o.status === "iptal";
  const delivered = o.status === "teslim_edildi";
  const shipped = o.shipping_status === "kargoda" || o.shipping_status === "teslim_edildi" || delivered;
  const steps = [{ label: "Sipariş alındı", date: o.created_at, done: true }];
  if (paidFlow || o.payment_status === "bekliyor") steps.push({ label: "Ödeme alındı", date: o.paid_at, done: paidFlow, sub: "Ödeme, teslim onayına kadar iyzico güvencesinde bekler." });
  steps.push({ label: "Hazırlanıyor", date: null, done: shipped || delivered, sub: o.delivery === "kargo" ? "Satıcı ürünü kargoya hazırlıyor." : "Satıcı ürünü teslime hazırlıyor." });
  steps.push({ label: o.delivery === "kargo" ? "Kargoda" : "Teslime hazır", date: o.shipped_at, done: shipped });
  steps.push({ label: "Teslim edildi", date: o.delivered_at, done: delivered,
    sub: delivered && o.confirmed_at ? (o.auto_confirmed ? "Süre dolduğu için kendiliğinden onaylandı." : "Alıcı teslim aldığını onayladı.") : null });
  if (cancelled) {
    const idx = steps.findIndex((s) => !s.done);
    if (idx >= 0) steps.splice(idx);
    steps.push({ label: o.payment_status === "iade" ? "İptal edildi · ödeme iade edildi" : "İptal edildi", date: null, done: true, bad: true });
  }
  return steps;
}

export default async function render(root, { params: [id] }) {
  if (!requireAuth(`/siparis/${id}`)) return;
  root.append(loading());
  let o = null, failed = false;
  try { o = await orderForTracking(id); } catch (e) { failed = true; console.error("[Sipariş takibi]", e); reportError(e, { ctx: "siparis-takip" }); }
  root.replaceChildren();
  const shell = (...c) => h("div", { class: "tw-scope no-fab max-w-xl mx-auto px-4 sm:px-6 py-4 sm:py-8 pb-32 md:pb-8 w-full space-y-4" },
    h("div", { class: "hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Siparişlerim", "#/siparislerim"], ["Sipariş takibi"])), ...c);
  if (failed || !o || ![o.buyer_id, o.seller_id].includes(state.user?.id)) {
    root.append(shell(h("div", { class: "border border-line bg-surface p-6" }, failed
      ? emptyBlock("alert", "Sipariş açılamadı", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: PILL_PRIMARY, onclick: () => { root.replaceChildren(); render(root, { params: [id] }); } }, "Yeniden dene"))
      : emptyBlock("package", "Bu siparişi bulamadık", "Yalnızca alıcı ve satıcı sipariş takibini görebilir.", h("a", { class: PILL_PRIMARY, href: "#/siparislerim" }, "Siparişlerim")))));
    return;
  }
  const asSeller = o.seller_id === state.user.id;
  const title = o.item_title || o.products?.title || o.conversations?.product_title || "Ürün";
  const photo = o.products?.photos?.[0];
  const steps = buildTimeline(o);
  const cur = steps.findIndex((s) => !s.done);

  const timeline = h("ol", { class: "m-0 list-none p-0", "aria-label": "Sipariş adımları" }, steps.map((s, i) => {
    const now = i === cur, last = i === steps.length - 1;
    const dot = s.bad ? "border-[#9A2E2E] bg-[#9A2E2E] text-white" : s.done ? "border-wine bg-wine text-white" : now ? "border-wine bg-white text-wine" : "border-line bg-white text-transparent";
    return h("li", { class: "relative flex gap-3 pb-5 last:pb-0", "aria-current": now ? "step" : null },
      last ? null : h("span", { class: `absolute left-[11px] top-6 bottom-0 w-0.5 ${s.done && !now ? (s.bad ? "bg-[#9A2E2E]" : "bg-wine") : "bg-line"}`, "aria-hidden": "true" }),
      h("span", { class: `relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${dot}` },
        s.done ? icon(s.bad ? "x" : "check", 13) : now ? h("span", { class: "h-2.5 w-2.5 rounded-full bg-wine" }) : null),
      h("div", { class: "min-w-0 flex-1" },
        h("div", { class: `text-[15px] leading-snug ${s.done || now ? "font-semibold text-ink" : "text-muted"}` }, s.label,
          now ? h("span", { class: "sr-only" }, " (şu anki adım)") : null),
        s.date ? h("div", { class: "text-sm text-muted" }, dateTime(s.date)) : null,
        s.sub && (s.done || now) ? h("div", { class: "text-sm text-muted" }, s.sub) : null));
  }));

  // Kargo bilgisi
  const url = trackingUrl(o.cargo_company, o.tracking_no);
  const cargo = o.tracking_no ? h("section", { class: "space-y-2.5 border border-line bg-white p-4", "aria-label": "Kargo bilgisi" },
    h("div", { class: "flex items-center gap-2.5 text-sm" }, h("span", { class: "text-wine" }, icon("truck", 18)),
      h("div", { class: "min-w-0 leading-tight" }, h("div", { class: "text-muted" }, o.cargo_company || "Kargo"), h("strong", { class: "break-all text-base text-ink" }, o.tracking_no))),
    h("div", { class: "grid grid-cols-1 gap-2 min-[400px]:grid-cols-2" },
      h("button", { type: "button", class: "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-semibold text-ink hover:border-wine hover:text-wine", onclick: async () => {
        try { await navigator.clipboard.writeText(o.tracking_no); toast("Takip numarası kopyalandı."); } catch { toast("Kopyalanamadı. Numarayı elle seçip kopyalayabilirsiniz."); }
      } }, "Takip numarasını kopyala"),
      url ? h("a", { class: "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-wine px-5 text-sm font-semibold text-white hover:bg-wine-hover", href: url, target: "_blank", rel: "noopener noreferrer" }, `${o.cargo_company} takip`) : null),
    url ? null : h("p", { class: "m-0 text-sm text-muted" }, "Numarayı kargo firmasının sitesinde sorgulayabilirsiniz.")) : null;

  // Eylemler
  const actions = [];
  const open = o.status !== "iptal" && o.status !== "teslim_edildi";
  const paidOpen = open && o.payment_status === "odendi" && o.payout_status === "bekliyor";
  if (!asSeller && paidOpen && o.shipping_status !== "kargoda") {
    actions.push(h("p", { class: "m-0 flex items-start gap-2 rounded-xl bg-surface p-3 text-sm text-muted" }, icon("clock", 16),
      h("span", {}, o.delivery === "kargo" ? "Satıcı ürünü kargoya verince \"Teslim aldım\" düğmesi burada çıkar." : "Satıcı ürünü teslime hazırlayınca \"Teslim aldım\" düğmesi burada çıkar.")));
  }
  if (!asSeller && open && o.payment_status === "odendi" && o.shipping_status === "kargoda") {
    const b = h("button", { type: "button", class: `${PILL_PRIMARY} w-full disabled:opacity-60` }, ...withIcon("check", "Teslim aldım"));
    b.onclick = async () => {
      b.disabled = true;
      try {
        if (!(await ask("Ürünü teslim aldınız mı?", "Onayladığınızda ödeme satıcıya aktarılır. Ürünü almadıysanız onaylamayın.", "Evet, teslim aldım", "Vazgeç"))) { b.disabled = false; return; }
        await confirmOrder(o.id); track("order_confirmed", {}); toast("Teşekkürler. Ödeme satıcıya aktarılıyor.");
        root.replaceChildren(); render(root, { params: [id] });
      } catch (e) { toast(e.message || "İşlem tamamlanamadı. Birazdan yeniden deneyin.", 6000); b.disabled = false; }
    };
    actions.push(b);
    if (o.dispute_status !== "acik") actions.push(h("a", { class: `${PILL_SECONDARY} w-full`, href: `#/siparislerim?sorun=${o.id}` }, ...withIcon("alert", "Sorun bildir")));
  }
  if (paidOpen && (asSeller || o.shipping_status !== "kargoda")) {
    const c = h("button", { type: "button", class: `${PILL_SECONDARY} w-full !border-[#9A2E2E]/40 !text-[#9A2E2E] disabled:opacity-60` }, ...withIcon("wallet", asSeller ? "Siparişi iptal et ve iade et" : "Siparişi iptal et ve iade al"));
    c.onclick = async () => {
      c.disabled = true;
      try {
        const total = formatPrice(Number(o.unit_price) * o.quantity - Number(o.discount_amount || 0));
        if (!(await ask("Sipariş iptal edilsin mi?", asSeller ? `${total} alıcının kartına iade edilir.` : `${total} kartınıza iade edilir (bankanıza göre birkaç iş günü içinde yansır).`, "Evet, iptal et", "Vazgeç"))) { c.disabled = false; return; }
        await cancelPaidOrder(o.id); toast("Sipariş iptal edildi; ödeme iade edildi.");
        root.replaceChildren(); render(root, { params: [id] });
      } catch (e) { toast(e.message || "İşlem tamamlanamadı. Birazdan yeniden deneyin.", 6000); c.disabled = false; }
    };
    actions.push(c);
  }
  if (!asSeller && o.status === "teslim_edildi") {
    actions.push(o.review
      ? h("div", { class: "flex items-center gap-2 border border-line bg-white p-3 text-sm" }, "Puanınız:", starLine(o.review.rating))
      : h("a", { class: `${PILL_PRIMARY} w-full`, href: `#/degerlendir/${o.id}` }, ...withIcon("star", "Siparişi değerlendir")));
  }
  if (o.conversation_id) actions.push(h("a", { class: `${PILL_SECONDARY} w-full`, href: `#/sohbet/${o.conversation_id}` }, ...withIcon("message", asSeller ? "Alıcıya yaz" : "Satıcıya yaz")));

  root.append(shell(
    h("h1", { class: "font-display text-2xl font-semibold text-ink" }, "Sipariş takibi"),
    h("div", { class: "flex gap-3 border border-line bg-white p-3" },
      h("span", { class: "flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-line bg-surface text-muted" },
        photo ? h("img", { src: photoUrl(photo), alt: "", class: "h-full w-full object-cover" }) : icon(categoryIconName(o.products?.category || o.conversations?.product_category), 24)),
      h("div", { class: "min-w-0 space-y-0.5" },
        h("div", { class: "line-clamp-2 break-words text-[15px] font-semibold leading-snug text-ink" }, title),
        h("div", { class: "text-sm text-muted" }, `${o.quantity} adet · ${o.delivery === "kargo" ? "Kargo" : "Elden teslim"} · ${asSeller ? "Alıcı" : "Satıcı"}: ${o.other_name}`),
        h("div", { class: "text-base font-bold tabular-nums text-wine" }, formatPrice(Number(o.unit_price) * o.quantity)))),
    h("section", { class: "border border-line bg-white p-4", "aria-label": "Zaman çizelgesi" }, timeline),
    o.dispute_status === "acik" ? h("div", { class: "notice" }, icon("alert", 20), h("span", {}, h("strong", {}, asSeller ? "Alıcı sorun bildirdi: " : "Sorun bildirdiniz: "), o.dispute_reason || "")) : null,
    cargo,
    actions.length ? h("div", { class: "grid gap-2.5" }, actions) : null,
    h("p", { class: "m-0 text-center text-xs text-muted" }, o.delivered_at ? `Teslim tarihi: ${dateTr(o.delivered_at)}` : "")));
}
