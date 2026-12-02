// Sepetim — ürünler satıcıya göre gruplanır; adet, teslim şekli, toplam.
// "Siparişi gönder": her ürün için satıcıyla sohbet açılır ve sipariş kartı oluşur
// (ödeme teslimde; satıcı "Anlaştık" deyince kesinleşir).
import { h, loading, toast, icon, formatPrice, ask } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state } from "../store.js";
import { getProductsByIds, sellerInfo, acceptedOffers, photoUrl, startConversation, proposeOrder, track } from "../api.js";
import { isConfigured } from "../supabase.js";
import { breadcrumb } from "../components.js";
import { cartItems, setQty, setDeliveryChoice, removeFromCart, refreshItem, clearCart, maxQtyOf } from "../cart.js";
import { requireAuth, navigate } from "../router.js";

export default async function render(root) {
  const countEl = h("p", { class: "mt-1 text-base text-muted tabular-nums" });
  const body = h("div", {}, loading());
  root.append(h("div", { class: "tw-scope max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full" },
    h("div", { class: "mb-4" }, breadcrumb(["Ana sayfa", "#/"], ["Sepetim"])),
    h("div", { class: "mb-6" }, h("h1", { class: "font-display text-3xl font-semibold text-ink" }, "Sepetim"), countEl),
    body));

  let fresh = {};        // ürün kimliği → güncel ürün (null: artık yok)
  let info = {};         // satıcı kimliği → { full_name, payout_ready }
  let offers = {};       // ürün kimliği → kabul edilmiş teklif (alıcının)
  const priceChanged = new Set();
  let busy = false;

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
      }
    }
    draw();
  }

  // Ürün sipariş edilebilir mi? (satıldı / kaldırıldı / kendi ürünü değilse)
  function problemOf(it) {
    const f = fresh[it.id];
    if (f === null) return "Bu ürün artık satışta değil";
    if (f && f.status !== "satista") return "Satıldı";
    if (state.user?.id && state.user.id === it.seller_id) return "Kendi ürününüz";
    return null;
  }
  const deliveryOf = (it) => (it.delivery === "ikisi" ? it.choice || "elden" : it.delivery || "elden");
  const unitOf = (it) => (offers[it.id] ? Number(offers[it.id].amount) : Number(it.price));
  // Online ödenebilir mi? (satıcı iyzico hesabını bağladıysa)
  const payable = (it) => !problemOf(it) && !!info[it.seller_id]?.payout_ready;

  const iconBtn = "w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface disabled:opacity-40 disabled:hover:bg-transparent";
  function itemRow(it) {
    const problem = problemOf(it);
    const img = it.photo
      ? h("img", { src: photoUrl(it.photo), alt: "", class: "w-full h-full object-cover" })
      : h("div", { class: "w-full h-full flex items-center justify-center text-muted", "aria-hidden": "true" }, icon(categoryIconName(it.category), 28));
    const qtyCtl = h("div", { class: "inline-flex items-center border border-line rounded-full h-11 px-1", role: "group", "aria-label": "Adet" },
      h("button", { type: "button", class: iconBtn, "aria-label": "Bir azalt", disabled: !!problem || it.qty <= 1, onclick: () => setQty(it.id, it.qty - 1) }, icon("minus", 16)),
      h("output", { class: "w-9 text-center text-base font-semibold tabular-nums", "aria-live": "polite" }, it.qty),
      h("button", { type: "button", class: iconBtn, "aria-label": "Bir artır", disabled: !!problem || it.qty >= maxQtyOf(it) || !!offers[it.id], title: it.stock != null && it.qty >= it.stock ? `Stokta ${it.stock} adet var` : null, onclick: () => setQty(it.id, it.qty + 1) }, icon("plus", 16)),
    );
    const delivery = it.delivery === "ikisi" && !problem
      ? h("div", { class: "flex flex-wrap gap-2", role: "radiogroup", "aria-label": "Teslim şekli" },
          [["elden", "Elden"], ["kargo", "Kargo"]].map(([v, l]) => {
            const on = deliveryOf(it) === v;
            return h("button", { type: "button", role: "radio", "aria-checked": String(on), onclick: () => setDeliveryChoice(it.id, v),
              class: `px-3.5 min-h-[40px] rounded-full text-sm font-medium border transition-colors ${on ? "bg-wine-soft border-wine text-wine" : "bg-white border-line text-ink/80 hover:border-wine"}` }, l);
          }))
      : h("span", { class: "text-sm text-muted" }, it.delivery === "kargo" ? "Kargo ile" : it.delivery === "ikisi" ? "Elden veya kargo" : "Elden teslim");

    return h("div", { class: `p-5 flex gap-4 ${problem ? "opacity-70" : ""}`, role: "listitem" },
      h("a", { class: "w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-surface shrink-0 border border-line block", href: `#/urun/${it.id}`, tabindex: "-1", "aria-hidden": "true" }, img),
      h("div", { class: "flex-1 min-w-0 space-y-3" },
        h("div", { class: "flex items-start justify-between gap-3" },
          h("div", { class: "min-w-0" },
            h("a", { class: "text-base font-semibold text-ink hover:text-wine break-words", href: `#/urun/${it.id}` }, it.title),
            h("p", { class: "mt-0.5 text-sm text-muted m-0" }, offers[it.id]
              ? h("span", {}, h("s", {}, formatPrice(it.price)), " ", h("strong", { class: "text-wine" }, `Teklif fiyatı: ${formatPrice(unitOf(it))}`))
              : `Birim fiyat: ${formatPrice(it.price)}`)),
          h("button", { type: "button", class: "w-10 h-10 rounded-full flex items-center justify-center text-muted hover:text-[#9A2E2E] hover:bg-[#FDF0F0] shrink-0", "aria-label": `${it.title} ürününü sepetten çıkar`,
            onclick: () => { removeFromCart(it.id); toast("Sepetten çıkarıldı."); } }, icon("trash", 18))),
        !problem && !payable(it) && Object.keys(info).length
          ? h("p", { class: "text-sm text-muted m-0" }, "Bu satıcı henüz online ödeme almıyor; sipariş kartıyla elden ödenir.") : null,
        problem ? h("span", { class: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF0F0] text-[#9A2E2E] text-sm font-medium" }, icon("alert", 14), problem)
          : priceChanged.has(it.id) ? h("span", { class: "inline-flex px-3 py-1 rounded-full bg-wine-soft text-wine text-sm font-medium" }, "Fiyat güncellendi") : null,
        delivery,
        h("div", { class: "flex items-center justify-between pt-1" }, problem ? h("span") : qtyCtl,
          h("span", { class: "text-lg font-bold text-ink tabular-nums" }, problem ? "—" : formatPrice(unitOf(it) * it.qty)))));
  }

  const row = (label, value, cls = "") => h("div", { class: `flex justify-between gap-3 ${cls}` }, h("span", { class: "text-muted" }, label), h("span", { class: "tabular-nums font-medium text-ink" }, value));
  const primaryBtn = "w-full min-h-[52px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60";

  function draw() {
    const items = cartItems();
    const ok = items.filter((i) => !problemOf(i));
    const online = ok.filter(payable);
    const offline = ok.filter((i) => !payable(i));
    const qty = ok.reduce((n, i) => n + i.qty, 0);
    const total = ok.reduce((n, i) => n + unitOf(i) * i.qty, 0);
    countEl.textContent = items.length ? `${items.reduce((n, i) => n + i.qty, 0)} ürün` : "";

    if (!items.length) {
      body.replaceChildren(h("div", { class: "max-w-2xl mx-auto text-center rounded-2xl bg-surface border border-line p-8 sm:p-10 space-y-4" },
        h("span", { class: "w-16 h-16 rounded-full bg-wine-soft text-wine flex items-center justify-center mx-auto" }, icon("bag", 30)),
        h("h2", { class: "font-display text-3xl font-semibold text-ink" }, "Sepetiniz boş"),
        h("p", { class: "text-base text-muted" }, "Beğendiğiniz ürünlerde \"Sepete ekle\"ye ya da kartlardaki sepet düğmesine dokunun."),
        h("a", { class: "inline-flex items-center justify-center mt-2 px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: "#/urunler" }, "Ürünlere bak")));
      return;
    }

    // Satıcıya göre grupla (her satıcıya ayrı sipariş kartı gider)
    const groups = new Map();
    for (const it of items) {
      const k = it.seller_id || "?";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }

    body.replaceChildren(h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" },
      h("div", { class: "lg:col-span-8 space-y-6 min-w-0" },
        [...groups].map(([sellerId, list]) => h("section", { class: "rounded-2xl border border-line bg-white overflow-hidden" },
          h("div", { class: "px-5 py-4 bg-surface border-b border-line flex items-center gap-2 text-ink" }, h("span", { class: "text-wine" }, icon("user", 18)),
            h("span", { class: "text-base" }, "Satıcı: ", h("strong", { class: "font-semibold" }, info[sellerId]?.full_name || "Komşu"))),
          h("div", { class: "divide-y divide-line", role: "list" }, list.map(itemRow)),
        )),
      ),
      h("aside", { class: "lg:col-span-4 rounded-2xl border border-line bg-white p-6 space-y-5 lg:sticky lg:top-32", "aria-label": "Sipariş özeti" },
        h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Sipariş özeti"),
        h("div", { class: "space-y-2.5 text-base" },
          row(`Ürünler (${qty} adet)`, formatPrice(total)),
          row("Teslim", "Satıcıyla anlaşılır"),
          h("div", { class: "pt-3 border-t border-line flex justify-between items-baseline" },
            h("span", { class: "text-lg font-semibold text-ink" }, "Toplam"), h("span", { class: "text-2xl font-bold text-wine tabular-nums" }, formatPrice(total)))),
        online.length ? h("button", { type: "button", class: primaryBtn, disabled: busy, "data-highlight": "odemeye-gec",
          onclick: () => requireAuth("/odeme") && navigate("/odeme") },
          icon("lock", 18), `Ödemeye geç${offline.length ? ` (${online.reduce((n, i) => n + i.qty, 0)} ürün)` : ""}`) : null,
        online.length ? h("p", { class: "text-sm text-muted m-0" },
          "Ödeme iyzico güvencesiyle yapılır. Paranız, ürünü teslim aldığınızı onaylayana kadar satıcıya geçmez.") : null,
        offline.length ? h("button", { type: "button", disabled: busy, onclick: checkout,
          class: online.length ? "w-full min-h-[48px] rounded-full border border-wine text-wine text-sm font-semibold hover:bg-wine-soft inline-flex items-center justify-center gap-2" : primaryBtn },
          icon("message", 18), busy ? "Gönderiliyor…" : online.length ? "Diğerlerini satıcıya sor (elden ödeme)" : "Siparişi satıcıya gönder") : null,
        offline.length ? h("p", { class: "text-sm text-muted m-0" },
          "Online ödeme almayan satıcılara sipariş kartı gider; satıcı \"Anlaştık\" deyince kesinleşir, ödeme teslimde yapılır.") : null,
        h("div", { class: "flex items-start gap-2.5 text-sm text-muted bg-surface p-3.5 rounded-xl" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 18)),
          h("span", {}, "Önceden kapora istenirse göndermeyin.")),
        h("button", { type: "button", class: "text-sm font-medium text-muted hover:text-wine underline min-h-[40px]", onclick: async () => {
          if (await ask("Sepet boşaltılsın mı?", "Sepetteki tüm ürünler çıkarılır.", "Evet, boşalt", "Vazgeç")) clearCart();
        } }, "Sepeti boşalt"),
      ),
    ));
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
        failed.push({ it, msg: e?.message || "Gönderilemedi" });
      }
    }
    busy = false;
    track("cart_checkout", { items: list.length, sent: sent.length, failed: failed.length });
    if (!sent.length) { toast(`Sipariş gönderilemedi: ${failed[0]?.msg || "bilinmeyen hata"}`, 6000); draw(); return; }

    countEl.textContent = "";
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-2xl bg-surface border border-line p-6 sm:p-10 space-y-5" },
      h("div", { class: "text-center space-y-3" },
        h("span", { class: "w-16 h-16 rounded-full bg-[#EFF5F0] text-[#275633] flex items-center justify-center mx-auto" }, icon("check", 32)),
        h("h2", { class: "font-display text-3xl font-semibold text-ink" }, sent.length > 1 ? "Siparişleriniz satıcılara gönderildi" : "Siparişiniz satıcıya gönderildi"),
        h("p", { class: "text-base text-muted leading-relaxed" }, "Satıcı \"Anlaştık\" deyince sipariş kesinleşir. Teslim ve ödemeyi sohbetten konuşabilirsiniz.")),
      h("div", { class: "space-y-2.5" }, sent.map(({ it, convId }) => h("a", { class: "flex items-center gap-3 p-4 rounded-xl bg-white border border-line hover:border-wine transition-colors", href: `#/sohbet/${convId}` },
        h("span", { class: "flex-1 min-w-0" }, h("strong", { class: "font-semibold text-ink" }, it.title), h("span", { class: "text-sm text-muted" }, ` · ${it.qty} adet · ${formatPrice(it.price * it.qty)}`)),
        h("span", { class: "text-sm font-semibold text-wine shrink-0" }, "Sohbete git →")))),
      failed.length ? h("div", { class: "flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF0F0] text-[#9A2E2E] text-sm" }, icon("alert", 18),
        h("span", {}, `${failed.map((f) => f.it.title).join(", ")} gönderilemedi (${failed[0].msg}). Sepette bıraktık.`)) : null,
      failed.length
        ? h("button", { type: "button", class: "w-full min-h-[48px] rounded-full border border-line text-base font-medium text-ink hover:border-wine", onclick: () => { body.replaceChildren(loading()); refresh(); } }, "Sepete dön")
        : h("a", { class: "flex items-center justify-center w-full min-h-[48px] rounded-full border border-line text-base font-medium text-ink hover:border-wine", href: "#/mesajlar" }, "Mesajlarıma git"),
    ));
  }

  const onCart = () => { if (!busy) draw(); };
  window.addEventListener("femoria:cart", onCart);
  await refresh();
  return () => window.removeEventListener("femoria:cart", onCart);
}
