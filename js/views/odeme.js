// Ödeme — sepetteki online ödenebilir ürünler için teslimat bilgileri + iyzico güvenli ödeme sayfası.
// Kart bilgileri Femoria'ya gelmez; iyzico'nun sayfasında girilir. Para, alıcı ürünü teslim aldığını
// onaylayana kadar iyzico'da bekler (emanet), sonra satıcıya geçer.
import { h, loading, emptyState, toast, icon, withIcon, formatPrice, safePaymentUrl } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state, LS } from "../store.js";
import { getProductsByIds, sellerInfo, acceptedOffers, photoUrl, startCheckout, track } from "../api.js";
import { breadcrumb } from "../components.js";
import { cartItems } from "../cart.js";
import { requireAuth } from "../router.js";
import { loadProvinces } from "../tr-locations.js";

const FIELD = "w-full min-h-[48px] px-4 rounded-xl border border-line bg-white text-base text-ink focus:outline-none focus:border-wine disabled:opacity-60";

export default async function render(root) {
  if (!requireAuth("/odeme")) return;
  const body = h("div", {}, loading());
  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full" },
    h("div", { class: "mb-4" }, breadcrumb(["Ana sayfa", "#/"], ["Sepetim", "#/sepet"], ["Ödeme"])),
    h("h1", { class: "font-display text-3xl font-semibold text-ink mb-6" }, "Ödeme"),
    body));

  // Sepetteki ürünlerin güncel hali; yalnız online ödeme alan satıcıların ürünleri
  const cart = cartItems();
  const ids = cart.map((i) => i.id);
  let fresh = [], info = {}, offers = {}, provinces = [];
  try {
    [fresh, provinces] = await Promise.all([getProductsByIds(ids), loadProvinces().catch(() => [])]);
    [info, offers] = await Promise.all([sellerInfo([...new Set(fresh.map((p) => p.seller_id))]), acceptedOffers(ids)]);
  } catch (e) {
    console.error("[Ödeme]", e);
    body.replaceChildren(h("div", { class: "rounded-2xl bg-surface border border-line p-6" }, emptyState("alert", "Bilgiler alınamadı", "İnternet bağlantınızı kontrol edip sayfayı yenileyin.")));
    return;
  }
  const lines = cart.map((it) => {
    const p = fresh.find((x) => x.id === it.id);
    if (!p || p.status !== "satista" || p.seller_id === state.user.id || !info[p.seller_id]?.payout_ready) return null;
    const delivery = p.delivery === "ikisi" ? it.choice || "elden" : p.delivery;
    const unit = offers[p.id] ? Number(offers[p.id].amount) : Number(p.price);
    const qty = offers[p.id] ? 1 : Math.min(it.qty, p.stock == null ? it.qty : Math.max(1, Number(p.stock)));
    return { p, qty, delivery, unit };
  }).filter(Boolean);

  if (!lines.length) {
    body.replaceChildren(h("div", { class: "max-w-2xl mx-auto rounded-2xl bg-surface border border-line p-6 sm:p-10" }, emptyState("cart", "Online ödenecek ürün yok",
      "Sepetinizdeki ürünlerin satıcıları henüz online ödeme almıyor ya da ürünler satışta değil.",
      h("a", { class: "inline-flex items-center justify-center px-7 min-h-[48px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover", href: "#/sepet" }, "Sepete dön"))));
    return;
  }
  const total = lines.reduce((s, l) => s + l.unit * l.qty, 0);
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
  const input = (id, label, key, attrs = {}) => h("div", {},
    lbl(id, label),
    h("input", { class: FIELD, id, value: f[key], oninput: (e) => (f[key] = e.target.value), ...attrs }));
  const ilceSel = h("select", { class: FIELD, id: "ad-ilce", onchange: (e) => (f.district = e.target.value) });
  const drawIlce = () => {
    const prov = provinces.find((p) => p.n === f.city);
    ilceSel.replaceChildren(h("option", { value: "" }, "İlçe seçin"), ...(prov?.d || []).map((d) => h("option", { value: d, selected: d === f.district }, d)));
    ilceSel.disabled = !prov;
  };
  const ilSel = h("select", { class: FIELD, id: "ad-il", onchange: (e) => { f.city = e.target.value; f.district = ""; drawIlce(); } },
    h("option", { value: "" }, "İl seçin"), ...provinces.map((p) => h("option", { value: p.n, selected: p.n === f.city }, p.n)));
  drawIlce();

  let legalOk = false;
  const err = h("p", { class: "text-sm font-medium text-[#9A2E2E] bg-[#FDF0F0] p-3 rounded-xl m-0", hidden: true, role: "alert" });
  const payBtn = h("button", { type: "submit", class: "w-full min-h-[54px] rounded-full bg-wine text-white text-base font-semibold hover:bg-wine-hover transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60" }, ...withIcon("lock", `iyzico ile güvenli öde · ${formatPrice(total)}`));

  let submitting = false;
  const form = h("form", { class: "lg:col-span-7 rounded-2xl border border-line bg-white p-5 sm:p-6 space-y-4", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (submitting) return; // çift dokunuş / çift Enter ile ikinci ödeme oturumu açılmasın
    err.hidden = true;
    const phoneOk = /^(\+?90|0)?5\d{9}$/.test(f.phone.replace(/\D/g, "").replace(/^0090/, "90"));
    const problem = f.name.trim().length < 2 || f.surname.trim().length < 2 ? "Ad ve soyadınızı yazın."
      : !phoneOk ? "Cep telefonunuzu 05xx xxx xx xx biçiminde yazın."
      : !f.city || !f.district ? "İl ve ilçe seçin."
      : f.line.trim().length < 10 ? "Açık adresinizi yazın (mahalle, sokak, kapı no)." : null;
    const problem2 = problem || (!legalOk ? "Devam etmek için sözleşme ve iade koşullarını kabul edin." : null);
    if (problem2) { err.textContent = problem2; err.hidden = false; return; }
    LS.set("address", { ...f, at: Date.now() });
    submitting = true;
    payBtn.disabled = true;
    payBtn.replaceChildren("Güvenli ödeme sayfası açılıyor…");
    try {
      const res = await startCheckout(lines.map((l) => ({ product_id: l.p.id, qty: l.qty, delivery: l.delivery })), f);
      LS.set("pending_checkout", { id: res.checkout_id, products: lines.map((l) => l.p.id), at: Date.now() });
      track("checkout_started", { items: lines.length, total });
      const payUrl = safePaymentUrl(res.payment_page_url); // yalnız iyzico'ya (https) yönlendir
      if (!payUrl) throw new Error("Ödeme sayfası adresi geçersiz. Lütfen tekrar deneyin.");
      location.href = payUrl; // iyzico ödeme sayfası
    } catch (e2) {
      submitting = false;
      err.textContent = e2.message || "Ödeme başlatılamadı.";
      err.hidden = false;
      payBtn.disabled = false;
      payBtn.replaceChildren(...withIcon("lock", `iyzico ile güvenli öde · ${formatPrice(total)}`));
    }
  } },
    h("h2", { class: "font-display text-xl font-semibold text-ink" }, hasCargo ? "Teslimat ve fatura adresi" : "Fatura bilgileri"),
    hasCargo ? null : h("p", { class: "text-sm text-muted m-0" }, "Ürünler elden teslim edilecek; adresiniz yalnızca fatura için iyzico'ya iletilir."),
    h("div", { class: "grid grid-cols-1 sm:grid-cols-2 gap-4" }, input("ad-name", "Ad", "name", { autocomplete: "given-name" }), input("ad-surname", "Soyad", "surname", { autocomplete: "family-name" })),
    input("ad-phone", "Cep telefonu", "phone", { type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "05xx xxx xx xx" }),
    h("div", { class: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
      h("div", {}, lbl("ad-il", "İl"), ilSel),
      h("div", {}, lbl("ad-ilce", "İlçe"), ilceSel)),
    h("div", {}, lbl("ad-line", "Açık adres"),
      h("textarea", { class: FIELD + " py-3", id: "ad-line", rows: 3, placeholder: "Mahalle, sokak, bina ve kapı numarası", oninput: (e) => (f.line = e.target.value) }, f.line)),
    hasCargo ? h("p", { class: "text-sm text-muted m-0" }, "Adresiniz yalnızca kargo ile gönderilecek ürünlerin satıcısına gösterilir.") : null,
    h("label", { class: "flex items-start gap-3 p-3.5 rounded-xl bg-surface border border-line cursor-pointer text-sm text-ink/90 leading-snug [&_a]:text-wine [&_a]:underline" },
      h("input", { type: "checkbox", id: "legal-ok", class: "w-5 h-5 mt-0.5 accent-wine shrink-0", onchange: (e) => (legalOk = e.target.checked) }),
      h("span", {}, "", h("a", { href: "#/yasal/mesafeli-satis", target: "_blank", rel: "noopener" }, "Ön bilgilendirme ve mesafeli satış sözleşmesini"), " ve ", h("a", { href: "#/yasal/iade-politikasi", target: "_blank", rel: "noopener" }, "iade koşullarını"), " okudum, kabul ediyorum.")),
    err,
    payBtn,
    h("div", { class: "space-y-2 text-sm text-muted bg-surface p-4 rounded-xl" },
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 16)), "Kart bilgileriniz Femoria'ya gelmez; iyzico'nun güvenli sayfasında girilir."),
      h("p", { class: "flex items-start gap-2 m-0" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("lock", 16)), "Paranız, ürünü teslim aldığınızı onaylayana kadar satıcıya geçmez.")),
  );

  const sumRow = (l, v) => h("div", { class: "flex justify-between text-muted" }, h("span", {}, l), h("span", { class: "tabular-nums font-medium text-ink" }, v));
  const summary = h("aside", { class: "lg:col-span-5 rounded-2xl border border-line bg-white p-6 space-y-5 lg:sticky lg:top-32", "aria-label": "Sipariş özeti" },
    h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Sipariş özeti"),
    h("div", { class: "space-y-3" }, lines.map((l) => h("div", { class: "flex items-center gap-3" },
      h("span", { class: "w-14 h-14 rounded-xl overflow-hidden bg-surface border border-line shrink-0 flex items-center justify-center text-muted", "aria-hidden": "true" },
        l.p.photos?.[0] ? h("img", { src: photoUrl(l.p.photos[0]), alt: "", class: "w-full h-full object-cover" }) : icon(categoryIconName(l.p.category), 20)),
      h("span", { class: "flex-1 min-w-0 text-sm" }, h("strong", { class: "block font-semibold text-ink truncate" }, l.p.title),
        h("span", { class: "text-muted" }, `${l.qty} adet · ${l.delivery === "kargo" ? "Kargo" : "Elden teslim"}${offers[l.p.id] ? " · teklif fiyatı" : ""}`)),
      h("strong", { class: "font-semibold text-ink tabular-nums shrink-0" }, formatPrice(l.unit * l.qty))))),
    h("div", { class: "pt-3 border-t border-line space-y-2 text-base" },
      sumRow("Kargo", hasCargo ? "Satıcıdan, fiyata dahil" : "—"),
      h("div", { class: "pt-3 border-t border-line flex justify-between items-baseline" },
        h("span", { class: "text-lg font-semibold text-ink" }, "Ödenecek tutar"), h("span", { class: "text-2xl font-bold text-wine tabular-nums" }, formatPrice(total)))),
    cart.length > lines.length ? h("p", { class: "text-sm text-muted m-0" },
      "Sepetinizdeki diğer ürünlerin satıcıları online ödeme almıyor; onlar sepette kalır.") : null,
  );

  body.replaceChildren(h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" }, form, summary));
}
