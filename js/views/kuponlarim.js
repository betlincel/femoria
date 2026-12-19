// Kuponlarım — satıcı kendi indirim kodlarını oluşturur / kapatır. İndirim SATICININ payından düşer; Femoria komisyonu
// indirimli tutar üzerinden alınır. Değer sınırları sunucuda zorunludur (yüzde 1–50; tutar en ucuz ürün fiyatının en çok %50'si).
import { h, loading, toast, icon, formatPrice, ask, emptyState } from "../ui.js";
import { state } from "../store.js";
import { pageTitle } from "../components.js";
import { myCoupons, createCoupon, setCouponActive, myProducts } from "../api.js";
import { requireAuth } from "../router.js";

const FIELD = "w-full min-h-[52px] px-4 rounded-none border border-line bg-white text-base text-ink focus:outline-none focus:border-wine focus-visible:ring-2 focus-visible:ring-wine/25 disabled:opacity-60";
const PILL = "inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full text-base font-semibold transition-colors disabled:opacity-60";
const PRIMARY = `${PILL} bg-wine text-white hover:bg-wine-hover`;
const SECONDARY = `${PILL} border border-wine text-wine hover:bg-wine-soft`;
const TR = { ç: "C", ğ: "G", ı: "I", i: "I", ö: "O", ş: "S", ü: "U", Ç: "C", Ğ: "G", İ: "I", I: "I", Ö: "O", Ş: "S", Ü: "U" };
const asciiUpper = (t) => String(t || "").replace(/[çğıiöşüÇĞİIÖŞÜ]/g, (c) => TR[c]).toUpperCase().replace(/[^A-Z0-9-]/g, "");
// Yeni kupon kodu: 5–20 karakter, A–Z 0–9 ve tire (başta/sonda tire yok). Sunucuda da zorunludur (coupons_guard).
const CODE_OK = /^[A-Z0-9][A-Z0-9-]{3,18}[A-Z0-9]$/;
const MAX_PCT_MSG = "İndirim ürün fiyatının en çok %50'si kadar olabilir";
const trTl = (n) => `${Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ₺`;

const fmtDate = (iso) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const label = (c) => (c.type === "yuzde" ? `%${Number(c.value)} indirim` : `${formatPrice(c.value)} indirim`);

function statusOf(c) {
  if (!c.active) return ["Pasif", "bg-surface text-muted border border-line"];
  if (c.expires_at && new Date(c.expires_at) <= new Date()) return ["Süresi doldu", "bg-surface text-muted border border-line"];
  if (c.max_uses != null && c.used_count >= c.max_uses) return ["Kullanım doldu", "bg-surface text-muted border border-line"];
  if (new Date(c.starts_at) > new Date()) return ["Yakında başlıyor", "bg-[#FFF4DC] text-[#8A5A00]"];
  return ["Aktif", "bg-[#EFF5F0] text-[#275633]"];
}

// Sunucudan gelen teknik hata yerine anlaşılır Türkçe
function friendly(e) {
  const m = String(e?.message || "");
  if (e?.code === "23505" && /auto/i.test(`${e.message} ${e.details}`)) return "Zaten etkin bir otomatik ilk sipariş kuponunuz var. Önce onu kapatın.";
  if (e?.code === "23505") return "Bu kodu daha önce kullandınız. Başka bir kod seçin.";
  if (e?.code === "23514") return "Değerler geçersiz: yüzde 1 ile 50 arasında tam sayı olmalı; tutar sıfırdan büyük ve ürün fiyatının en çok %50'si olmalı; kod 5–20 karakter olmalı; otomatik uygulama yalnız ilk sipariş kuponunda olur.";
  if (e?.code === "42501") return "Bu işlem için yetkiniz yok. Giriş yaptığınızdan emin olun.";
  if (m && /[a-zçğıöşü]/i.test(m) && !/violates|constraint|row-level|policy|jwt|fetch|network|PGRST/i.test(m)) return m;
  return "Kupon kaydedilemedi. Bilgilerinizi kontrol edip tekrar deneyin.";
}

export default async function render(root) {
  if (!requireAuth("/kuponlarim")) return;
  root.className = "app app-wide";
  root.append(pageTitle("Kuponlarım", { back: "/satici" }));
  const wrap = h("div", { class: "tw-scope mx-auto flex max-w-5xl flex-col gap-4 pb-6 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8" });
  const listEl = h("section", { class: "flex min-w-0 flex-col gap-3 lg:order-1" }, loading());
  root.append(wrap);

  // ---------- Form ----------
  const f = { code: "", type: "yuzde", value: "10", min_basket: "", max_uses: "", expires: "", first_order_only: false, auto_apply: false };
  const err = h("p", { class: "m-0 bg-[#FDF0F0] p-3 text-sm font-medium text-[#9A2E2E]", hidden: true, role: "alert" });
  const codeIn = h("input", { class: `${FIELD} uppercase tracking-wide`, id: "k-kod", maxlength: "20", autocomplete: "off", autocapitalize: "characters", placeholder: "ör. HOSGELDIN10", oninput: (e) => { f.code = asciiUpper(e.target.value); e.target.value = f.code; } });
  const valueIn = h("input", { class: FIELD, id: "k-deger", type: "number", inputmode: "decimal", min: "1", step: "1", value: f.value, oninput: (e) => { f.value = e.target.value; } });
  const valueLbl = h("label", { for: "k-deger", class: "mb-1.5 block text-sm font-medium text-ink" }, "İndirim yüzdesi (1–50)");
  const typeBtns = [["yuzde", "Yüzde (%)"], ["tutar", "Tutar (₺)"]].map(([v, l]) => h("button", { type: "button", role: "radio", "data-type": v, onclick: () => setType(v),
    class: "min-h-[48px] flex-1 rounded-full border px-4 text-sm font-semibold transition-colors" }, l));
  function setType(v) {
    f.type = v;
    typeBtns.forEach((b) => { const on = b.dataset.type === v; b.setAttribute("aria-checked", String(on)); b.className = `min-h-[48px] flex-1 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-wine bg-wine-soft text-wine" : "border-line bg-white text-ink hover:border-wine"}`; });
    valueLbl.textContent = v === "yuzde" ? "İndirim yüzdesi (1–50)" : "İndirim tutarı (₺)";
    valueIn.step = v === "yuzde" ? "1" : "0.5"; valueIn.max = v === "yuzde" ? "50" : "";
  }
  const minIn = h("input", { class: FIELD, id: "k-min", type: "number", inputmode: "decimal", min: "1", placeholder: "Boş: sınır yok", oninput: (e) => { f.min_basket = e.target.value; } });
  const maxIn = h("input", { class: FIELD, id: "k-limit", type: "number", inputmode: "numeric", min: "1", step: "1", placeholder: "Boş: sınırsız", oninput: (e) => { f.max_uses = e.target.value; } });
  const dateIn = h("input", { class: FIELD, id: "k-bitis", type: "date", oninput: (e) => { f.expires = e.target.value; } });
  const firstChk = h("input", { type: "checkbox", id: "k-ilk", class: "mt-0 h-6 w-6 shrink-0 accent-wine", onchange: (e) => { f.first_order_only = e.target.checked; autoWrap.hidden = !f.first_order_only; if (!f.first_order_only) { f.auto_apply = false; autoChk.checked = false; } } });
  const autoChk = h("input", { type: "checkbox", id: "k-oto", class: "mt-0 h-6 w-6 shrink-0 accent-wine", onchange: (e) => { f.auto_apply = e.target.checked; } });
  const check = (input, title, sub) => h("label", { class: "flex min-h-[48px] cursor-pointer items-start gap-3 border border-line bg-surface p-3.5 text-sm leading-snug text-ink" },
    input, h("span", {}, h("strong", { class: "block font-semibold" }, title), h("span", { class: "text-muted" }, sub)));
  const autoWrap = h("div", { hidden: true }, check(autoChk, "Otomatik uygula (kod girmeden)", "Yeni müşteri sepete ürününüzü koyunca indirim kendiliğinden uygulanır; ürün sayfanızda \"İlk siparişe indirim\" rozeti görünür. Kapalıysa kodu müşteriye siz iletirsiniz."));

  function fill(t) {
    Object.assign(f, t);
    codeIn.value = f.code; valueIn.value = f.value; minIn.value = f.min_basket; maxIn.value = f.max_uses; dateIn.value = f.expires;
    firstChk.checked = f.first_order_only; autoChk.checked = f.auto_apply; autoWrap.hidden = !f.first_order_only;
    setType(f.type);
  }
  const inDays = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const suggest = () => {
    const first = asciiUpper((state.profile?.full_name || "").trim().split(/\s+/)[0]).replace(/-/g, "").slice(0, 8);
    const num = f.type === "yuzde" ? String(Math.round(Number(f.value) || 10)) : "";
    let c = `${first}${num}`;
    if (c.length < 5) c = `${first}INDIRIM${num}`; // en az 5 karakter
    return c.slice(0, 20);
  };
  // En ucuz yayındaki ürün fiyatı (yalnız önizleme; kural sunucuda zorunlu). Yüklenemezse null: sunucu mesajı gösterilir.
  let minPrice = null;
  myProducts().then((ps) => { const v = (ps || []).filter((p) => p.status === "satista").map((p) => Number(p.price)).filter((x) => x > 0); if (v.length) minPrice = Math.min(...v); }).catch(() => {});
  const fixedCap = (minBasket) => {
    if (minPrice == null) return null;
    let cap = Math.floor(minPrice * 50) / 100;
    if (minBasket > 0) cap = Math.min(cap, Math.floor(minBasket * 50) / 100);
    return cap;
  };

  const submit = h("button", { type: "submit", class: `${PRIMARY} w-full` }, icon("plus", 18), "Kuponu oluştur");
  const form = h("form", { class: "flex flex-col gap-4 border border-line bg-white p-4 sm:p-6 lg:order-2", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    err.hidden = true;
    const value = Number(String(f.value).replace(",", "."));
    const cap = f.type === "tutar" ? fixedCap(Number(f.min_basket) || 0) : null;
    const bad = !CODE_OK.test(f.code) ? "Kod 5–20 karakter olmalı; yalnız harf (Türkçe karakter olmadan), rakam ve tire kullanın."
      : !(value > 0) ? "İndirim değerini yazın."
      : f.type === "yuzde" && !(Number.isInteger(value) && value >= 1 && value <= 50) ? "Yüzde 1 ile 50 arasında tam sayı olmalı."
      : f.type === "tutar" && cap != null && value > cap ? `${MAX_PCT_MSG}${f.min_basket ? " (minimum sepet tutarının da en çok %50'si)" : ""}. Bu kupon için en fazla ${trTl(cap)} girebilirsiniz.`
      : f.min_basket && !(Number(f.min_basket) > 0) ? "Minimum sepet tutarı sıfırdan büyük olmalı."
      : f.max_uses && !(Number.isInteger(Number(f.max_uses)) && Number(f.max_uses) > 0) ? "Kullanım limiti 1 ya da daha büyük bir tam sayı olmalı."
      : f.expires && new Date(`${f.expires}T23:59:59+03:00`) <= new Date() ? "Bitiş tarihi bugünden sonra olmalı." : null;
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    submit.disabled = true;
    try {
      await createCoupon({
        code: f.code, type: f.type, value, min_basket: f.min_basket ? Number(f.min_basket) : null, max_uses: f.max_uses ? Number(f.max_uses) : null,
        first_order_only: f.first_order_only, auto_apply: f.first_order_only && f.auto_apply, expires_at: f.expires ? new Date(`${f.expires}T23:59:59+03:00`).toISOString() : null,
      });
      toast("Kupon oluşturuldu.");
      fill({ code: "", type: "yuzde", value: "10", min_basket: "", max_uses: "", expires: "", first_order_only: false, auto_apply: false });
      await load();
    } catch (e2) { err.textContent = friendly(e2); err.hidden = false; }
    submit.disabled = false;
  } },
    h("div", { class: "flex items-center justify-between gap-3" },
      h("h2", { class: "m-0 font-display text-xl font-semibold text-ink" }, "Yeni kupon")),
    h("button", { type: "button", class: `${SECONDARY} w-full`, "data-template": "yeni-musteri",
      onclick: () => fill({ code: "YENI10", type: "yuzde", value: "10", min_basket: "", max_uses: "", expires: inDays(30), first_order_only: true, auto_apply: true }) },
      icon("sparkles", 18), "Yeni müşteriye %10"),
    h("div", {}, h("label", { for: "k-kod", class: "mb-1.5 block text-sm font-medium text-ink" }, "Kupon kodu"),
      h("div", { class: "flex gap-2" }, codeIn, h("button", { type: "button", class: `${SECONDARY} shrink-0 px-4`, onclick: () => { f.code = suggest(); codeIn.value = f.code; } }, "Öner")),
      h("p", { class: "mt-1.5 text-sm text-muted m-0" }, "Müşteri bu kodu sepette yazar. Harf, rakam ve tire; 5–20 karakter.")),
    h("div", { role: "radiogroup", "aria-label": "İndirim türü", class: "flex gap-2" }, ...typeBtns),
    h("div", {}, valueLbl, valueIn,
      h("p", { class: "mt-1.5 text-sm text-muted m-0" }, "İndirim sizin payınızdan düşer; Femoria komisyonu indirimli tutar üzerinden alınır. Tutar kuponunda indirim ürün fiyatının en çok %50'si kadar olabilir.")),
    h("div", { class: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1" },
      h("div", {}, h("label", { for: "k-min", class: "mb-1.5 block text-sm font-medium text-ink" }, "Minimum sepet tutarı (₺)"), minIn),
      h("div", {}, h("label", { for: "k-limit", class: "mb-1.5 block text-sm font-medium text-ink" }, "Toplam kullanım limiti"), maxIn)),
    h("div", {}, h("label", { for: "k-bitis", class: "mb-1.5 block text-sm font-medium text-ink" }, "Bitiş tarihi"), dateIn,
      h("p", { class: "mt-1.5 text-sm text-muted m-0" }, "Boş bırakırsanız siz kapatana kadar geçerli olur.")),
    check(firstChk, "Sadece ilk siparişte geçerli", "Daha önce Femoria'dan ödeme yapmamış alıcılar kullanabilir."),
    autoWrap,
    err, submit);
  fill(f);

  // ---------- Liste ----------
  async function load() {
    let rows;
    try { rows = await myCoupons(); }
    catch (e) { console.error("[Kuponlar]", e); listEl.replaceChildren(h("div", { class: "border border-line bg-surface p-6" }, emptyState("alert", "Kuponlar yüklenemedi", "Bir süre sonra tekrar deneyin."))); return; }
    listEl.replaceChildren(
      h("h2", { class: "m-0 font-display text-xl font-semibold text-ink" }, "Kuponlarım"),
      ...(rows.length ? rows.map(card) : [h("div", { class: "border border-line bg-surface p-6" }, emptyState("tag", "Henüz kuponunuz yok", "Sağdaki formdan ya da \"Yeni müşteriye %10\" şablonundan başlayın."))]));
  }
  function card(c) {
    const [st, tone] = statusOf(c);
    const live = st === "Aktif";
    const toggle = h("button", { type: "button", class: `${SECONDARY} min-h-[44px] px-4 text-sm`, onclick: async () => {
      if (c.active && !(await ask("Kupon kapatılsın mı?", `${c.code} kodu bir daha kullanılamaz. Dilerseniz sonra yeniden açabilirsiniz.`, "Evet, kapat", "Vazgeç"))) return;
      toggle.disabled = true;
      try { await setCouponActive(c.id, !c.active); toast(c.active ? "Kupon kapatıldı." : "Kupon yeniden açıldı."); await load(); }
      catch (e) { toast(friendly(e), 6000); toggle.disabled = false; }
    } }, c.active ? "Kapat" : "Yeniden aç");
    const copy = h("button", { type: "button", class: `${SECONDARY} min-h-[44px] px-4 text-sm`, "aria-label": `${c.code} kodunu kopyala`, onclick: async () => {
      try { await navigator.clipboard.writeText(`Femoria'da ${c.code} koduyla ${label(c)}!`); toast("Kod kopyalandı; müşterinize gönderebilirsiniz."); } catch { toast(`Kodunuz: ${c.code}`); }
    } }, "Kodu kopyala");
    return h("article", { class: `border bg-white p-4 ${live ? "border-line" : "border-line opacity-80"}`, "data-coupon-id": c.id },
      h("div", { class: "flex items-start justify-between gap-3" },
        h("div", { class: "min-w-0" },
          h("strong", { class: "block break-words text-lg font-bold tracking-wide text-ink" }, c.code),
          h("div", { class: "text-sm text-muted" }, label(c))),
        h("span", { class: `shrink-0 rounded-full px-3 py-1 text-sm font-medium ${tone}` }, st)),
      h("div", { class: "mt-3 flex flex-wrap gap-2 text-xs font-semibold" },
        c.first_order_only ? h("span", { class: "rounded-full bg-wine-soft px-2.5 py-1 text-wine" }, c.auto_apply ? "İlk sipariş · otomatik" : "İlk sipariş") : null,
        c.min_basket ? h("span", { class: "rounded-full border border-line px-2.5 py-1 text-muted" }, `min. ${formatPrice(c.min_basket)}`) : null),
      h("dl", { class: "m-0 mt-3 grid grid-cols-2 gap-2 text-sm" },
        h("div", {}, h("dt", { class: "text-muted" }, "Kullanım"), h("dd", { class: "m-0 font-semibold tabular-nums text-ink" }, c.max_uses != null ? `${c.used_count} / ${c.max_uses}` : String(c.used_count))),
        h("div", {}, h("dt", { class: "text-muted" }, "Bitiş"), h("dd", { class: "m-0 font-semibold text-ink" }, c.expires_at ? fmtDate(c.expires_at) : "Süresiz"))),
      h("div", { class: "mt-3 flex flex-wrap gap-2" }, live || c.active ? copy : null, toggle));
  }

  wrap.append(form, listEl);
  await load();
}
