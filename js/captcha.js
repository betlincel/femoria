// Bot koruması (Cloudflare Turnstile). Kayıt, giriş ve şifre sıfırlama formlarında kullanılır.
// Site anahtarı (GENEL, gizli değil) js/config.js → CAPTCHA.siteKey. Boşsa hiçbir şey çizilmez, form eskisi gibi çalışır.
// Sunucu tarafı: Supabase → Authentication → Attack Protection → CAPTCHA (secret orada). Bkz. docs/captcha.md
// ÖNEMLİ SIRA: önce siteKey buraya yazılıp yayınlanır, SONRA Supabase'de CAPTCHA açılır (tersi girişi kilitler).
import { h } from "./ui.js";
import { CAPTCHA } from "./config.js";

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading = null;
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SRC; s.async = true; s.defer = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = () => { loading = null; reject(new Error("captcha-load")); };
      document.head.append(s);
    });
  }
  return loading;
}

export const captchaOn = () => !!CAPTCHA?.siteKey;

/** Form içine konur. token() doğrulanmış jetonu verir (yoksa null); reset() jeton tek kullanımlık olduğundan hata sonrası çağrılır. */
export function captchaWidget() {
  const el = h("div", { class: "flex justify-center min-h-[65px]", "data-captcha": "" });
  if (!captchaOn()) { el.hidden = true; return { el, enabled: false, token: () => null, reset() {}, failed: () => false }; }
  let tok = null, id = null, failed = false;
  loadScript().then((ts) => {
    id = ts.render(el, {
      sitekey: CAPTCHA.siteKey, language: "tr", theme: "light",
      callback: (t) => { tok = t; failed = false; },
      "expired-callback": () => { tok = null; },
      "error-callback": () => { tok = null; failed = true; },
    });
  }).catch(() => { failed = true; });
  return {
    el, enabled: true,
    token: () => tok,
    failed: () => failed,
    reset() { tok = null; try { if (id != null) window.turnstile?.reset(id); } catch { /* yok say */ } },
  };
}

export const CAPTCHA_MSG = "Lütfen \"Robot değilim\" doğrulamasını tamamlayın.";
