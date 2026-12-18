// Siparişlerim — online ödenen siparişler (Alışlarım / Satışlarım) ve Teklifler.
// Alıcı: kargoyu takip eder, "Teslim aldım" der (para satıcıya geçer), puan verir; kargodan önce iptal edebilir.
// Satıcı: kargo firması + takip numarasını girer (ya da elden teslime hazır der); teslimden önce iptal edebilir.
import { reportError } from "../errors.js";
import { paymentsEnabled } from "../config.js";
import { h, loading, emptyState, toast, icon, withIcon, formatPrice, ask, sheet } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state, LS } from "../store.js";
import {
  myPaidOrders, confirmOrder, cancelPaidOrder, setShipment, writeReview, openDispute, myOffers, respondOffer, makeOffer, photoUrl, track,
  markPackReady, confirmDropoff, orderNo,
} from "../api.js";
import { breadcrumb, addProductToCart, emptyBlock } from "../components.js";
import { removeFromCart } from "../cart.js";
import { requireAuth, navigate } from "../router.js";
import { shelf, shelfHost, liveProducts, byCategories, newest } from "../discover.js";
import { CARGO_NAMES as CARGO, cleanTracking, trackingUrl } from "../shipping.js";

// Adres çubuğundan gelen ?not= metni (sahte uyarı/oltalama bağlantılarına karşı): kısa, bağlantısız, düz metin
const safeNote = (t) => {
  const s = String(t || "").replace(/[\u0000-\u001f]/g, " ").trim();
  return s && s.length <= 140 && !/https?:|www\.|\w+\.(com|net|org|ru|xyz|tk)\b/i.test(s) ? s : "";
};
// Sunucudaki zamanlayıcıyla aynı süreler (SHIP_DAYS, CONFIRM_DAYS)
const SHIP_DAYS = 5, CONFIRM_DAYS = 7;
const DISPUTE_REASONS = ["Ürün gelmedi", "Ürün hasarlı geldi", "Ürün tarifinden farklı", "Eksik ürün geldi", "Diğer"];
const BTN = "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none";
const B_P = `${BTN} bg-wine text-white hover:bg-wine-hover`;
const B_S = `${BTN} border border-line bg-white text-ink hover:border-wine hover:text-wine`;
const B_G = `${BTN} text-muted hover:text-wine hover:bg-surface`;
const BADGE = { go: "bg-[#FFF4DC] text-[#8A5A00]", ship: "bg-[#E8F0FB] text-[#1F4E8C]", done: "bg-[#EFF5F0] text-[#275633]", off: "bg-surface text-muted border border-line" };
const daysLeft = (from, days) => Math.max(0, Math.ceil((new Date(from).getTime() + days * 864e5 - Date.now()) / 864e5));
const dateTr = (d) => (d ? new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "");

export default async function render(root, { query }) {
  if (!requireAuth("/siparislerim")) return;
  let tab = ["satislarim", "teklifler"].includes(query.sekme) ? query.sekme : "alislarim";

  // iyzico'dan dönüş: başarılıysa ödenen ürünler sepetten düşer
  const banner = h("div");
  if (query.odeme) {
    const pending = LS.get("pending_checkout");
    if (query.odeme === "basarili") {
      pending?.products?.forEach(removeFromCart);
      banner.append(h("div", { class: "notice ok", role: "status" }, icon("check", 20),
        h("span", {}, h("strong", {}, "Ödemeniz alındı. "), "Satıcıya bildirildi; kargo ve teslim durumunu buradan takip edebilirsiniz.")));
      track("checkout_paid", {});
    } else {
      banner.append(h("div", { class: "notice", role: "alert" }, icon("alert", 20),
        h("span", {}, h("strong", {}, "Ödeme tamamlanamadı. "), safeNote(query.not) || "Kartınızdan para çekilmedi. Sepetiniz duruyor; tekrar deneyebilirsiniz.")));
    }
    LS.set("pending_checkout", null);
    history.replaceState(null, "", `#/siparislerim${tab !== "alislarim" ? `?sekme=${tab}` : ""}`);
  }

  // Aldıklarım / Sattıklarım / Teklifler: eşit genişlikli sekmeler (yatay kaydırma yok)
  const tabs = h("div", { class: "grid grid-cols-3 gap-1 p-1 rounded-2xl bg-surface border border-line", role: "tablist" });
  const chips = h("div", { class: "flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0", role: "group", "aria-label": "Durum süzgeci" });
  const list = h("div", { class: "space-y-4" });
  const more = h("div", { class: "pt-4 space-y-8 empty:hidden" });
  const host = shelfHost(more);
  let live = null; // ürün kimliği → güncel ürün (tekrar sipariş için); null: henüz yüklenmedi
  let discSeq = 0;
  root.append(h("div", { class: "tw-scope no-fab max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 w-full space-y-4" },
    h("div", { class: "hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Siparişlerim"])),
    h("h1", { class: "font-display text-2xl sm:text-3xl font-semibold text-ink" }, "Siparişlerim"), banner, tabs, chips, list, more));

  let orders = [], filter = "hepsi";
  const drawTabs = () => tabs.replaceChildren(...[["alislarim", "Aldıklarım"], ["satislarim", "Sattıklarım"], ["teklifler", "Teklifler"]].map(([k, l]) =>
    h("button", { role: "tab", "aria-selected": String(tab === k), onclick: () => { tab = k; filter = "hepsi"; drawTabs(); load(); },
      class: `min-h-[48px] flex items-center justify-center text-center rounded-xl text-[15px] font-semibold transition-colors ${tab === k ? "bg-wine text-white shadow-sm" : "text-muted hover:text-ink"}` }, l)));
  drawTabs();

  const FILTERS = [["hepsi", "Tümü"], ["hazirlaniyor", "Hazırlanıyor"], ["kargoda", "Kargoda"], ["teslim", "Teslim edildi"], ["iptal", "İptal"]];
  function drawChips() {
    if (tab === "teklifler" || !orders.length) { chips.replaceChildren(); chips.hidden = true; return; }
    chips.hidden = false;
    chips.replaceChildren(...FILTERS.map(([k, l]) => {
      const n = k === "hepsi" ? orders.length : orders.filter((o) => stepState(o).key === k).length;
      const on = filter === k;
      return h("button", { type: "button", "aria-pressed": String(on), onclick: () => { filter = k; drawChips(); drawOrders(); },
        class: `shrink-0 inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-full border text-sm font-medium whitespace-nowrap transition-colors ${on ? "bg-wine border-wine text-white" : "bg-white border-line text-ink/80 hover:border-wine"}` },
        l, h("span", { class: `text-xs tabular-nums ${on ? "text-white/80" : "text-muted"}` }, String(n)));
    }));
  }

  // Sipariş ya da teklif yokken alıcıya keşif bantları
  async function fillDiscover(on) {
    const seq = ++discSeq;
    if (!on) { host.set([]); return; }
    const rec = await byCategories([], [], 12);
    const fresh = await newest(rec.map((p) => p.id), 12);
    if (seq !== discSeq) return;
    host.set([
      shelf("Keşfetmeye başlayın", rec, { sub: "Komşuların en çok beğendiği el emekleri", href: "#/urunler?sirala=onerilen" }),
      shelf("Yeni eklenenler", fresh, { sub: "Tezgâha bugünlerde konanlar", href: "#/urunler?sirala=yeni" }),
    ]);
  }

  function drawOrders() {
    const asSeller = tab === "satislarim";
    fillDiscover(!asSeller && !orders.length);
    const shown = filter === "hepsi" ? orders : orders.filter((o) => stepState(o).key === filter);
    if (!orders.length) {
      list.replaceChildren(h("div", { class: "rounded-2xl bg-surface border border-line p-6 sm:p-10" },
        asSeller
          ? (paymentsEnabled() ? emptyBlock("package", "Henüz online satışınız yok", "Kartla ödeme almak için ödeme hesabınızı açın; kartla ödenen siparişler burada görünür. Elden anlaşılan siparişler sohbetinizde durur.", h("a", { class: B_P, href: "#/odeme-hesabi" }, "Ödeme hesabımı bağla")) : emptyBlock("package", "Henüz siparişiniz yok", "Alıcılar ürünlerinize sipariş gönderdiğinde burada ve sohbetlerinizde görünür.", h("a", { class: B_P, href: "#/sat" }, "Ürün ekleyin")))
          : emptyBlock("bag", "Henüz online siparişiniz yok", "Beğendiğiniz ürünleri sepete ekleyip güvenle ödeyebilirsiniz.", h("a", { class: B_P, href: "#/urunler" }, "Ürünlere göz atın"))));
      return;
    }
    if (!shown.length) {
      list.replaceChildren(h("div", { class: "rounded-2xl bg-surface border border-line p-6" }, emptyBlock("package", "Bu durumda sipariş yok", "Başka bir durum seçin.",
        h("button", { type: "button", class: B_S, onclick: () => { filter = "hepsi"; drawChips(); drawOrders(); } }, "Tümünü göster"))));
      return;
    }
    list.replaceChildren(...shown.map((o) => orderCard(o, asSeller)));
  }

  async function load() {
    list.replaceChildren(loading());
    try {
      if (tab === "teklifler") { orders = []; drawChips(); const offers = await myOffers(); fillDiscover(!offers.length); return drawOffers(offers); }
      orders = await myPaidOrders(tab === "satislarim" ? "seller" : "buyer");
      drawChips(); drawOrders();
      const dis = tab === "alislarim" && query.sorun && orders.find((x) => x.id === query.sorun && x.dispute_status !== "acik" && x.status !== "iptal" && x.status !== "teslim_edildi");
      if (dis) { query.sorun = null; disputeSheet(dis); } // sipariş takibi sayfasından "Sorun bildir"
      loadLive();
    } catch (e) {
      console.error("[Siparişlerim]", e);
      reportError(e, { ctx: "siparis" });
      list.replaceChildren(h("div", { class: "rounded-2xl bg-surface border border-line p-6" }, emptyBlock("alert", "Siparişler yüklenemedi", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: B_P, onclick: load }, "Yeniden dene"))));
    }
  }

  // Teslim edilmiş ürünlerin güncel durumu: hâlâ satıştaysa "Tekrar sipariş ver" doğrudan sepete ekler
  async function loadLive() {
    if (tab !== "alislarim") return;
    const ids = [...new Set(orders.filter((o) => o.status === "teslim_edildi" && o.product_id).map((o) => o.product_id))];
    if (!ids.length) return;
    const t = tab;
    const rows = await liveProducts(ids);
    if (t !== tab) return;
    live = Object.fromEntries(rows.map((p) => [p.id, p]));
    drawOrders();
  }
  const sellable = (p) => !!p && p.status === "satista" && !(p.stock != null && Number(p.stock) <= 0) && p.seller_id !== state.user?.id;

  // ---------- Sipariş kartı ----------
  function stepState(o) {
    if (o.status === "iptal") return { key: "iptal", label: o.payment_status === "iade" ? "İptal · iade edildi" : "İptal edildi", cls: "off", step: -1 };
    if (o.status === "teslim_edildi") return { key: "teslim", label: "Teslim edildi", cls: "done", step: 3 };
    if (o.shipping_status === "kargoda") return { key: "kargoda", label: o.delivery === "kargo" ? "Kargoda" : "Teslime hazır", cls: "ship", step: 2 };
    return { key: "hazirlaniyor", label: "Hazırlanıyor", cls: "go", step: 1 };
  }

  // Kargo takip adımları: Hazırlanıyor → Kargoda → Teslim edildi
  function stepper(o, st) {
    const names = ["Hazırlanıyor", o.delivery === "kargo" ? "Kargoda" : "Teslime hazır", "Teslim edildi"];
    const cur = st.step - 1;
    return h("ol", { class: "list-none p-0 m-0 flex items-start", "aria-label": "Sipariş durumu" }, names.map((n, i) => {
      const done = i < cur || (i === cur && cur === 2), now = i === cur && !done;
      return h("li", { class: "flex-1 min-w-0 flex flex-col items-center gap-1.5 relative", "aria-current": now ? "step" : null },
        i > 0 ? h("span", { class: `absolute top-3 right-1/2 w-full h-0.5 ${i <= cur ? "bg-wine" : "bg-line"}`, "aria-hidden": "true" }) : null,
        h("span", { class: `relative z-10 w-6 h-6 rounded-full flex items-center justify-center border-2 ${done ? "bg-wine border-wine text-white" : now ? "bg-white border-wine text-wine" : "bg-white border-line text-transparent"}` },
          done ? icon("check", 13) : now ? h("span", { class: "w-2.5 h-2.5 rounded-full bg-wine" }) : null),
        h("span", { class: `text-xs text-center leading-tight ${done || now ? "font-semibold text-ink" : "text-muted"}` }, n));
    }));
  }

  function orderCard(o, asSeller) {
    const title = o.item_title || o.products?.title || o.conversations?.product_title || "Ürün";
    const photo = o.products?.photos?.[0];
    const st = stepState(o);
    const total = Math.round((Number(o.unit_price) * o.quantity - Number(o.discount_amount || 0)) * 100) / 100; // kupon indirimi düşülmüş ödenen tutar
    let primary = null;
    const secondary = [];
    const busy = (btn, fn) => async () => {
      btn.disabled = true;
      try { await fn(); } catch (e) { toast(e.message || "İşlem tamamlanamadı. Birazdan yeniden deneyin.", 6000); btn.disabled = false; }
    };
    let cancelBtn = null, editShip = null;

    if (o.status !== "iptal" && o.status !== "teslim_edildi") {
      if (asSeller && o.shipping_status !== "kargoda") {
        if (o.delivery === "kargo") primary = dropFlow(o, busy);
        else {
          const b = h("button", { type: "button", class: `${B_P} w-full` }, ...withIcon("package", "Teslime hazır"));
          b.onclick = busy(b, async () => { await setShipment(o.id, "", ""); toast("Alıcıya bildirildi."); load(); });
          primary = b;
        }
      }
      if (!asSeller && o.shipping_status !== "kargoda") {
        primary = h("p", { class: "m-0 flex items-start gap-2 rounded-xl bg-surface p-3 text-sm text-muted" }, icon("clock", 16),
          h("span", {}, o.delivery === "kargo" ? "Satıcı ürünü kargoya verince \"Teslim aldım\" düğmesi burada çıkar." : "Satıcı ürünü teslime hazırlayınca \"Teslim aldım\" düğmesi burada çıkar."));
        if (o.dispute_status !== "acik") secondary.push(h("button", { type: "button", class: B_S, onclick: () => disputeSheet(o) }, ...withIcon("alert", "Sorun bildir")));
      }
      if (!asSeller && o.shipping_status === "kargoda") {
        const b = h("button", { type: "button", class: `${B_P} w-full` }, ...withIcon("check", "Teslim aldım"));
        b.onclick = busy(b, async () => {
          if (!(await ask("Ürünü teslim aldınız mı?", "Onayladığınızda ödeme satıcıya aktarılır. Ürünü almadıysanız onaylamayın.", "Evet, teslim aldım", "Vazgeç"))) { b.disabled = false; return; }
          await confirmOrder(o.id); toast("Teşekkürler. Ödeme satıcıya aktarılıyor."); track("order_confirmed", {}); load();
        });
        primary = b;
        if (o.dispute_status !== "acik") secondary.push(h("button", { type: "button", class: B_S, onclick: () => disputeSheet(o) }, ...withIcon("alert", "Sorun bildir")));
      }
      const canCancel = asSeller || o.shipping_status !== "kargoda";
      if (canCancel) {
        const c = h("button", { type: "button", class: `${B_S} w-full !border-[#9A2E2E]/40 !text-[#9A2E2E]` }, ...withIcon("wallet", asSeller ? "Siparişi iptal et ve iade et" : "Siparişi iptal et ve iade al"));
        c.onclick = busy(c, async () => {
          if (!(await ask("Sipariş iptal edilsin mi?", asSeller ? `${formatPrice(total)} alıcının kartına iade edilir.` : `${formatPrice(total)} kartınıza iade edilir (bankanıza göre birkaç iş günü içinde yansır).`, "Evet, iptal et", "Vazgeç"))) { c.disabled = false; return; }
          await cancelPaidOrder(o.id); toast("Sipariş iptal edildi; ödeme iade edildi."); load();
        });
        cancelBtn = c;
      }
    }
    if (!asSeller && o.status === "teslim_edildi") {
      if (o.review) secondary.push(reviewView(o.review)); else primary = reviewButton(o);
    }
    // Teslim edilen siparişte: aynı ürünü yeniden al, satıcının diğer ürünlerine bak
    let again = null;
    if (!asSeller && o.status === "teslim_edildi" && o.product_id) {
      const lp = live?.[o.product_id];
      again = h("div", { class: "grid grid-cols-1 sm:grid-cols-2 gap-2.5" },
        lp && sellable(lp)
          ? h("button", { type: "button", class: B_S, onclick: () => { if (addProductToCart(lp)) navigate("/sepet"); } }, ...withIcon("bag", "Tekrar sipariş ver"))
          : h("a", { class: B_S, href: `#/urun/${o.product_id}` }, ...withIcon(live && !sellable(lp) ? "search" : "bag", live && !sellable(lp) ? "Ürünü gör (satışta değil)" : "Tekrar sipariş ver")),
        o.seller_id ? h("a", { class: B_S, href: `#/magaza/${o.seller_id}` }, ...withIcon("user", "Satıcının diğer ürünleri")) : null);
    }
    secondary.unshift(h("a", { class: B_S, href: `#/siparis/${o.id}` }, ...withIcon("truck", "Sipariş takibi")));
    if (o.conversation_id) secondary.push(h("a", { class: B_S, href: `#/sohbet/${o.conversation_id}` }, ...withIcon("message", asSeller ? "Alıcıya yaz" : "Satıcıya yaz")));

    const addr = asSeller && o.delivery === "kargo" && o.status !== "iptal" && o.status !== "teslim_edildi"
      ? h("div", { class: "flex items-start gap-2.5 p-3 rounded-xl bg-surface text-sm text-ink" }, icon("receipt", 16),
          h("span", {}, "Sipariş no: ", h("strong", { class: "mono" }, orderNo(o.id)), h("br"),
            "Alıcının adresi güvenliği için sizinle paylaşılmaz; gönderiyi Femoria hazırlar."))
      : null;

    return h("article", { class: "rounded-2xl border border-line bg-white overflow-hidden" },
      h("div", { class: "px-4 py-2.5 bg-surface border-b border-line flex items-center justify-between gap-2" },
        h("span", { class: "text-sm text-muted truncate" }, dateTr(o.paid_at || o.created_at)),
        h("span", { class: `inline-flex shrink-0 px-3 py-1 rounded-full text-sm font-semibold ${BADGE[st.cls] || BADGE.go}` }, st.label)),
      h("div", { class: "p-4 flex flex-col gap-4" },
        h("div", { class: "flex gap-3" },
          h("a", { class: "w-20 h-20 rounded-xl overflow-hidden bg-surface border border-line shrink-0 flex items-center justify-center text-muted", href: o.product_id ? `#/urun/${o.product_id}` : null, "aria-hidden": "true", tabindex: "-1" },
            photo ? h("img", { src: photoUrl(photo), alt: "", class: "w-full h-full object-cover" }) : icon(categoryIconName(o.products?.category || o.conversations?.product_category), 26)),
          h("div", { class: "flex-1 min-w-0 space-y-1" },
            o.custom_offer_id ? h("span", { class: "inline-flex items-center gap-1 rounded-full bg-wine-soft px-2.5 py-0.5 text-xs font-bold text-wine" }, icon("tag", 12), "Özel sipariş") : null,
            h("div", { class: "text-[15px] leading-snug font-semibold text-ink line-clamp-2 break-words" }, title),
            h("div", { class: "text-sm text-muted" }, `${o.quantity} adet · ${o.delivery === "kargo" ? "Kargo" : "Elden teslim"}`),
            h("div", { class: "text-sm text-ink" }, asSeller ? "Alıcı: " : "Satıcı: ", h("strong", { class: "font-semibold" }, o.other_name)),
            h("div", { class: "text-lg font-bold text-wine tabular-nums" }, formatPrice(total)))),
        st.step > 0 ? stepper(o, st) : null,
        o.tracking_no ? trackBox(o) : null,
        addr,
        o.dispute_status === "acik" ? h("div", { class: "notice" }, icon("alert", 20), h("span", {},
          h("strong", {}, asSeller ? "Alıcı sorun bildirdi: " : "Sorun bildirdiniz: "), o.dispute_reason,
          o.dispute_note ? ` — "${o.dispute_note}"` : "",
          asSeller ? ". Ödeme, sorun çözülene kadar size aktarılmaz. Alıcıyla konuşun; gerekirse siparişi iptal edip iade edin."
            : ". Satıcıyla sohbetten konuşun. Sorun çözüldüyse \"Teslim aldım\" diyebilirsiniz; ekibimiz de bilgilendirildi.")) : null,
        timingNote(o, asSeller),
        asSeller && o.status !== "iptal" ? h("p", { class: "text-sm text-muted m-0" },
          o.payout_status === "onaylandi" ? "Ödemeniz onaylandı; iyzico hesabınıza aktarır." : "Ödeme iyzico'da güvende; alıcı teslim aldığını onaylayınca size geçer.") : null,
        primary,
        editShip,
        again,
        secondary.length ? h("div", { class: `grid gap-2.5 ${secondary.length > 1 ? "grid-cols-2" : "grid-cols-1"}` }, secondary) : null,
        cancelBtn));
  }

  // Süre bilgisi: satıcıya kargo süresi, alıcıya otomatik onay süresi
  function timingNote(o, asSeller) {
    if (o.status === "iptal" || o.status === "teslim_edildi" || o.payment_status !== "odendi") return null;
    if (o.shipping_status === "hazirlaniyor" && o.paid_at) {
      const d = daysLeft(o.paid_at, SHIP_DAYS);
      return h("p", { class: "flex items-start gap-2 text-sm text-muted m-0" }, icon("calendar", 16), asSeller
        ? ` ${d ? `${d} gün içinde` : "Bugün"} ${o.delivery === "kargo" ? "kargoya verin" : "teslime hazırlayın"}; süresinde gönderilmezse sipariş iptal edilip iade edilir.`
        : ` Satıcının göndermesi için ${d} gün var; gönderilmezse ödemeniz kendiliğinden iade edilir.`);
    }
    if (o.shipping_status === "kargoda" && o.shipped_at && o.dispute_status !== "acik") {
      const d = daysLeft(o.shipped_at, CONFIRM_DAYS);
      return h("p", { class: "flex items-start gap-2 text-sm text-muted m-0" }, icon("calendar", 16), asSeller
        ? ` Alıcı onaylamazsa ödemeniz ${d} gün sonra kendiliğinden onaylanır.`
        : ` Sorun bildirmezseniz sipariş ${d} gün sonra kendiliğinden onaylanır ve ödeme satıcıya geçer.`);
    }
    return null;
  }

  function disputeSheet(o) {
    sheet("Sorun bildir", (close) => {
      let reason = "", note = "";
      const list = h("div", { class: "filter-list", role: "radiogroup", "aria-label": "Sorun" });
      const paint = () => list.replaceChildren(...DISPUTE_REASONS.map((r) => h("button", {
        type: "button", role: "radio", "aria-checked": String(reason === r), "aria-pressed": String(reason === r), onclick: () => { reason = r; paint(); } }, r)));
      paint();
      const send = h("button", { type: "button", class: B_P, onclick: async () => {
        if (!reason) return toast("Lütfen sorunu seçin.");
        send.disabled = true;
        try { await openDispute(o.id, reason, note.trim()); close(); toast("Sorun bildirildi. Ödeme satıcıya aktarılmayacak; satıcı ve ekibimiz bilgilendirildi."); load(); }
        catch (e) { toast(e.message || "Gönderilemedi."); send.disabled = false; }
      } }, "Bildir");
      return h("div", { class: "stack" },
        h("p", { class: "muted", style: { margin: 0 } }, "Sorun çözülene kadar ödeme satıcıya geçmez ve sipariş kendiliğinden onaylanmaz."),
        list,
        h("textarea", { class: "input", rows: 3, maxlength: 1000, placeholder: "Ne oldu? Kısaca yazın (isteğe bağlı)", "aria-label": "Açıklama", oninput: (e) => (note = e.target.value) }),
        send);
    });
  }

  // Kısa paketleme ipuçları (satıcı sipariş kartında açılır kutu)
  function packTips() {
    return h("details", { class: "rounded-xl border border-line bg-white p-3 text-sm text-ink" },
      h("summary", { class: "flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold text-wine" }, icon("package", 16), "Paketleme ipuçları"),
      h("ul", { class: "m-0 mt-1 grid list-disc gap-1.5 pl-5 text-muted" },
        h("li", {}, "İç koruma, dolgu, sağlam dış kutu: üç katman. Koliyi sallayın; içinde bir şey oynuyorsa dolgu yetersizdir."),
        h("li", {}, "Kırılgan ürünü kutu içinde kutuya koyun; aradaki boşluğu buruşturulmuş kâğıtla doldurun."),
        h("li", {}, "Paketin üstüne sipariş numarasını (FM-…) kalın ve okunaklı yazın. Alıcının adresini yazmayın, Femoria iletir."),
        h("li", {}, "Paketin fotoğrafını çekin ve şube fişini saklayın; sorun çıkarsa kanıt olur."),
        h("li", {}, "Küçük bir teşekkür notu alıcıyı mutlu eder, ama dolgudan ödün vermeyin.")),
      h("a", { class: "mt-2 inline-flex min-h-[44px] items-center font-semibold text-wine underline", href: "#/yazilar/el-yapimi-urunu-kargoya-guvenli-paketleme" }, "Ayrıntılı paketleme rehberi"));
  }

  // Aracılı kargo (satıcı tarafı): paketle -> Femoria gönderi kodunu girer -> şubeye bırak
  function dropFlow(o, busy) {
    const no = h("strong", { class: "mono" }, orderNo(o.id));
    if (!o.pack_ready_at) {
      const b = h("button", { type: "button", class: `${B_P} w-full` }, ...withIcon("package", "Paketi hazırladım"));
      b.onclick = busy(b, async () => { await markPackReady(o.id); toast("Tamam. Femoria ekibi gönderi kodunu hazırlayacak; hazır olunca bildirim alırsınız."); load(); });
      return h("div", { class: "grid gap-2.5" },
        h("p", { class: "m-0 text-sm text-ink" }, "Ürünü paketleyin ve paketin üstüne sipariş numarasını yazın: ", no, ". Hazır olunca aşağıya dokunun."), packTips(), b);
    }
    if (!o.drop_code) {
      return h("div", { class: "flex items-start gap-2.5 p-3 rounded-xl bg-[#FFF4DC] text-sm text-ink" }, icon("clock", 16),
        h("span", {}, "Paketiniz hazır. Femoria ekibi kargo gönderi kodunu hazırlıyor; hazır olunca bildirim alırsınız. Sipariş no: ", no));
    }
    const b = h("button", { type: "button", class: `${B_P} w-full` }, ...withIcon("check", "Şubeye bıraktım"));
    b.onclick = busy(b, async () => {
      if (!(await ask("Paketi şubeye bıraktınız mı?", "Onayladığınızda alıcıya \"kargoya verildi\" bildirimi gider.", "Evet, bıraktım", "Vazgeç"))) { b.disabled = false; return; }
      await confirmDropoff(o.id); toast("Alıcıya bildirildi."); load();
    });
    return h("div", { class: "grid gap-2.5" },
      h("div", { class: "p-3 rounded-xl bg-wine-soft text-sm text-ink space-y-1" },
        h("div", { class: "font-semibold" }, `Paketi ${o.drop_company || "kargo"} şubesine bırakın`),
        h("div", {}, "Gönderi kodu: ", h("strong", { class: "mono text-base break-all" }, o.drop_code)),
        h("div", {}, "Sipariş no: ", no)),
      b);
  }

  // Takip kutusu: firma, numara, kopyala ve firmanın takip sayfası
  function trackBox(o) {
    const url = trackingUrl(o.cargo_company, o.tracking_no);
    const copy = h("button", { type: "button", class: `${B_S} flex-1`, onclick: async () => {
      try { await navigator.clipboard.writeText(o.tracking_no); toast("Takip numarası kopyalandı."); } catch { toast("Kopyalanamadı. Numarayı elle seçip kopyalayabilirsiniz."); }
    } }, "Kopyala");
    return h("div", { class: "p-3 rounded-xl bg-surface space-y-2.5" },
      h("div", { class: "flex items-center gap-2.5 text-sm text-ink" }, h("span", { class: "text-wine" }, icon("truck", 18)),
        h("div", { class: "min-w-0 leading-tight" }, h("div", { class: "text-muted" }, o.cargo_company || "Kargo"),
          h("strong", { class: "mono text-base break-all" }, o.tracking_no))),
      h("div", { class: "flex gap-2" }, copy,
        url ? h("a", { class: `${B_S} flex-1`, href: url, target: "_blank", rel: "noopener noreferrer" }, "Kargoyu takip et") : null),
      url ? null : h("p", { class: "text-sm text-muted m-0" }, "Numarayı kargo firmasının sitesinde sorgulayın."));
  }

  function shipForm(o, editing = false) {
    let company = o.cargo_company && CARGO.includes(o.cargo_company) ? o.cargo_company : CARGO[0], tracking = editing ? o.tracking_no || "" : "";
    const b = h("button", { type: "submit", class: `${B_P} w-full` }, ...withIcon("truck", editing ? "Kaydet" : "Kargoya verdim"));
    const fld = "w-full min-h-[48px] px-3 rounded-xl border border-line bg-white text-base text-ink";
    return h("form", { class: "grid grid-cols-1 gap-2.5 w-full p-3 rounded-xl bg-surface", onsubmit: async (e) => {
      e.preventDefault();
      const no = cleanTracking(tracking);
      if (!no) return toast("Takip numarası 4-40 karakter olmalı; yalnız harf, rakam ve tire kullanın.");
      b.disabled = true;
      try { await setShipment(o.id, company, no); toast(editing ? "Takip numarası güncellendi." : "Alıcıya takip numarası gönderildi."); load(); }
      catch (err) { toast(err.message || "Kaydedilemedi."); b.disabled = false; }
    } },
      editing ? null : h("p", { class: "m-0 text-sm font-semibold text-ink" }, "Kargo bilgisini girin"),
      h("select", { class: fld, "aria-label": "Kargo firması", onchange: (e) => (company = e.target.value) }, CARGO.map((c) => h("option", { value: c, selected: c === company }, c))),
      h("input", { class: fld, placeholder: "Takip numarası", "aria-label": "Takip numarası", maxlength: 40, value: tracking, oninput: (e) => (tracking = e.target.value) }),
      b);
  }

  // ---------- Puan ve yorum ----------
  const stars = (n) => h("span", { class: "stars", "aria-label": `${n} yıldız` }, "★".repeat(n), h("span", { class: "off" }, "★".repeat(5 - n)));
  const reviewView = (r) => h("div", { class: "small" }, "Puanınız: ", stars(r.rating), r.comment ? h("span", { class: "muted" }, ` · "${r.comment}"`) : null);
  const reviewButton = (o) => h("a", { class: `${B_P} w-full`, href: `#/degerlendir/${o.id}` }, ...withIcon("award", "Siparişi değerlendir"));

  // ---------- Teklifler ----------
  const OFFER = { bekliyor: "Cevap bekleniyor", karsi: "Karşı teklif", kabul: "Kabul edildi", red: "Reddedildi", iptal: "İptal / süresi doldu", kullanildi: "Satın alındı" };
  function drawOffers(offers) {
    if (!offers.length) {
      list.replaceChildren(h("div", { class: "rounded-2xl bg-surface border border-line p-6 sm:p-10" }, emptyBlock("tag", "Henüz teklif yok", "Beğendiğiniz bir ürünün sayfasında \"Teklif ver\"e dokunarak fiyat önerebilirsiniz.", h("a", { class: B_P, href: "#/urunler" }, "Ürünlere göz atın"))));
      return;
    }
    list.replaceChildren(...offers.map((o) => {
      const p = o.products || {};
      const actions = h("div", { class: "flex flex-wrap gap-2.5" });
      const run = (btn, fn, msg) => async () => { btn.disabled = true; try { await fn(); toast(msg); load(); } catch (e) { toast(e.message || "Şu an yapılamadı. Birazdan yeniden deneyin."); btn.disabled = false; } };
      const btn = (cls, label, fn, msg) => { const b = h("button", { type: "button", class: ({ "btn-primary": B_P, "btn-ghost": B_G, "btn-secondary": B_S })[cls] || B_S }, label); b.onclick = run(b, fn, msg); return b; };
      if (!o.mine && o.status === "bekliyor") {
        actions.append(
          btn("btn-primary", "Kabul et", () => respondOffer(o.id, "kabul"), "Teklif kabul edildi; alıcıya bildirildi."),
          h("button", { type: "button", class: B_S, onclick: () => counterSheet(o) }, "Karşı teklif ver"),
          btn("btn-ghost", "Reddet", () => respondOffer(o.id, "red"), "Teklif reddedildi."));
      }
      if (o.mine && o.status === "karsi") {
        actions.append(
          btn("btn-primary", `${formatPrice(o.counter_amount)} kabul et`, () => respondOffer(o.id, "kabul"), "Kabul ettiniz; artık bu fiyattan satın alabilirsiniz."),
          btn("btn-ghost", "Reddet", () => respondOffer(o.id, "red"), "Karşı teklifi reddettiniz."));
      }
      if (o.mine && o.status === "kabul" && p.status === "satista") {
        actions.append(h("button", { type: "button", class: B_P, onclick: () => { if (addProductToCart(p)) navigate("/sepet"); } }, ...withIcon("cart", "Bu fiyattan satın al")));
      }
      if (o.mine && ["bekliyor", "karsi", "kabul"].includes(o.status)) actions.append(btn("btn-ghost", "Teklifi geri çek", () => respondOffer(o.id, "iptal"), "Teklif geri çekildi."));
      const amount = o.status === "karsi" ? `${formatPrice(o.amount)} → karşı teklif ${formatPrice(o.counter_amount)}` : formatPrice(o.amount);
      return h("article", { class: "rounded-2xl border border-line bg-white p-5 space-y-4" },
        h("div", { class: "flex gap-4" },
          h("a", { class: "w-20 h-20 rounded-xl overflow-hidden bg-surface border border-line shrink-0 flex items-center justify-center text-muted", href: `#/urun/${o.product_id}`, "aria-hidden": "true", tabindex: "-1" },
            p.photos?.[0] ? h("img", { src: photoUrl(p.photos[0]), alt: "", class: "w-full h-full object-cover" }) : icon(categoryIconName(p.category), 26)),
          h("div", { class: "flex-1 min-w-0 space-y-1" },
            h("a", { class: "text-base font-semibold text-ink hover:text-wine break-words block", href: `#/urun/${o.product_id}` }, p.title || "Ürün"),
            h("div", { class: "text-sm text-muted" }, `Liste fiyatı ${formatPrice(p.price)} · Teklif: `, h("strong", { class: "text-wine" }, amount)),
            h("div", { class: "text-sm text-ink" }, o.mine ? "Satıcı: " : "Teklif veren: ", h("strong", { class: "font-semibold" }, o.other_name)),
            h("span", { class: `inline-flex mt-1 px-3 py-1 rounded-full text-sm font-medium ${BADGE[o.status === "kabul" || o.status === "kullanildi" ? "done" : o.status === "red" || o.status === "iptal" ? "off" : "go"]}` },
              o.mine ? OFFER[o.status] : o.status === "bekliyor" ? "Cevabınızı bekliyor" : OFFER[o.status]))),
        o.status === "kabul" && o.expires_at ? h("p", { class: "text-sm text-muted m-0" }, `Bu fiyat ${new Date(o.expires_at).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} tarihine kadar geçerli.`) : null,
        actions.children.length ? actions : null,
        o.conversation_id ? h("a", { class: "inline-flex items-center gap-2 text-sm font-semibold text-wine hover:underline min-h-[40px]", href: `#/sohbet/${o.conversation_id}` }, ...withIcon("message", "Sohbete git")) : null);
    }));
  }

  function counterSheet(o) {
    sheet("Karşı teklif", (close) => {
      let v = "";
      const b = h("button", { type: "button", class: B_P, onclick: async () => {
        const n = Number(String(v).replace(",", "."));
        b.disabled = true;
        try { await respondOffer(o.id, "karsi", n); close(); toast("Karşı teklif gönderildi."); load(); }
        catch (e) { toast(e.message || "Gönderilemedi."); b.disabled = false; }
      } }, "Gönder");
      return h("div", { class: "stack" },
        h("p", { class: "muted", style: { margin: 0 } }, `Alıcının teklifi ${formatPrice(o.amount)}, liste fiyatı ${formatPrice(o.products?.price)}. Arada bir fiyat yazın.`),
        h("input", { class: "input", inputmode: "decimal", placeholder: "Tutar (TL)", "aria-label": "Karşı teklif tutarı", oninput: (e) => (v = e.target.value) }),
        b);
    });
  }

  await load();
  return () => { discSeq++; host.stop(); };
}

// Ürün sayfasındaki "Teklif ver" penceresi
export function offerSheet(product) {
  if (!requireAuth(`/urun/${product.id}`)) return;
  sheet("Teklif ver", (close) => {
    let v = "";
    const min = Math.ceil(Number(product.price) * 0.5);
    const b = h("button", { type: "button", class: B_P, onclick: async () => {
      const n = Number(String(v).replace(",", "."));
      if (!n) return toast("Teklif tutarını yazın.");
      b.disabled = true;
      try { await makeOffer(product.id, n); close(); toast("Teklifiniz satıcıya iletildi."); track("offer_made", {}); }
      catch (e) { toast(e.message || "Teklif gönderilemedi."); b.disabled = false; }
    } }, "Teklifi gönder");
    return h("div", { class: "stack" },
      h("p", { class: "muted", style: { margin: 0 } }, `Liste fiyatı ${formatPrice(product.price)}. En az ${formatPrice(min)} teklif verebilirsiniz.`),
      h("div", { class: "chips-row" }, [0.9, 0.85, 0.8].map((r) => {
        const val = Math.round(Number(product.price) * r);
        return h("button", { type: "button", class: "chip chip-brand", onclick: (e) => { v = String(val); e.currentTarget.closest(".stack").querySelector("input").value = val; } }, formatPrice(val));
      })),
      h("input", { class: "input", inputmode: "decimal", placeholder: "Tutar (TL)", "aria-label": "Teklif tutarı", oninput: (e) => (v = e.target.value) }),
      h("p", { class: "small muted", style: { margin: 0 } }, "Satıcı kabul ederse 48 saat içinde bu fiyattan satın alabilirsiniz. Satıcı karşı teklif de verebilir."),
      b);
  });
}
