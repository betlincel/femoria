// Web push (uygulama kapalıyken telefon/masaüstü bildirimi): destek/izin denetimi, abone ol/çık, izin kartı.
// İzin ASLA sayfa açılır açılmaz istenmez: yalnız Ayarlar > Bildirimler anahtarı ya da (ilk mesaj/siparişten sonra
// bir kez gösterilen) nazik kart üzerinden, kullanıcı dokununca. Reddedilirse bir daha sorulmaz.
// js/config.js içindeki PUSH.vapidPublicKey boşsa her şey kapalı kalır (arayüz gizlenir).
import { PUSH } from "./config.js";
import { LS } from "./store.js";
import { h, icon } from "./ui.js";
import { savePushSubscription, deletePushSubscription } from "./api.js";

const SYNC_EVERY = 12 * 3600e3;

const ua = () => (typeof navigator !== "undefined" ? navigator.userAgent : "");
const isIOS = () => /iPad|iPhone|iPod/.test(ua()) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => !!(navigator.standalone || window.matchMedia?.("(display-mode: standalone)").matches);

/** Ortam özeti: configured (anahtar var), supported (tarayıcı destekliyor), needsInstall (iPhone: ana ekrana eklenmeli), permission */
export function pushEnv() {
  const configured = !!(PUSH && PUSH.vapidPublicKey);
  const hasApi = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ios = isIOS();
  // iPhone/iPad'de web push yalnız ana ekrana eklenmiş uygulamada çalışır
  const needsInstall = ios && !isStandalone();
  return {
    configured,
    supported: hasApi && !needsInstall,
    hasApi,
    needsInstall,
    ios,
    permission: hasApi ? Notification.permission : "denied",
    secure: location.protocol === "https:" || location.hostname === "localhost",
  };
}

/** Arayüzde push seçeneği gösterilsin mi? (anahtar tanımlı ve tarayıcı destekliyor ya da iPhone için açıklama gerekiyor) */
export const pushVisible = () => { const e = pushEnv(); return e.configured && (e.supported || e.needsInstall); };

const keyBytes = (b64u) => {
  const s = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64u.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const sameKey = (buf, bytes) => {
  if (!buf) return false;
  const a = new Uint8Array(buf);
  return a.length === bytes.length && a.every((v, i) => v === bytes[i]);
};

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) return reg.active ? reg : navigator.serviceWorker.ready;
  // Yerel http geliştirmede servis çalışanı kaydedilmez: sonsuza beklemesin
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error("sw")), 4000))]);
}

const usersOn = () => (Array.isArray(LS.get("push_users")) ? LS.get("push_users") : []);
const setUserOn = (id, on) => { const s = new Set(usersOn()); if (on) s.add(id); else s.delete(id); LS.set("push_users", [...s]); };

async function ensureSubscription(reg) {
  const key = keyBytes(PUSH.vapidPublicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub.options?.applicationServerKey, key)) { await sub.unsubscribe().catch(() => {}); sub = null; } // anahtar değişmiş
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** Bu cihazda, bu hesap için push açık mı? */
export async function pushIsOn(userId) {
  const e = pushEnv();
  if (!e.configured || !e.supported || e.permission !== "granted" || !userId || !usersOn().includes(userId)) return false;
  try { return !!(await (await registration()).pushManager.getSubscription()); } catch { return false; }
}

/**
 * Bildirim iznini ister (kullanıcı dokunuşundan çağrılır) ve cihazı hesaba kaydeder.
 * Dönüş: { ok: true } | { ok: false, reason: "yapilandirilmadi" | "desteklenmiyor" | "ana-ekran" | "reddedildi" | "kapatildi" | "hata", message? }
 */
export async function enablePush(userId) {
  const e = pushEnv();
  if (!e.configured) return { ok: false, reason: "yapilandirilmadi" };
  if (e.needsInstall) return { ok: false, reason: "ana-ekran" };
  if (!e.supported || !e.secure) return { ok: false, reason: "desteklenmiyor" };
  if (e.permission === "denied") return { ok: false, reason: "reddedildi" };
  try {
    const perm = e.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm === "denied") return { ok: false, reason: "reddedildi" };
    if (perm !== "granted") return { ok: false, reason: "kapatildi" };
    const sub = await ensureSubscription(await registration());
    await savePushSubscription(sub);
    setUserOn(userId, true);
    LS.set("push_sync", { uid: userId, endpoint: sub.endpoint, at: Date.now() });
    LS.set("push_card", "done");
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "hata", message: err?.message };
  }
}

/** Bu cihazda push'u kapatır: sunucudaki kaydı siler, tarayıcı aboneliğini bırakır. */
export async function disablePush(userId) {
  setUserOn(userId, false);
  LS.set("push_sync", null);
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) { await deletePushSubscription(sub.endpoint).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
  } catch { /* abonelik zaten yok */ }
}

/**
 * Giriş yapılınca: bu hesap bu cihazda push'u açmışsa ve izin sürüyorsa aboneliği sessizce tazeler / yeniden kurar.
 * İzin ya da hesap seçimi olmadan hiçbir şey yapmaz (kimsenin yerine abone olmaz).
 */
export async function syncPush(userId) {
  try {
    const e = pushEnv();
    if (!e.configured || !e.supported || e.permission !== "granted" || !userId || !usersOn().includes(userId)) return;
    const sub = await ensureSubscription(await registration());
    const last = LS.get("push_sync");
    if (last && last.uid === userId && last.endpoint === sub.endpoint && Date.now() - last.at < SYNC_EVERY) return;
    await savePushSubscription(sub);
    LS.set("push_sync", { uid: userId, endpoint: sub.endpoint, at: Date.now() });
  } catch { /* sessiz: bir sonraki girişte yeniden denenir */ }
}

/**
 * Çıkışta: bu cihazın tarayıcı aboneliği bırakılır; böylece çıkış yapan kişinin bildirimleri ortak cihaza düşmez
 * (sunucudaki kayıt, push servisi 410 döndüğünde kendiliğinden silinir). Hesap işareti kalır: tekrar girince sessizce yeniden kurulur.
 */
export async function dropLocalPush() {
  LS.set("push_sync", null);
  try { const sub = await (await registration()).pushManager.getSubscription(); await sub?.unsubscribe(); } catch { /* yoksay */ }
}

// ---------- Tek seferlik nazik izin kartı ----------
export const pushCardDue = () => {
  const e = pushEnv();
  return e.configured && e.supported && e.secure && e.permission === "default" && !LS.get("push_card");
};

let cardEl = null;
export function closePushCard() { cardEl?.remove(); cardEl = null; }

/** Kartı gösterir; "Şimdi değil" ya da kapatma bir daha sorulmaması için hatırlanır. onResult({ok}) ile sonuç bildirilir. */
export function showPushCard(userId, onResult) {
  if (cardEl || !pushCardDue()) return;
  const done = (v) => { LS.set("push_card", v); closePushCard(); };
  const yes = h("button", { type: "button", class: "inline-flex min-h-12 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-wine px-3 text-[15px] font-semibold text-white active:bg-wine-hover", onclick: async () => {
    yes.disabled = true;
    const r = await enablePush(userId);
    done(r.ok || r.reason === "reddedildi" ? "done" : "dismissed"); // reddedilen tekrar sorulmaz
    onResult?.(r);
  } }, "Evet, haber verin");
  const no = h("button", { type: "button", class: "inline-flex min-h-12 flex-1 items-center justify-center whitespace-nowrap rounded-full border border-line bg-white px-3 text-[15px] font-semibold text-ink active:bg-wine-soft", onclick: () => done("dismissed") }, "Şimdi değil");
  cardEl = h("section", { class: "tw-scope fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[70] mx-auto w-auto max-w-[28rem] rounded-2xl md:w-[28rem] border border-line bg-white p-4 shadow-[0_10px_30px_rgba(35,25,29,.18)] md:inset-x-auto md:bottom-6 md:left-6", role: "region", "aria-label": "Bildirim izni" },
    h("div", { class: "flex items-start gap-3" },
      h("span", { class: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-wine-soft text-wine" }, icon("bell", 20)),
      h("div", { class: "min-w-0 flex-1" },
        h("h2", { class: "m-0 text-[16px] font-bold leading-snug text-ink" }, "Mesaj ve sipariş geldiğinde haber verelim mi?"),
        h("p", { class: "m-0 mt-1 text-[14px] leading-snug text-muted" }, "Uygulama kapalıyken de telefonunuza kısa bir bildirim düşer. İstediğiniz zaman Ayarlar'dan kapatabilirsiniz."))),
    h("div", { class: "mt-3 flex gap-2" }, no, yes));
  document.body.append(cardEl);
}
