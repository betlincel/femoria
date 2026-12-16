// Ödeme — sepetteki online ödenebilir ürünler için teslimat bilgileri + iyzico güvenli ödeme sayfası.
// Kart bilgileri Femoria'ya gelmez; iyzico'nun sayfasında girilir. Para, alıcı ürünü teslim aldığını
// onaylayana kadar iyzico'da bekler (emanet), sonra satıcıya geçer.
import { reportError } from "../errors.js";
import { paymentsEnabled } from "../config.js";
import { h, loading, emptyState, toast, icon, withIcon, formatPrice, safePaymentUrl } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state, LS } from "../store.js";
import { getProductsByIds, sellerInfo, acceptedOffers, photoUrl, startCouponCheckout, startOfferCheckout, getCustomOffer, startOrderCheckout, getPayableOrder, track, recordConsent } from "../api.js";
import { LEGAL_VERSION } from "../legal.js";
import { offerTotal, shippingText, leftText } from "../offers.js";
import { breadcrumb, emptyBlock, checkoutSteps, hideBarOnKeyboard } from "../components.js";
import { cartItems } from "../cart.js";
import { requireAuth, navigate } from "../router.js";
import { loadProvinces } from "../tr-locations.js";
import { couponState, couponBox } from "../coupon.js";

const FIELD = "w-full min-h-[52px] px-4 rounded-none border border-line bg-white text-base text-ink focus:outline-none focus:border-wine focus-visible:ring-2 focus-visible:ring-wine/25 disabled:opacity-60";

export default async function render(root, { query = {} } = {}) {
  const offerId = /^[0-9a-f-]{36}$/i.test(query.teklif || "") ? query.teklif : null; // özel sipariş teklifiyle ödeme
  const orderId = !offerId && /^[0-9a-f-]{36}$/i.test(query.siparis || "") ? query.siparis : null; // sohbet sipariş kartını kartla öde
  if (!paymentsEnabled()) { toast("Kartla ödeme şu an kapalı. Siparişinizi satıcıya gönderebilirsiniz."); return navigate("/sepet"); }
  if (!requireAuth(offerId ? `/odeme?teklif=${offerId}` : orderId ? `/odeme?siparis=${orderId}` : "/odeme")) return;
  const body = h("div", {}, loading());
  const bar = h("div", { class: "tw-scope buybar fixed left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0 z-30 lg:hidden", hidden: true });
  const fab = document.getElementById("assistant-fab"); // yapışık çubuğun üstüne binmesin
  // Adım göstergesi: Sepet → Adres → Ödeme → Onay (adres/ödeme alt adımları aşağıda go() ile değişir)
  const firstStep = offerId ? "Teklif" : orderId ? "Sipariş" : "Sepet";
  const stepper = h("div", { class: "mb-5" }, checkoutSteps(1, firstStep));
  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 pb-36 lg:pb-8 w-full" },
    h("div", { class: "mb-3 hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], offerId || orderId ? ["Mesajlarım", "#/mesajlar"] : ["Sepetim", "#/sepet"], ["Ödeme"])),
    h("h1", { class: "font-display text-2xl sm:text-3xl font-semibold text-ink mb-3" }, "Ödeme"),
    stepper,
    body), bar);

  // Sepetteki ürünlerin güncel hali; yalnız online ödeme alan satıcıların ürünleri
  const cart = offerId || orderId ? [] : cartItems();
  const ids = cart.map((i) => i.id);
  let fresh = [], info = {}, offers = {}, provinces = [], custom = null, ord = null;
  try {
    if (offerId) {
      // Özel sipariş: fiyat/kargo sunucudaki teklif kaydından gelir (ödemede sunucu yine kendi kaydını okur)
      custom = await getCustomOffer(offerId);
      [fresh, provinces] = await Promise.all([custom?.product_id ? getProductsByIds([custom.product_id]) : [], loadProvinces().catch(() => [])]);
    } else if (orderId) {
      // Sohbet siparişi: tutar sunucudaki sipariş kaydından gelir (ödemede sunucu yine kendi kaydını okur)
      [ord, provinces] = await Promise.all([getPayableOrder(orderId), loadProvinces().catch(() => [])]);
    } else {
    [fresh, provinces] = await Promise.all([getProductsByIds(ids), loadProvinces().catch(() => [])]);
    [info, offers] = await Promise.all([sellerInfo([...new Set(fresh.map((p) => p.seller_id))]), acceptedOffers(ids)]);
    }
  } catch (e) {
    console.error("[Ödeme]", e);
    reportError(e, { ctx: "odeme" });
    body.replaceChildren(h("div", { class: "rounded-none bg-surface border border-line p-6" }, emptyBlock("alert", "Bilgiler alınamadı", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: "inline-flex items-center justify-center px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", onclick: () => location.reload() }, "Yeniden dene"))));
    return;
  }
  const customLine = custom && custom.buyer_id === state.user.id && custom.status === "bekliyor" ? (() => {
    const p = fresh[0] || { id: custom.product_id, photos: [], category: null, title: custom.title };
    return { p: { ...p, title: custom.title }, qty: 1, delivery: custom.shipping_mode === "elden" ? "elden" : "kargo", unit: offerTotal(custom), custom: true };
  })() : null;
  // Sohbet siparişi kartla ödemeye uygun mu? (asıl denetim sunucudadır; burada yalnız doğru mesajı göstermek için)
  const orderWhy = !orderId ? null
    : !ord || ord.buyer_id !== state.user.id ? "Bu sipariş bulunamadı."
    : ord.payment_status === "odendi" ? "Bu sipariş zaten ödenmiş."
    : ord.payment_status === "iade" ? "Bu siparişin ödemesi iade edilmiş."
    : ord.payment_status !== "yok" ? "Bu sipariş kartla ödemeye uygun değil."
    : !["teklif", "anlasildi"].includes(ord.status) ? "Bu sipariş artık açık değil."
    : !ord.seller_agreed ? "Satıcı henüz “Anlaştık” demedi. Satıcı onayladığında kartla ödeyebilirsiniz."
    : !ord.seller_payout_ready ? "Bu satıcı henüz kartla ödeme almıyor."
    : !ord.products || ord.products.status !== "satista" ? "Bu ürün artık satışta değil."
    : Number(ord.products.stock ?? 1) < ord.quantity ? `Stokta ${ord.products.stock ?? 0} adet kaldı.`
    : !["elden", "kargo"].includes(ord.delivery) ? "Önce teslim şeklini (elden ya da kargo) satıcıyla netleştirin."
    : Number(ord.unit_price) * ord.quantity < 1 ? "Bu sipariş online ödenemez; satıcıya yazın." : null;
  const orderLine = orderId && !orderWhy
    ? { p: { ...ord.products, title: ord.item_title || ord.products.title }, qty: ord.quantity, delivery: ord.delivery, unit: Number(ord.unit_price), order: true } : null;
  const lines = orderId ? (orderLine ? [orderLine] : []) : offerId ? (customLine ? [customLine] : []) : cart.map((it) => {
    const p = fresh.find((x) => x.id === it.id);
    if (!p || p.status !== "satista" || p.seller_id === state.user.id || !info[p.seller_id]?.payout_ready) return null;
    const delivery = p.delivery === "ikisi" ? it.choice || "elden" : p.delivery;
    const unit = offers[p.id] ? Number(offers[p.id].amount) : Number(p.price);
    const qty = offers[p.id] ? 1 : Math.min(it.qty, p.stock == null ? it.qty : Math.max(1, Number(p.stock)));
    return { p, qty, delivery, unit };
  }).filter(Boolean);

  if (!lines.length && offerId) {
    const why = !custom || custom.buyer_id !== state.user.id ? "Bu teklif bulunamadı."
      : { satin_alindi: "Bu teklif zaten satın alınmış.", suresi_doldu: "Bu teklifin süresi doldu. Satıcıdan yeni bir teklif isteyebilirsiniz.", geri_cekildi: "Satıcı bu teklifi geri çekti.", reddedildi: "Bu teklifi daha önce kabul etmediniz.", kabul: "Bu teklif için bir ödeme zaten başlatılmış. Yarım kaldıysa birkaç dakika sonra tekrar deneyin." }[custom.status] || "Bu teklif şu an ödemeye uygun değil.";
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-none bg-surface border border-line p-6 sm:p-10" }, emptyBlock("alert", "Teklif ödemeye açık değil", why,
      h("a", { class: "inline-flex items-center justify-center px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: custom?.conversation_id && custom.buyer_id === state.user.id ? `#/sohbet/${custom.conversation_id}` : "#/mesajlar" }, "Sohbete dön"))));
    stepper.style.display = "none";
    return;
  }
  if (!lines.length && orderId) {
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-none bg-surface border border-line p-6 sm:p-10" }, emptyBlock("alert", "Sipariş kartla ödenemiyor", orderWhy,
      h("a", { class: "inline-flex items-center justify-center px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: ord?.conversation_id && ord.buyer_id === state.user.id ? `#/sohbet/${ord.conversation_id}` : "#/mesajlar" }, "Sohbete dön"))));
    stepper.style.display = "none";
    return;
  }
  if (!lines.length) {
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-none bg-surface border border-line p-6 sm:p-10" }, emptyBlock("cart", "Kartla ödenecek ürün yok",
      "Sepetinizdeki ürünlerin satıcıları kartla ödeme almıyor ya da ürünler artık satışta değil.",
      h("a", { class: "inline-flex items-center justify-center px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: "#/sepet" }, "Sepete dön"))));
    stepper.style.display = "none";
    return;
  }
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  // Kupon (yalnız sepetten kartla ödemede): burada gösterilen tutar ÖNİZLEMEDİR; iyzico'ya giden tutarı sunucu hesaplar.
  const cs = !offerId && !orderId ? couponState(() => lines.filter((l) => !offers[l.p.id]).map((l) => ({ product_id: l.p.id, qty: l.qty }))) : null;
  let discount = 0, total = subtotal;
  const recalc = () => {
    discount = cs && cs.valid ? Math.min(cs.discount, Math.max(0, subtotal - 1)) : 0;
    total = Math.round((subtotal - discount) * 100) / 100;
  };
  const hasCargo = lines.some((l) => l.delivery === "kargo");

  // ---------- Teslimat / fatura bilgileri (cihazda hatırlanır) ----------
  // Adres/telefon cihazda en çok 14 gün hatırlanır; süresi dolmuşsa silinir
  let saved = LS.get("address", {}) || {};
  if (typeof saved !== "object" || !saved.at || Date.now() - saved.at > 14 * 864e5) { saved = {}; LS.set("address", null); }
  const fullName = (state.profile?.full_name || "").trim().split(/\s+/);
  const f = {
    name: saved.name || fullName.slice(0, -1).join(" ") || fullName[0] || "",
    surname: saved.surname || (fullName.length > 1 ? fullName.at(-1) : ""),
    phone: saved.phone || "", city: saved.city || "", district: saved.district || "", line: saved.line || "",
  };
  const lbl = (id, text) => h("label", { for: id, class: "block text-sm font-medium text-ink mb-1.5" }, text);
  const errs = {}; // alan kimliği → alan altındaki hata mesajı
  const fieldErr = (id) => (errs[id] = h("p", { id: `${id}-err`, class: "mt-1.5 text-sm font-medium text-[#9A2E2E] m-0", hidden: true }));
  const setErr = (id, msg) => {
    const el = errs[id], ctl = document.getElementById(id);
    if (el) { el.textContent = msg || ""; el.hidden = !msg; }
    if (ctl) { ctl.setAttribute("aria-invalid", msg ? "true" : "false"); if (msg) ctl.setAttribute("aria-describedby", `${id}-err`); else ctl.removeAttribute("aria-describedby"); }
  };
  const input = (id, label, key, attrs = {}) => h("div", {},
    lbl(id, label),
    h("input", { class: FIELD, id, value: f[key], oninput: (e) => { f[key] = e.target.value; setErr(id, ""); }, ...attrs }),
    fieldErr(id));
  const ilceSel = h("select", { class: FIELD, id: "ad-ilce", onchange: (e) => { f.district = e.target.value; setErr("ad-ilce", ""); } });
  const drawIlce = () => {
    const prov = provinces.find((p) => p.n === f.city);
    ilceSel.replaceChildren(h("option", { value: "" }, "İlçe seçin"), ...(prov?.d || []).map((d) => h("option", { value: d, selected: d === f.district }, d)));
    ilceSel.disabled = !prov;
  };
  const ilSel = h("select", { class: FIELD, id: "ad-il", onchange: (e) => { f.city = e.target.value; f.district = ""; drawIlce(); setErr("ad-il", ""); setErr("ad-ilce", ""); } },
    h("option", { value: "" }, "İl seçin"), ...provinces.map((p) => h("option", { value: p.n, selected: p.n === f.city }, p.n)));
  drawIlce();

  let legalOk = false, step = 2, submitting = false; // step 2: adres, 3: ödeme
  const err = h("p", { class: "text-sm font-medium text-[#9A2E2E] bg-[#FDF0F0] p-3 rounded-none m-0", hidden: true, role: "alert", tabindex: "-1" });
  const payLabel = () => `${orderId ? "Ödemeyi tamamla" : "iyzico ile güvenli öde"} · ${formatPrice(total)}`;
  const BTN = "w-full rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover active:scale-[0.98] transition-all items-center justify-center gap-2 disabled:opacity-60";
  const nextBtn = h("button", { type: "button", class: `${BTN} min-h-[54px] hidden lg:inline-flex`, onclick: () => next() }, "Devam: ödeme adımı", icon("arrow-right", 18));
  const payBtn = h("button", { type: "submit", form: "odeme-form", class: `${BTN} min-h-[54px] hidden lg:inline-flex` }, ...withIcon("lock", payLabel()));
  const barBtn = h("button", { type: "button", class: `${BTN} min-h-[48px] inline-flex`, onclick: () => (step === 2 ? next() : form.requestSubmit()) });
  const barNote = h("div", { class: "text-xs text-muted" }, "Ödenecek tutar");
  function paintButtons() {
    if (submitting) return;
    payBtn.disabled = false; barBtn.disabled = false;
    payBtn.replaceChildren(...withIcon("lock", payLabel()));
    barBtn.replaceChildren(...(step === 2 ? ["Devam", icon("arrow-right", 18)] : withIcon("lock", orderId ? "Ödemeyi tamamla" : "Güvenli öde")));
    barNote.textContent = step === 2 ? "Toplam tutar" : "Ödenecek tutar";
  }

  // Alan doğrulaması: mesaj alanın altında, ilk hatalı alana odak
  const phoneOk = () => /^(\+?90|0)?5\d{9}$/.test(f.phone.replace(/\D/g, "").replace(/^0090/, "90"));
  const ADDR_CHECKS = () => [
    ["ad-name", f.name.trim().length < 2, "Lütfen adınızı yazın."],
    ["ad-surname", f.surname.trim().length < 2, "Lütfen soyadınızı yazın."],
    ["ad-phone", !phoneOk(), "Cep telefonunuzu 05xx xxx xx xx biçiminde yazın."],
    ["ad-il", !f.city, "Lütfen ilinizi seçin."],
    ["ad-ilce", !f.district, "Lütfen ilçenizi seçin."],
    ["ad-line", f.line.trim().length < 10, "Açık adresinizi yazın: mahalle, sokak ve kapı numarası."],
  ];
  function validateAddress() {
    let firstBad = null;
    for (const [id, bad, msg] of ADDR_CHECKS()) { setErr(id, bad ? msg : ""); if (bad && !firstBad) firstBad = id; }
    return firstBad;
  }
  const focusField = (id) => { const el = document.getElementById(id); el?.focus(); el?.scrollIntoView?.({ block: "center", behavior: "smooth" }); };
  function validateLegal() {
    setErr("legal-ok", legalOk ? "" : "Devam etmek için ön bilgilendirme formunu, sözleşmeyi ve iade koşullarını onaylamanız gerekiyor.");
    if (!legalOk) focusField("legal-ok");
    return legalOk;
  }

  const recap = h("div", { class: "p-4 rounded-none bg-surface border border-line text-sm text-ink/90 flex items-start justify-between gap-3" });
  function paintRecap() {
    recap.replaceChildren(
      h("div", { class: "min-w-0 space-y-0.5" },
        h("p", { class: "m-0 font-semibold text-ink" }, hasCargo ? "Teslimat adresi" : "Fatura bilgileri"),
        h("p", { class: "m-0 break-words" }, `${f.name.trim()} ${f.surname.trim()} · ${f.phone.trim()}`),
        h("p", { class: "m-0 break-words text-muted" }, `${f.line.trim()}, ${f.district} / ${f.city}`)),
      h("button", { type: "button", class: "shrink-0 min-h-[48px] px-3 -my-2 -mr-2 text-sm font-semibold text-wine underline", onclick: () => go(2) }, "Değiştir"));
  }

  const addrPanel = h("div", { class: "space-y-4" },
    h("h2", { id: "adres-baslik", tabindex: "-1", class: "font-display text-xl font-semibold text-ink flex items-center gap-2 focus:outline-none" }, h("span", { class: "text-wine" }, icon(hasCargo ? "truck" : "map-pin", 20)), hasCargo ? "Teslimat adresi" : "Fatura bilgileri"),
    hasCargo ? null : h("p", { class: "text-sm text-muted m-0" }, "Ürünler elden teslim edilecek. Adresiniz yalnızca fatura için iyzico'ya iletilir."),
    h("div", { class: "grid grid-cols-2 gap-3 sm:gap-4" }, input("ad-name", "Ad", "name", { autocomplete: "given-name", "aria-required": "true" }), input("ad-surname", "Soyad", "surname", { autocomplete: "family-name", "aria-required": "true" })),
    input("ad-phone", "Cep telefonu", "phone", { type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "05xx xxx xx xx", "aria-required": "true" }),
    h("div", { class: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
      h("div", {}, lbl("ad-il", "İl"), ilSel, fieldErr("ad-il")),
      h("div", {}, lbl("ad-ilce", "İlçe"), ilceSel, fieldErr("ad-ilce"))),
    h("div", {}, lbl("ad-line", "Açık adres"),
      h("textarea", { class: FIELD + " py-3", id: "ad-line", rows: 3, "aria-required": "true", autocomplete: "street-address", placeholder: "Mahalle, sokak, bina ve kapı numarası", oninput: (e) => { f.line = e.target.value; setErr("ad-line", ""); } }, f.line),
      fieldErr("ad-line")),
    hasCargo ? h("p", { class: "text-sm text-muted m-0" }, "Adresiniz yalnızca kargo ile gönderilecek ürünlerin satıcısına gösterilir.") : null,
    nextBtn);

  const payPanel = h("div", { class: "space-y-4", hidden: true },
    h("h2", { id: "odeme-baslik", tabindex: "-1", class: "font-display text-xl font-semibold text-ink flex items-center gap-2 focus:outline-none" }, h("span", { class: "text-wine" }, icon("lock", 20)), "Ödeme"),
    recap,
    cs ? couponBox(cs) : null,
    h("div", { class: "flex items-start gap-3 p-4 rounded-none border border-wine/30 bg-wine-soft text-sm text-ink leading-snug" },
      h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 20)),
      h("div", { class: "space-y-1" },
        h("p", { class: "m-0 font-semibold" }, "Kart bilgileriniz iyzico güvencesiyle işlenir."),
        h("p", { class: "m-0 text-ink/80" }, "Femoria kart bilgisini görmez ve saklamaz. Kartınızı iyzico'nun güvenli sayfasında girersiniz."))),
    h("div", {},
      h("label", { class: "flex items-start gap-3 p-3.5 min-h-[48px] rounded-none bg-surface border border-line cursor-pointer text-sm text-ink/90 leading-snug [&_a]:text-wine [&_a]:underline" },
        h("input", { type: "checkbox", id: "legal-ok", class: "w-6 h-6 mt-0 accent-wine shrink-0", "aria-required": "true", onchange: (e) => { legalOk = e.target.checked; if (legalOk) setErr("legal-ok", ""); } }),
        h("span", {}, h("a", { href: "#/yasal/on-bilgilendirme", target: "_blank", rel: "noopener" }, "Ön bilgilendirme formunu"), ", ", h("a", { href: "#/yasal/mesafeli-satis", target: "_blank", rel: "noopener" }, "mesafeli satış sözleşmesini"), " ve ", h("a", { href: "#/yasal/iade-politikasi", target: "_blank", rel: "noopener" }, "iade koşullarını"), " okudum, kabul ediyorum.")),
      fieldErr("legal-ok")),
    h("a", { href: "#/yasal/iade-politikasi", target: "_blank", rel: "noopener", class: "inline-flex items-center gap-2 min-h-[48px] text-sm font-semibold text-wine underline" }, icon("receipt", 16), "İade ve cayma hakkı bilgisi"),
    err,
    payBtn,
    h("div", { class: "space-y-2 text-sm text-muted bg-surface p-4 rounded-none" },
      h("p", { class: "flex items-start gap-2 m-0 font-medium text-ink" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("wallet", 16)), "Sıradaki adım: iyzico'nun güvenli sayfasında kartınızla ödersiniz."),
      orderId ? h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("receipt", 16)), "Sohbetteki sipariş kartınız ödenir; yeni sipariş açılmaz.") : null,
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("lock", 16)), "Paranız, ürünü teslim aldığınızı onaylayana kadar satıcıya geçmez.")),
    h("button", { type: "button", class: "inline-flex items-center gap-1.5 min-h-[48px] text-sm font-semibold text-muted hover:text-wine", onclick: () => go(2) }, icon("chevron-left", 16), "Adresi düzenle"));

  function go(n) {
    step = n;
    addrPanel.hidden = n !== 2; payPanel.hidden = n !== 3;
    stepper.replaceChildren(checkoutSteps(n === 2 ? 1 : 2, firstStep));
    if (n === 3) paintRecap();
    paintButtons();
    window.scrollTo?.({ top: 0, behavior: "smooth" });
    document.getElementById(n === 2 ? "adres-baslik" : "odeme-baslik")?.focus({ preventScroll: true });
  }
  function next() {
    const bad = validateAddress();
    if (bad) { focusField(bad); return; }
    LS.set("address", { ...f, at: Date.now() });
    go(3);
  }

  const form = h("form", { id: "odeme-form", class: "lg:col-span-7 rounded-none border border-line bg-white p-4 sm:p-6", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (submitting) return; // çift dokunuş / çift Enter ile ikinci ödeme oturumu açılmasın
    if (step === 2) return next(); // Enter: adres adımından ödeme adımına geç
    err.hidden = true;
    const bad = validateAddress();
    if (bad) { go(2); focusField(bad); return; }
    if (!validateLegal()) return;
    LS.set("address", { ...f, at: Date.now() });
    submitting = true;
    payBtn.disabled = true; barBtn.disabled = true;
    payBtn.replaceChildren("Güvenli ödeme sayfası açılıyor…"); barBtn.replaceChildren("Açılıyor…");
    try {
      const res = offerId ? await startOfferCheckout(offerId, f)
        : orderId ? await startOrderCheckout(orderId, f)
        : await startCouponCheckout(lines.map((l) => ({ product_id: l.p.id, qty: l.qty, delivery: l.delivery })), f, cs?.codeToSend()); // yalnız KOD gider, tutar değil
      LS.set("pending_checkout", { id: res.checkout_id, products: offerId || orderId ? [] : lines.map((l) => l.p.id), at: Date.now() }); // teklifle ödemede sepet ürünleri düşmez
      track("checkout_started", { items: lines.length, total });
      const payUrl = safePaymentUrl(res.payment_page_url); // yalnız iyzico'ya (https) yönlendir
      if (!payUrl) throw new Error("Ödeme sayfası açılamadı. Lütfen yeniden deneyin.");
      // Onay kaydı (hangi sürüm, ne zaman): en çok 2 sn beklenir, başarısızlık ödemeyi engellemez
      await Promise.race([
        Promise.all(["on_bilgilendirme", "mesafeli_satis", "iade"].map((k) => recordConsent(k, LEGAL_VERSION, res.checkout_id))),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
      location.href = payUrl; // iyzico ödeme sayfası
    } catch (e2) {
      reportError(e2, { ctx: "odeme" });
      submitting = false;
      err.textContent = e2.message || "Ödeme başlatılamadı. Birazdan yeniden deneyin. Kartınızdan para çekilmedi.";
      err.hidden = false;
      cs?.revalidate(); // sunucu kuponu reddettiyse önizleme de güncellensin
      err.focus({ preventScroll: true }); err.scrollIntoView?.({ block: "center", behavior: "smooth" });
      paintButtons();
    }
  } }, addrPanel, payPanel);
  paintButtons();

  // Toplam metinleri tek yerden güncellenir (kupon uygulanınca / kaldırılınca)
  const totalEls = [];
  const totalText = () => { const el = h("span", {}, formatPrice(total)); totalEls.push(el); return el; };
  const discountRow = h("div", { class: "flex justify-between text-[#275633]", hidden: true, "data-discount": "" });
  function paintTotals() {
    recalc();
    for (const el of totalEls) el.textContent = formatPrice(total);
    discountRow.hidden = !(discount > 0);
    discountRow.replaceChildren(h("span", {}, cs?.auto ? "İlk sipariş indirimi" : `Kupon (${cs?.code || ""})`), h("span", { class: "tabular-nums font-semibold" }, `−${formatPrice(discount)}`));
    paintButtons();
  }
  const sumRow = (l, v) => h("div", { class: "flex justify-between text-muted" }, h("span", {}, l), h("span", { class: "tabular-nums font-medium text-ink" }, v));
  const nItems = lines.reduce((n, l) => n + l.qty, 0);
  const summary = h("details", { class: "lg:col-span-5 lg:order-last order-first rounded-none border border-line bg-white p-4 sm:p-6 lg:sticky lg:top-32 [&>summary]:list-none [&>summary::-webkit-details-marker]:hidden group", "aria-label": "Sipariş özeti", open: window.innerWidth >= 1024 },
    h("summary", { class: "flex items-center justify-between gap-3 cursor-pointer min-h-[44px] -my-1" },
      h("span", { class: "font-display text-lg font-semibold text-ink" }, `Sipariş özeti · ${nItems} ürün`),
      h("span", { class: "flex items-center gap-2 text-wine font-bold tabular-nums" }, totalText(), icon("chevron-down", 18))),
    h("div", { class: "space-y-5 pt-4" },
    h("div", { class: "space-y-3" }, lines.map((l) => h("div", { class: "flex items-center gap-3" },
      h("span", { class: "w-14 h-14 rounded-none overflow-hidden bg-surface border border-line shrink-0 flex items-center justify-center text-muted", "aria-hidden": "true" },
        l.p.photos?.[0] ? h("img", { src: photoUrl(l.p.photos[0]), alt: "", class: "w-full h-full object-cover" }) : icon(categoryIconName(l.p.category), 20)),
      h("span", { class: "flex-1 min-w-0 text-sm" }, h("strong", { class: "block font-semibold text-ink truncate" }, l.p.title),
        h("span", { class: "text-muted" }, `${l.qty} adet · ${l.delivery === "kargo" ? "Kargo" : "Elden teslim"}${l.custom ? " · özel sipariş" : ""}${l.order ? " · sohbet siparişi" : ""}${offers[l.p.id] ? " · teklif fiyatı" : ""}`)),
      h("strong", { class: "font-semibold text-ink tabular-nums shrink-0" }, formatPrice(l.custom ? custom.price : l.unit * l.qty))))),
    h("div", { class: "pt-3 border-t border-line space-y-2 text-base" },
      sumRow("Ara toplam", formatPrice(subtotal)),
      discountRow,
      orderId ? sumRow("Teslim", hasCargo ? "Kargo" : "Elden teslim") : offerId ? sumRow("Kargo", shippingText(custom)) : sumRow("Kargo", hasCargo ? "Fiyata dahil" : "Elden teslim, ücretsiz"),
      sumRow("Komisyon", "Size yansımaz"),
      offerId ? sumRow("Hazırlık", `${custom.ready_days} gün`) : null,
      offerId ? sumRow("Teklif geçerliliği", `${leftText(custom.seconds_left)} kaldı`) : null,
      h("div", { class: "pt-3 border-t border-line flex justify-between items-baseline" },
        h("span", { class: "text-lg font-semibold text-ink" }, "Ödenecek tutar"), h("span", { class: "text-2xl font-bold text-wine tabular-nums" }, totalText()))),
    !offerId && !orderId && cart.length > lines.length ? h("p", { class: "text-sm text-muted m-0" },
      "Sepetinizdeki diğer ürünlerin satıcıları kartla ödeme almıyor; onlar sepette kalır.") : null,
  ));
  bar.hidden = false; if (fab) fab.style.display = "none";
  bar.replaceChildren(h("div", { class: "bg-white/95 backdrop-blur-md border-t border-line shadow-[0_-4px_16px_rgba(110,30,57,0.08)] px-4 py-2.5 md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] flex items-center gap-3" },
    h("div", { class: "leading-tight min-w-0" }, barNote, h("div", { class: "text-xl font-bold text-wine tabular-nums" }, totalText())),
    h("div", { class: "flex-1 min-w-0" }, barBtn)));

  body.replaceChildren(h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start" }, form, summary));
  const offCoupon = cs ? cs.onChange(paintTotals) : () => {};
  cs?.refresh();
  const unKb = hideBarOnKeyboard(bar, body); // klavye açılınca yapışık çubuk alanların üstüne binmesin
  return () => { unKb(); offCoupon(); bar.remove(); if (fab) fab.style.display = ""; };
}
