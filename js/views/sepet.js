// Sepetim — ürünler satıcıya göre gruplanır; adet, teslim şekli, toplam.
// "Siparişi gönder": her ürün için satıcıyla sohbet açılır ve sipariş kartı oluşur
// (ödeme teslimde; satıcı "Anlaştık" deyince kesinleşir).
import { reportError } from "../errors.js";
import { h, loading, toast, icon, formatPrice, ask } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state } from "../store.js";
import { getProductsByIds, sellerInfo, acceptedOffers, photoUrl, startConversation, proposeOrder, track } from "../api.js";
import { isConfigured } from "../supabase.js";
import { breadcrumb, checkoutSteps } from "../components.js";
import { listFavoriteProducts } from "../favorites.js";
import { cartItems, setQty, setDeliveryChoice, removeFromCart, refreshItem, clearCart, maxQtyOf } from "../cart.js";
import { requireAuth, navigate } from "../router.js";
import { remindButton } from "../payout-nudge.js";
import { shelf, shelfHost, recentlyViewed, byCategories, bySellers } from "../discover.js";
import { couponState, couponBox } from "../coupon.js";
import { paymentsEnabled } from "../config.js";

export default async function render(root) {
  const countEl = h("p", { class: "text-base text-muted tabular-nums m-0" });
  const body = h("div", {}, loading());
  const more = h("div", { class: "mt-8 sm:mt-10 space-y-8 empty:hidden" });
  const stepsEl = h("div", { class: "mb-5" }, checkoutSteps(0));
  let notice = null;     // sayfanın üstünde gösterilen anlaşılır hata / bilgi mesajı
  const bar = h("div", { class: "tw-scope buybar fixed left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0 z-30 lg:hidden", hidden: true });
  root.append(h("div", { class: "tw-scope max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 pb-32 lg:pb-8 w-full" },
    h("div", { class: "mb-3 hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Sepetim"])),
    h("div", { class: "mb-3 flex items-baseline justify-between gap-3" }, h("h1", { class: "font-display text-2xl sm:text-3xl font-semibold text-ink" }, "Sepetim"), countEl),
    stepsEl,
    body, more), bar);

  let fresh = {};        // ürün kimliği → güncel ürün (null: artık yok)
  let info = {};         // satıcı kimliği → { full_name, payout_ready }
  let offers = {};       // ürün kimliği → kabul edilmiş teklif (alıcının)
  const priceChanged = new Set();
  let busy = false;
  // Kupon (yalnız kartla ödenecek ürünlerde; önizleme — asıl indirim ödeme sırasında sunucuda hesaplanır)
  const cs = couponState(() => cartItems().filter((i) => !problemOf(i) && payable(i)).map((i) => ({ product_id: i.id, qty: i.qty })));
  const couponEl = couponBox(cs);
  const offCoupon = cs.onChange(() => { if (!busy) draw(); });

  // Sunucudaki güncel hali: satılan/kaldırılan ürünler ve fiyat değişiklikleri
  async function refresh() {
    const items = cartItems();
    if (isConfigured && items.length) {
      try {
        const ids = items.map((i) => i.id);
        const rows = await getProductsByIds(ids);
        fresh = Object.fromEntries(ids.map((id) => [id, rows.find((r) => r.id === id) || null]));
        for (const it of items) {
          const f = fresh[it.id];
          if (f && Number(f.price) !== Number(it.price)) priceChanged.add(it.id);
          if (f) refreshItem(f);
        }
        [info, offers] = await Promise.all([
          sellerInfo([...new Set(items.map((i) => i.seller_id).filter(Boolean))]).catch(() => ({})),
          acceptedOffers(ids),
        ]);
        for (const it of items) if (offers[it.id] && it.qty > 1) setQty(it.id, 1); // teklif fiyatı tek adet için
      } catch (e) {
        console.warn("[Sepet] güncel bilgiler alınamadı:", e);
        notice = "Güncel fiyat ve stok bilgisi şu an alınamadı. İnternet bağlantınızı kontrol edin; ödeme sırasında bilgiler yeniden doğrulanır.";
      }
    }
    draw();
  }

  // Ürün sipariş edilebilir mi? (satıldı / kaldırıldı / kendi ürünü değilse)
  function problemOf(it) {
    const f = fresh[it.id];
    if (f === null) return "Artık satışta değil";
    if (f && f.status !== "satista") return "Satıldı";
    if (state.user?.id && state.user.id === it.seller_id) return "Kendi ürününüz";
    return null;
  }
  const deliveryOf = (it) => (it.delivery === "ikisi" ? it.choice || "elden" : it.delivery || "elden");
  const unitOf = (it) => (offers[it.id] ? Number(offers[it.id].amount) : Number(it.price));
  // Online ödenebilir mi? (satıcı iyzico hesabını bağladıysa)
  const payable = (it) => paymentsEnabled() && !problemOf(it) && !!info[it.seller_id]?.payout_ready;

  const iconBtn = "w-11 h-11 rounded-full flex items-center justify-center hover:bg-surface active:scale-90 transition-transform disabled:opacity-40 disabled:hover:bg-transparent";
  function itemRow(it) {
    const problem = problemOf(it);
    const img = it.photo
      ? h("img", { src: photoUrl(it.photo), alt: "", class: "w-full h-full object-cover" })
      : h("div", { class: "w-full h-full flex items-center justify-center text-muted", "aria-hidden": "true" }, icon(categoryIconName(it.category), 28));
    const qtyCtl = h("div", { class: "inline-flex items-center border border-line rounded-full h-11 bg-white", role: "group", "aria-label": "Adet" },
      h("button", { type: "button", class: iconBtn, "aria-label": "Bir azalt", disabled: !!problem || it.qty <= 1, onclick: () => setQty(it.id, it.qty - 1) }, icon("minus", 16)),
      h("output", { class: "w-7 text-center text-base font-semibold tabular-nums", "aria-live": "polite" }, it.qty),
      h("button", { type: "button", class: iconBtn, "aria-label": "Bir artır", disabled: !!problem || it.qty >= maxQtyOf(it) || !!offers[it.id], title: it.stock != null && it.qty >= it.stock ? `Stokta ${it.stock} adet var` : null, onclick: () => setQty(it.id, it.qty + 1) }, icon("plus", 16)),
    );
    const delivery = it.delivery === "ikisi" && !problem
      ? h("div", { class: "flex gap-2", role: "radiogroup", "aria-label": "Teslim şekli" },
          [["elden", "Elden"], ["kargo", "Kargo"]].map(([v, l]) => {
            const on = deliveryOf(it) === v;
            return h("button", { type: "button", role: "radio", "aria-checked": String(on), onclick: () => setDeliveryChoice(it.id, v),
              class: `px-3.5 min-h-[44px] rounded-full text-sm font-medium border transition-colors ${on ? "bg-wine-soft border-wine text-wine" : "bg-white border-line text-ink/80 hover:border-wine"}` }, l);
          }))
      : h("span", { class: "inline-flex items-center gap-1.5 text-sm text-muted" }, icon(it.delivery === "kargo" ? "truck" : "map-pin", 14), it.delivery === "kargo" ? "Kargo ile gönderilir" : it.delivery === "ikisi" ? "Elden veya kargo" : "Elden teslim");

    return h("div", { class: `p-4 flex gap-3 ${problem ? "opacity-70" : ""}`, role: "listitem" },
      h("a", { class: "w-20 h-20 rounded-none overflow-hidden bg-surface shrink-0 border border-line block", href: `#/urun/${it.id}`, tabindex: "-1", "aria-hidden": "true" }, img),
      h("div", { class: "flex-1 min-w-0 space-y-2" },
        h("div", { class: "flex items-start justify-between gap-1" },
          h("div", { class: "min-w-0" },
            h("a", { class: "text-[15px] leading-snug font-semibold text-ink hover:text-wine line-clamp-2 break-words", href: `#/urun/${it.id}` }, it.title),
            h("p", { class: "mt-0.5 text-sm text-muted m-0" }, offers[it.id]
              ? h("span", {}, h("s", {}, formatPrice(it.price)), " ", h("strong", { class: "text-wine" }, `Teklif: ${formatPrice(unitOf(it))}`))
              : `Birim: ${formatPrice(it.price)}`)),
          h("button", { type: "button", class: "w-11 h-11 -mt-2 -mr-2 rounded-full flex items-center justify-center text-muted hover:text-[#9A2E2E] hover:bg-[#FDF0F0] shrink-0", "aria-label": `${it.title} ürününü sepetten çıkar`,
            onclick: () => { removeFromCart(it.id); toast("Ürün sepetten çıkarıldı."); } }, icon("trash", 18))),
        !problem && !payable(it) && Object.keys(info).length
          ? h("p", { class: "text-sm text-muted m-0" }, "Bu satıcı henüz kartla ödeme almıyor; ödemeyi teslimde yaparsınız.") : null,
        problem ? h("span", { class: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF0F0] text-[#9A2E2E] text-sm font-medium" }, icon("alert", 14), problem)
          : priceChanged.has(it.id) ? h("span", { class: "inline-flex px-3 py-1 rounded-full bg-wine-soft text-wine text-sm font-medium" }, "Fiyat güncellendi") : null,
        delivery,
        h("div", { class: "flex items-center justify-between gap-2 pt-1" }, problem ? h("span") : qtyCtl,
          h("span", { class: "text-lg font-bold text-ink tabular-nums whitespace-nowrap" }, problem ? "—" : formatPrice(unitOf(it) * it.qty)))));
  }

  const row = (label, value, cls = "") => h("div", { class: `flex justify-between gap-3 ${cls}` }, h("span", { class: "text-muted" }, label), h("span", { class: "tabular-nums font-medium text-ink" }, value));
  const primaryBtn = "w-full min-h-[52px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60";

  // Kartla ödeme almayan satıcıya tek dokunuşla hatırlatma (günde en fazla bir kez; sohbet varsa oraya yazılır)
  function remindRow(sellerId, list) {
    const it = list.find((i) => !problemOf(i) && !payable(i));
    if (!paymentsEnabled() || !it || !Object.keys(info).length || !sellerId || sellerId === "?") return null;
    const btn = remindButton({ sellerId, productId: it.id });
    return h("div", { class: "px-4 py-3 border-t border-line flex flex-wrap items-center justify-between gap-x-3 gap-y-2" },
      h("span", { class: "text-sm text-muted min-w-0 flex-1 basis-48" }, "Kartla ödemek istiyorsanız satıcıya haber verebilirsiniz."), btn);
  }

  function draw() {
    const items = cartItems();
    const ok = items.filter((i) => !problemOf(i));
    const online = ok.filter(payable);
    const offline = ok.filter((i) => !payable(i));
    const qty = ok.reduce((n, i) => n + i.qty, 0);
    const subtotal = ok.reduce((n, i) => n + unitOf(i) * i.qty, 0);
    const disc = online.length && cs.valid ? Math.min(cs.discount, Math.max(0, subtotal - 1)) : 0; // önizleme; sunucu asıl hesabı yapar
    const total = Math.round((subtotal - disc) * 100) / 100;
    countEl.textContent = items.length ? `${items.reduce((n, i) => n + i.qty, 0)} ürün` : "";
    bar.hidden = !items.length;

    if (!items.length) {
      stepsEl.hidden = true;
      body.replaceChildren(h("div", { class: "max-w-2xl mx-auto text-center rounded-none bg-surface border border-line p-8 sm:p-10 space-y-4" },
        h("div", { class: "relative w-28 h-24 mx-auto", "aria-hidden": "true" },
          h("span", { class: "absolute left-6 top-2 w-20 h-20 rounded-none bg-wine-soft text-wine border border-line flex items-center justify-center" }, icon("bag", 38)),
          h("span", { class: "absolute left-0 bottom-0 w-9 h-9 rounded-full bg-white border border-line text-wine flex items-center justify-center" }, icon("heart", 16)),
          h("span", { class: "absolute right-0 top-0 w-9 h-9 rounded-full bg-white border border-line text-wine flex items-center justify-center" }, icon("sparkles", 16))),
        h("h2", { class: "font-display text-2xl font-semibold text-ink" }, "Sepetiniz henüz boş"),
        h("p", { class: "text-base text-muted m-0" }, "Beğendiğiniz ürünlerde \"Sepete ekle\"ye dokunun; burada satıcıya göre toplanır."),
        notice ? h("p", { class: "text-sm text-[#9A2E2E] m-0", role: "alert" }, notice) : null,
        h("div", { class: "flex flex-col sm:flex-row gap-3 justify-center pt-2" },
          h("a", { class: "flex items-center justify-center px-7 min-h-[52px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: "#/urunler" }, "Tezgâhlara göz at"),
          state.user ? h("a", { class: "flex items-center justify-center px-7 min-h-[52px] rounded-full border border-line bg-white text-base font-semibold text-ink hover:border-wine hover:text-wine", href: "#/favoriler" }, "Favorilerim") : null)));
      bar.hidden = true;
      return;
    }
    stepsEl.hidden = false;

    // Satıcıya göre grupla (her satıcıya ayrı sipariş kartı gider)
    const groups = new Map();
    for (const it of items) {
      const k = it.seller_id || "?";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }

    const onlineQty = online.reduce((n, i) => n + i.qty, 0);
    const goPay = () => requireAuth("/odeme") && navigate("/odeme");
    const mainAction = (cls) => online.length
      ? h("button", { type: "button", class: cls, disabled: busy, "data-highlight": "odemeye-gec", onclick: goPay },
          icon("lock", 18), `Ödemeye geç${offline.length ? ` (${onlineQty})` : ""}`)
      : offline.length ? h("button", { type: "button", class: cls, disabled: busy, onclick: checkout }, icon("message", 18), busy ? "Sipariş veriliyor…" : "Siparişi ver")
      : null;
    const ini = (n) => (n || "K").trim().charAt(0).toLocaleUpperCase("tr-TR");
    const offlineNote = paymentsEnabled()
      ? "Kartla ödeme almayan satıcılarda sipariş sohbetle gider; satıcı \"Anlaştık\" deyince kesinleşir, ödemeyi teslimde yaparsınız."
      : "Siparişiniz satıcıya iletilir; satıcı onaylayınca kesinleşir. Ödemeyi ürünü teslim alırken satıcıya yaparsınız.";

    body.replaceChildren(notice ? h("div", { class: "mb-4 flex items-start gap-2.5 p-3.5 rounded-none bg-[#FDF0F0] text-[#9A2E2E] text-sm", role: "alert" }, icon("alert", 18), h("span", {}, notice)) : null,
      h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start" },
      h("div", { class: "lg:col-span-8 space-y-4 min-w-0" },
        [...groups].map(([sellerId, list]) => {
          const sub = list.filter((i) => !problemOf(i)).reduce((n, i) => n + unitOf(i) * i.qty, 0);
          return h("section", { class: "rounded-none border border-line bg-white overflow-hidden" },
            h("div", { class: "px-4 py-3 bg-surface border-b border-line flex items-center gap-3" },
              h("span", { class: "w-9 h-9 rounded-full bg-wine text-white font-semibold flex items-center justify-center shrink-0", "aria-hidden": "true" }, ini(info[sellerId]?.full_name)),
              h("div", { class: "min-w-0 flex-1 leading-tight" },
                h("div", { class: "text-xs text-muted" }, "Satıcı"),
                h("div", { class: "text-base font-semibold text-ink truncate" }, info[sellerId]?.full_name || "Komşu")),
              h("span", { class: "text-sm text-muted tabular-nums shrink-0" }, `${list.length} ürün`)),
            h("div", { class: "divide-y divide-line", role: "list" }, list.map(itemRow)),
            remindRow(sellerId, list),
            list.length > 1 && sub ? h("div", { class: "px-4 py-3 border-t border-line bg-surface/60 flex justify-between text-sm" },
              h("span", { class: "text-muted" }, "Satıcı toplamı"), h("strong", { class: "tabular-nums text-ink" }, formatPrice(sub))) : null);
        }),
        offline.length && online.length ? h("div", { class: "rounded-none border border-line bg-white p-4 space-y-3" },
          h("p", { class: "text-sm text-muted m-0" }, offlineNote),
          h("button", { type: "button", disabled: busy, onclick: checkout,
            class: "w-full min-h-[48px] rounded-full border border-wine text-wine text-sm font-semibold hover:bg-wine-soft inline-flex items-center justify-center gap-2" },
            icon("message", 18), busy ? "Sipariş veriliyor…" : "Kalanları sipariş ver (teslimde ödeme)")) : null,
        offline.length && !online.length ? h("p", { class: "text-sm text-muted px-1 m-0" }, offlineNote) : null,
      ),
      h("aside", { class: "lg:col-span-4 rounded-none border border-line bg-white p-5 space-y-4 lg:sticky lg:top-32", "aria-label": "Sipariş özeti" },
        h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Sipariş özeti"),
        h("div", { class: "space-y-2 text-base" },
          row(`Ara toplam (${qty} adet)`, formatPrice(subtotal)),
          disc > 0 ? h("div", { class: "flex justify-between gap-3 text-[#275633]", "data-discount": "" }, h("span", {}, cs.auto ? "İlk sipariş indirimi" : `Kupon (${cs.code})`), h("span", { class: "tabular-nums font-semibold" }, `−${formatPrice(disc)}`)) : null,
          row("Kargo", ok.some((i) => deliveryOf(i) === "kargo") ? (offline.some((i) => deliveryOf(i) === "kargo") ? "Satıcıyla anlaşılır" : "Fiyata dahil") : "Elden teslim, ücretsiz"),
          row("Komisyon", "Size yansımaz"),
          h("div", { class: "pt-3 border-t border-line flex justify-between items-baseline" },
            h("span", { class: "text-lg font-semibold text-ink" }, "Toplam"), h("span", { class: "text-2xl font-bold text-wine tabular-nums" }, formatPrice(total)))),
        online.length ? couponEl : null,
        mainAction(primaryBtn + " hidden lg:flex"),
        h("ul", { class: "list-none p-0 m-0 space-y-2.5 text-sm text-muted" },
          (paymentsEnabled()
            ? [["lock", "Kart bilgileriniz Femoria'ya gelmez; ödeme iyzico üzerinden yapılır."], ["shield-check", "Paranız, ürünü teslim aldığınızı onaylayana kadar satıcıya geçmez."], ["alert", "Satıcı önceden kapora isterse göndermeyin."]]
            : [["check", "Siparişiniz satıcıya hemen iletilir; durumunu Mesajlar'dan takip edersiniz."], ["wallet", "Ödeme, ürünü teslim alırken satıcıya yapılır; şimdi ödeme istenmez."], ["alert", "Satıcı önceden kapora isterse göndermeyin."]])
            .map(([ic, t]) => h("li", { class: "flex items-start gap-2.5" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon(ic, 16)), t))),
        h("button", { type: "button", class: "text-sm font-medium text-muted hover:text-wine underline min-h-[44px]", onclick: async () => {
          if (await ask("Sepet boşaltılsın mı?", "Sepetteki tüm ürünler çıkarılır.", "Evet, boşalt", "Vazgeç")) clearCart();
        } }, "Sepeti boşalt"),
      ),
    ));

    // Ekran altında yapışık özet çubuğu (telefon / tablet)
    bar.hidden = !total && !offline.length;
    bar.replaceChildren(h("div", { class: "bg-white/95 backdrop-blur-md border-t border-line shadow-[0_-4px_16px_rgba(110,30,57,0.08)] px-4 py-2.5 md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] flex items-center gap-3" },
      h("div", { class: "leading-tight min-w-0" },
        h("div", { class: "text-xs text-muted" }, `Toplam · ${qty} ürün`),
        h("div", { class: "text-xl font-bold text-wine tabular-nums" }, formatPrice(total))),
      h("div", { class: "flex-1 min-w-0" }, mainAction("w-full min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60"))));
  }

  async function checkout() {
    if (busy) return; // çift dokunuşta aynı sipariş iki kez gönderilmesin
    if (!requireAuth("/sepet")) return;
    const list = cartItems().filter((i) => !problemOf(i) && !payable(i));
    if (!list.length) return;
    busy = true; draw();
    const sent = [], failed = [];
    for (const it of list) {
      try {
        const convId = await startConversation(it.id);
        await proposeOrder(convId, { quantity: it.qty, unitPrice: unitOf(it), delivery: deliveryOf(it) });
        removeFromCart(it.id);
        sent.push({ it, convId });
      } catch (e) {
        console.error("[Sepet] sipariş gönderilemedi:", it.id, e);
        reportError(e, { ctx: "sepet" });
        failed.push({ it, msg: e?.message || "Gönderilemedi" });
      }
    }
    busy = false;
    track("cart_checkout", { items: list.length, sent: sent.length, failed: failed.length });
    if (!sent.length) { notice = `Sipariş gönderilemedi: ${failed[0]?.msg || "bir sorun oluştu"}. Ürünleriniz sepetinizde duruyor; birazdan yeniden deneyin.`; draw(); window.scrollTo?.({ top: 0 }); return; }
    notice = null;

    countEl.textContent = ""; bar.hidden = true;
    stepsEl.replaceChildren(checkoutSteps(3)); stepsEl.hidden = false;
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-none bg-surface border border-line p-6 sm:p-10 space-y-5" },
      h("div", { class: "text-center space-y-3" },
        h("span", { class: "w-16 h-16 rounded-full bg-[#EFF5F0] text-[#275633] flex items-center justify-center mx-auto" }, icon("check", 32)),
        h("h2", { class: "font-display text-3xl font-semibold text-ink" }, sent.length > 1 ? "Siparişleriniz alındı" : "Siparişiniz alındı"),
        h("p", { class: "text-base text-muted leading-relaxed" }, "Satıcıya bildirildi. Satıcı onaylayınca sipariş kesinleşir; teslimat ve ödemeyi (teslimde) sohbetten konuşabilirsiniz.")),
      h("div", { class: "space-y-2.5" }, sent.map(({ it, convId }) => h("a", { class: "flex items-center gap-3 p-4 rounded-none bg-white border border-line hover:border-wine transition-colors", href: `#/sohbet/${convId}` },
        h("span", { class: "flex-1 min-w-0" }, h("strong", { class: "font-semibold text-ink" }, it.title), h("span", { class: "text-sm text-muted" }, ` · ${it.qty} adet · ${formatPrice(it.price * it.qty)}`)),
        h("span", { class: "text-sm font-semibold text-wine shrink-0" }, "Sohbete git →")))),
      failed.length ? h("div", { class: "flex items-start gap-2.5 p-3.5 rounded-none bg-[#FDF0F0] text-[#9A2E2E] text-sm" }, icon("alert", 18),
        h("span", {}, `${failed.map((f) => f.it.title).join(", ")} gönderilemedi (${failed[0].msg}). Sepetinizde duruyor.`)) : null,
      failed.length
        ? h("button", { type: "button", class: "w-full min-h-[48px] rounded-full border border-line text-base font-medium text-ink hover:border-wine", onclick: () => { stepsEl.replaceChildren(checkoutSteps(0)); body.replaceChildren(loading()); refresh(); } }, "Sepete dön")
        : h("a", { class: "flex items-center justify-center w-full min-h-[48px] rounded-full border border-line text-base font-medium text-ink hover:border-wine", href: "#/mesajlar" }, "Mesajlarıma git"),
    ));
    const okH = body.querySelector("h2"); okH?.setAttribute("tabindex", "-1"); okH?.focus({ preventScroll: true });
  }

  // ---------- Keşif bantları (ilk boyamayı beklemez) ----------
  const host = shelfHost(more);
  let disc = null, discKey = null, gone = false, paintedKey = null;
  function paintMore() {
    if (!disc || gone) return;
    const items = cartItems();
    const inCart = new Set(items.map((i) => i.id));
    const sig = [...inCart].sort().join(",") + "|" + Object.keys(info).length + "|" + (disc.fav?.length || 0);
    if (sig === paintedKey) return; // adet değişince bantlar yeniden çizilip kaydırma sıfırlanmasın
    paintedKey = sig;
    const left = (rows) => rows.filter((p) => !inCart.has(p.id));
    const sellerIds = [...new Set(items.map((i) => i.seller_id).filter(Boolean))];
    const sname = sellerIds.length === 1 ? info[sellerIds[0]]?.full_name : null;
    host.set([
      shelf("Favorilerinizden", items.length ? [] : left(disc.fav || []), { sub: "Beğendiklerinizi sepete ekleyebilirsiniz.", href: "#/favoriler", hrefLabel: "Tümü" }),
      shelf("Aynı satıcıdan ekleyin", left(disc.same), {
        sub: sname ? `${sname} tezgâhında sepetinizdekilerin yanına yakışabilecek başka ürünler var.` : "Sepetinizdeki ürünlerin satıcılarının tezgâhındaki diğer ürünler.",
        href: sellerIds.length === 1 ? `#/magaza/${sellerIds[0]}` : null, hrefLabel: "Tezgâha git" }),
      shelf("Bunları da beğenebilirsiniz", left(disc.rel), { sub: items.length ? "Sepetinizdeki ürünlere yakın el emekleri" : "Beğeneceğinizi düşündüğümüz el emekleri", href: "#/urunler?sirala=onerilen" }),
      shelf("Son baktıklarınız", left(disc.recent), { sub: "Daha önce göz attığınız ürünler" }),
    ]);
  }
  async function loadMore() {
    const items = cartItems();
    const sellers = [...new Set(items.map((i) => i.seller_id).filter(Boolean))];
    const key = sellers.sort().join(",");
    if (key === discKey && disc) return paintMore();
    discKey = key;
    const ids = items.map((i) => i.id);
    const recent = await recentlyViewed(ids, 12);
    const [same, rel] = await Promise.all([
      sellers.length ? bySellers(sellers, ids, 12) : [],
      byCategories([...items.map((i) => i.category), ...recent.map((p) => p.category)], ids, 14),
    ]);
    const sameIds = new Set(same.map((p) => p.id));
    const fav = !items.length && state.user ? await listFavoriteProducts().then((r) => r.filter((p) => p.status === "satista").slice(0, 12)).catch(() => []) : [];
    disc = { same, rel: rel.filter((p) => !sameIds.has(p.id)), recent, fav };
    paintMore();
  }

  const fab = document.getElementById("assistant-fab"); // yapışık çubuğun üstüne binmesin
  if (fab) fab.style.display = "none";
  const onCart = () => { if (!busy) { draw(); cs.refresh(); loadMore().catch(() => {}); } };
  window.addEventListener("femoria:cart", onCart);
  await refresh();
  cs.refresh();
  loadMore().catch(() => {});
  return () => { gone = true; offCoupon(); host.stop(); window.removeEventListener("femoria:cart", onCart); bar.remove(); if (fab) fab.style.display = ""; };
}
