// Arkadaşını getir: davet kodunu yakala (URL → sessionStorage), kayıttan sonra uygula, davet kartı.
// Ödül/para/kupon vaadi YOK; yalnızca davet bağlantısı ve "kaç kişi katıldı" sayısı.
import { h, icon, toast } from "./ui.js";
import { state } from "./store.js";
import { applyReferral, referralCount } from "./api.js";

const KEY = "femoria:davet";
const CODE_RE = /^[A-Z2-9]{8}$/;
const clean = (v) => { const c = String(v || "").trim().toUpperCase(); return CODE_RE.test(c) ? c : null; };

/** #/giris?davet=KOD ya da #/kayit?davet=KOD: kodu oturum boyunca (kayıt e-posta onayına gitse bile) sakla. */
export function captureReferral(raw) {
  const c = clean(raw);
  if (!c) return null;
  try { sessionStorage.setItem(KEY, c); } catch { /* gizli sekme */ }
  try { localStorage.setItem(KEY, c); } catch { /* gizli sekme */ }
  return c;
}
export const pendingReferral = () => {
  let c = null;
  try { c = sessionStorage.getItem(KEY); } catch { /* yoksay */ }
  if (!c) { try { c = localStorage.getItem(KEY); } catch { /* yoksay */ } }
  return clean(c);
};
const forget = () => {
  try { sessionStorage.removeItem(KEY); } catch { /* yoksay */ }
  try { localStorage.removeItem(KEY); } catch { /* yoksay */ }
};

let inflight = false;
/** Giriş yapılmışsa ve bekleyen kod varsa sunucuya bildirir (sessiz). Ağ hatasında kod saklı kalır, sonra yeniden denenir. */
export async function applyPendingReferral() {
  const code = pendingReferral();
  if (!code || !state.user || inflight) return;
  inflight = true;
  try { await applyReferral(code); forget(); }
  catch (e) {
    // Hız sınırı ya da ağ hatası dışında (ör. işlev yok) tekrar denemeyi bırak
    if (!/hızlı|network|fetch/i.test(String(e?.message || ""))) forget();
  } finally { inflight = false; }
}

export const inviteLink = (code) => `${location.origin}${location.pathname}#/giris?davet=${encodeURIComponent(code)}`;
const INVITE_TEXT = "Femoria'da el emeği ürünler var, benimle birlikte katılın:";

const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold";

/** Hesabım / satıcı panelinde "Arkadaşını davet et" kartı. Kod yoksa (migration yok) null. */
export function inviteCard() {
  const code = clean(state.profile?.referral_code);
  if (!state.user || !code) return null;
  const link = inviteLink(code);
  const countEl = h("p", { class: "m-0 text-base text-muted", "data-invite-count": "", hidden: true });
  referralCount().then((n) => {
    countEl.textContent = n > 0 ? `${n} kişi davetinizle katıldı.` : "Henüz davetinizle katılan olmadı.";
    countEl.hidden = false;
  }).catch(() => {});
  const copy = h("button", { type: "button", class: `${BTN} border border-wine bg-white text-wine active:bg-wine-soft`, onclick: async () => {
    try { await navigator.clipboard.writeText(link); toast("Davet bağlantısı kopyalandı."); }
    catch { toast("Kopyalanamadı. Bağlantıyı elle seçip kopyalayabilirsiniz."); }
  } }, icon("file", 18), "Kopyala");
  const share = navigator.share ? h("button", { type: "button", class: `${BTN} bg-wine text-white active:bg-wine-hover`, onclick: async () => {
    try { await navigator.share({ title: "Femoria", text: INVITE_TEXT, url: link }); } catch { /* vazgeçti */ }
  } }, icon("share", 18), "Paylaş") : null;
  return h("section", { class: "tw-scope rounded-none border border-line bg-white p-4", "data-invite-card": "" },
    h("div", { class: "flex items-start gap-3" },
      h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("users", 24)),
      h("div", { class: "min-w-0 flex-1 space-y-1" },
        h("h2", { class: "m-0 text-lg font-bold leading-snug text-ink" }, "Arkadaşını davet et"),
        h("p", { class: "m-0 text-base leading-snug text-muted" }, "Tanıdığınız birini Femoria'ya çağırın. Katılınca size haber veririz."))),
    h("input", { class: "mt-3 min-h-12 w-full rounded-none border border-line bg-surface px-3 text-base text-ink", type: "text", readonly: true, value: link, "aria-label": "Davet bağlantınız", onfocus: (e) => e.target.select() }),
    h("div", { class: "mt-3 grid gap-2.5 sm:grid-cols-2" }, share, copy),
    h("div", { class: "mt-3" }, countEl));
}
