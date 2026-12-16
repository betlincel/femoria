// Kupon kutusu (sepet + ödeme adımı için ortak). İndirimin GERÇEK hesabı sunucudadır (odeme Edge Function);
// buradaki tutar yalnız önizlemedir. Cihazda yalnız kupon KODU saklanır (tutar asla).
//   const cs = couponState(() => [{ product_id, qty }]);   cs.refresh();   cs.discount / cs.code / cs.auto / cs.valid
//   couponBox(cs)  → aç/kapa "Kupon kodu" alanı; durum değişince kendini yeniden çizer. cs.onChange(fn) ile toplamlar güncellenir.
import { h, icon, formatPrice } from "./ui.js";
import { LS, state } from "./store.js";
import { validateCoupon } from "./api.js";
import { isConfigured } from "./supabase.js";

const KEY = "coupon_code";
const readCode = () => { const c = LS.get(KEY, ""); return typeof c === "string" ? c.slice(0, 40) : ""; };
const normalize = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
const money = (n) => Math.round(Number(n) * 100) / 100;

export function couponState(getItems) {
  const cs = {
    code: readCode(),        // uygulanmış (ya da denenecek) kod; boşsa otomatik ilk sipariş kuponuna bakılır
    valid: false, auto: false, discount: 0, message: "", busy: false, open: false,
    listeners: new Set(),
    onChange(fn) { cs.listeners.add(fn); return () => cs.listeners.delete(fn); },
  };
  let sig = null, seq = 0;
  const emit = () => cs.listeners.forEach((fn) => { try { fn(cs); } catch (e) { console.error("[Kupon]", e); } });

  async function check(code, { force = false, quiet = false } = {}) {
    const items = getItems();
    const key = `${code}|${items.map((i) => `${i.product_id}x${i.qty}`).sort().join(",")}`;
    if (!force && key === sig) return cs;
    sig = key;
    if (!isConfigured || !state.user || !items.length) { Object.assign(cs, { valid: false, auto: false, discount: 0, message: "" }); emit(); return cs; }
    const mine = ++seq;
    cs.busy = true; emit();
    try {
      const r = await validateCoupon(code, items);
      if (mine !== seq) return cs; // daha yeni bir istek var
      cs.valid = !!r?.valid; cs.auto = !!r?.auto; cs.discount = cs.valid ? money(r.discount) : 0;
      cs.message = cs.valid ? String(r.message || "") : quiet && !code ? "" : String(r?.message || "Bu kod geçersiz");
      if (!cs.valid && code) { cs.code = ""; LS.set(KEY, null); } // geçersiz kod saklanmaz
    } catch (e) {
      if (mine !== seq) return cs;
      console.warn("[Kupon]", e);
      Object.assign(cs, { valid: false, auto: false, discount: 0, message: code ? "Kupon şu an doğrulanamadı. Birazdan yeniden deneyin." : "" });
    }
    cs.busy = false; emit();
    return cs;
  }

  cs.refresh = () => check(cs.code, { quiet: true });
  cs.revalidate = () => check(cs.code, { force: true }); // sunucu kuponu reddettiyse önizlemeyi de gerçeğe getir
  cs.apply = (raw) => {
    const code = normalize(raw);
    if (!code) { cs.message = "Bir kupon kodu yazın."; emit(); return Promise.resolve(cs); }
    cs.code = code; LS.set(KEY, code);
    return check(code, { force: true });
  };
  cs.remove = () => { cs.code = ""; LS.set(KEY, null); cs.message = ""; sig = null; return check("", { force: true, quiet: true }); };
  /** Ödemeye gönderilecek KOD: elle girilen kod; otomatik kuponda boş (sunucu kendisi bulur). */
  cs.codeToSend = () => (cs.valid && !cs.auto ? cs.code : "");
  return cs;
}

const PILL = "min-h-[44px] px-5 rounded-full text-sm font-semibold transition-colors disabled:opacity-60";

export function couponBox(cs) {
  if (!state.user || !isConfigured) return h("div", { hidden: true });
  const root = h("div", { class: "space-y-2", "data-coupon": "" });
  const input = h("input", {
    class: "flex-1 min-w-0 min-h-[48px] px-4 rounded-none border border-line bg-white text-base text-ink uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:border-wine focus-visible:ring-2 focus-visible:ring-wine/25",
    id: "kupon-kodu", type: "text", maxlength: "20", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "Kupon kodunuz", "aria-label": "Kupon kodu",
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); cs.apply(input.value); } },
  });
  const apply = h("button", { type: "button", class: `${PILL} bg-wine text-white hover:bg-wine-hover`, onclick: () => cs.apply(input.value) }, "Uygula");

  function paint() {
    const applied = cs.valid && cs.discount > 0;
    const toggle = h("button", { type: "button", class: "inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-wine hover:underline", "aria-expanded": String(cs.open || applied), "aria-controls": "kupon-alani",
      onclick: () => { cs.open = !cs.open; paint(); if (cs.open) setTimeout(() => input.focus(), 0); } },
      icon("tag", 16), "Kupon kodum var", icon(cs.open ? "chevron-down" : "chevron-right", 14));
    root.replaceChildren(...[
      applied && cs.auto
        ? h("div", { class: "flex items-center gap-2 p-3 rounded-none bg-[#EFF5F0] text-[#275633] text-sm font-medium", role: "status" }, icon("check", 16), `${cs.message} · −${formatPrice(cs.discount)}`)
        : applied
          ? h("div", { class: "flex items-center justify-between gap-3 p-3 rounded-none bg-[#EFF5F0] text-[#275633] text-sm", role: "status" },
              h("span", { class: "flex items-center gap-2 min-w-0" }, icon("check", 16), h("span", { class: "min-w-0 break-words" }, h("strong", { class: "font-semibold tracking-wide" }, cs.code), ` · −${formatPrice(cs.discount)}`)),
              h("button", { type: "button", class: "shrink-0 min-h-[44px] px-3 -my-2 -mr-2 text-sm font-semibold underline", onclick: () => cs.remove() }, "Kaldır"))
          : [toggle, h("div", { id: "kupon-alani", class: "flex gap-2", hidden: !cs.open }, input, apply)],
      !applied && cs.message ? h("p", { class: "m-0 text-sm font-medium text-[#9A2E2E]", role: "alert" }, cs.message) : null].flat());
    apply.disabled = input.disabled = cs.busy;
  }
  cs.onChange(paint);
  paint();
  return root;
}
