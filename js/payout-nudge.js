// Ödeme hesabı hatırlatmaları — satıcı hesabını açmadıkça kartla ödeme kapalı kalır.
// Tek ortak bileşen: satıcı tarafı kart / rozet / ince bant / ipucu, alıcı tarafı "Satıcıya hatırlat".
import { h, icon, toast } from "./ui.js";
import { state, LS } from "./store.js";
import { requireAuth } from "./router.js";
import { paymentsEnabled } from "./config.js";
import { startConversation, sendMessage } from "./api.js";

const HREF = "#/odeme-hesabi";

/** Giriş yapmış satıcının ödeme hesabı henüz açık değil mi? (profil yüklenmediyse susar) */
export const needsPayout = () => paymentsEnabled() && !!state.user && !!state.profile && !state.profile.payout_ready;

/** Başarı ekranı vb. için kart + düğme */
export function payoutCard({ title = "Kartla ödeme almak için ödeme hesabınızı açın", text = "Alıcılar şimdilik ödemeyi teslimde yapıyor. Hesabınızı bir kez açın; alıcılar ürününüzü doğrudan kartla satın alabilsin." } = {}) {
  if (!needsPayout()) return null;
  return h("div", { class: "w-full max-w-sm rounded-2xl border border-wine/30 bg-wine-soft p-4 text-left" },
    h("div", { class: "flex items-start gap-3" },
      h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("wallet", 22)),
      h("div", { class: "min-w-0" },
        h("strong", { class: "block text-[15px] leading-snug text-ink" }, title),
        h("p", { class: "m-0 mt-1 text-sm leading-snug text-muted" }, text))),
    h("a", { class: "mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-wine bg-white px-5 text-sm font-semibold text-wine active:bg-wine-soft", href: HREF }, "Ödeme hesabımı aç"));
}

/** Liste satırlarında yardımcı metnin yerine geçen kısa uyarı rozeti */
export function payoutBadge(label = "Kartla ödeme kapalı") {
  if (!needsPayout()) return null;
  return h("span", { class: "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#FFF4DC] px-2.5 py-0.5 text-xs font-semibold text-[#8A5A00]" }, icon("alert", 12), label);
}

/** Ürünlerim vb. ekranların üstünde ince bant */
export function payoutBand() {
  if (!needsPayout()) return null;
  return h("a", { class: "flex min-h-11 items-center gap-2 rounded-xl border border-wine/30 bg-wine-soft px-3 py-2 text-sm text-ink", href: HREF },
    h("span", { class: "shrink-0 text-wine" }, icon("wallet", 18)),
    h("span", { class: "min-w-0 flex-1 leading-snug" }, "Kartla ödeme almak için ", h("strong", { class: "text-wine" }, "ödeme hesabınızı açın"), "."),
    h("span", { class: "shrink-0 text-wine" }, icon("chevron-right", 18)));
}

/** Sohbette satıcıya gelen sipariş isteğinin yanında kısa ipucu */
export function payoutHint() {
  if (!needsPayout()) return null;
  return h("p", { class: "m-0 flex items-start gap-2 rounded-xl bg-wine-soft p-3 text-[13px] leading-snug text-ink" },
    h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("wallet", 16)),
    h("span", {}, "Kartla ödeme açık olsaydı bu sipariş otomatik ödenirdi. ", h("a", { class: "font-semibold text-wine underline", href: HREF }, "Ödeme hesabınızı açın"), "."));
}

// ---------- Alıcı → satıcı hatırlatma (günde en fazla 1 kez, aynı satıcıya) ----------
const DAY = 864e5;
const key = (sellerId) => `payout_nudge_${sellerId}`;
export const canRemind = (sellerId) => { const t = Number(LS.get(key(sellerId))) || 0; return Date.now() - t > DAY; };
const REMIND_TEXT = "Merhaba, ürününüzü kartla ödemek istiyorum. Ödeme hesabınızı açabilir misiniz? Açılınca hemen ödeme yaparım.";

/** Sepet için "Satıcıya hatırlat" düğmesi; mevcut sohbet varsa oraya yazar, yoksa açar. */
export function remindButton({ sellerId, productId, className }) {
  if (!sellerId || !productId) return null;
  const btn = h("button", { type: "button", class: className || "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-wine px-4 text-sm font-semibold text-wine hover:bg-wine-soft disabled:opacity-60" }, icon("bell", 16), "Satıcıya hatırlat");
  const done = () => { btn.disabled = true; btn.replaceChildren(icon("check", 16), "Hatırlatma gönderildi"); };
  if (!canRemind(sellerId)) { done(); return btn; }
  btn.onclick = async () => {
    if (!requireAuth("/sepet")) return;
    btn.disabled = true;
    try {
      const convId = await startConversation(productId);
      await sendMessage(convId, { body: REMIND_TEXT });
      LS.set(key(sellerId), Date.now());
      toast("Satıcıya hatırlatma gönderildi.");
      done();
    } catch (e) {
      console.warn("[Hatırlat]", e);
      btn.disabled = false;
      toast("Hatırlatma şu an gönderilemedi. Biraz sonra tekrar deneyin.");
    }
  };
  return btn;
}
