// Giriş / Üye ol — e-posta + şifre.
// Üyelik ürün yüklemenin önüne konmaz; yalnızca satmak, yazmak ya da almak istenince sorulur.
import { h, toast, icon, GENDERS } from "../ui.js";
import { supabase, isConfigured, NOT_CONFIGURED, authRedirectUrl } from "../supabase.js";
import { state, syncSession, updateProfile } from "../store.js";
import { navigate } from "../router.js";
import { track, recordConsent } from "../api.js";
import { KVKK_VERSION } from "../kvkk.js";
import { LEGAL_VERSION } from "../legal.js";
import { captchaWidget, CAPTCHA_MSG } from "../captcha.js";
import { captureReferral, applyPendingReferral } from "../referral.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD = 10; // Supabase panelindeki "minimum password length" da 10 olmalı (docs/canliya-gecis-kontrol-listesi.md)

/** Supabase hata mesajlarını sade Türkçeye çevirir (önce hata koduna, sonra mesaja bakar). */
export function authError(error) {
  const code = String(error?.code || "");
  const m = String(error?.message || "").toLowerCase();
  if (code === "invalid_credentials" || m.includes("invalid login credentials")) return "E-posta veya şifre yanlış.";
  if (code === "email_not_confirmed" || m.includes("email not confirmed")) return "E-posta adresinizi henüz onaylamadınız. Gelen kutunuzdaki bağlantıya tıklayın.";
  if (["user_already_exists", "email_exists"].includes(code) || m.includes("already registered") || m.includes("already been registered")) return "Bu e-posta ile zaten bir hesap var. \"Giriş yap\" sekmesini kullanın.";
  if (code === "weak_password" || (m.includes("password") && (m.includes("at least") || m.includes("short") || m.includes("weak") || m.includes("should contain")))) return `Şifre çok zayıf. En az ${MIN_PASSWORD} karakter olmalı; harf ve rakam karıştırın.`;
  if (code === "same_password" || (m.includes("same") && m.includes("password"))) return "Yeni şifre eskisinden farklı olmalı.";
  if (code === "over_email_send_rate_limit" || m.includes("email rate limit")) return "Kısa sürede çok fazla e-posta gönderildi. Lütfen bir süre bekleyip tekrar deneyin.";
  if (code === "over_request_rate_limit" || m.includes("rate limit") || m.includes("security purposes") || m.includes("too many")) return "Çok fazla deneme oldu. Bir dakika bekleyip tekrar deneyin.";
  // Supabase'in hazır e-posta servisi yalnızca proje ekibindeki adreslere gönderir
  if (code === "email_address_not_authorized" || m.includes("not authorized")) return "Bu e-posta adresine şu an onay e-postası gönderilemiyor. Sitenin e-posta ayarı henüz tamamlanmamış; lütfen yöneticiye haber verin.";
  if (m.includes("error sending") || m.includes("sending confirmation") || m.includes("sending recovery") || m.includes("smtp")) return "Onay e-postası gönderilemedi. Sitenin e-posta ayarlarında bir sorun var; lütfen yöneticiye haber verin.";
  if (code === "signup_disabled" || m.includes("signups not allowed") || m.includes("signup is disabled")) return "Şu an yeni üyelik alınmıyor.";
  if (code === "email_provider_disabled" || m.includes("email logins are disabled") || m.includes("provider is disabled")) return "E-posta ile giriş şu an kapalı.";
  if (m.includes("database error")) return "Hesabınız kaydedilirken bir sorun oldu. Lütfen yöneticiye haber verin.";
  if (code === "email_address_invalid" || (m.includes("invalid") && m.includes("email"))) return "E-posta adresi geçersiz görünüyor.";
  if (m.includes("failed to fetch") || m.includes("network")) return "İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edip tekrar deneyin.";
  return "Bir sorun oldu. Lütfen biraz sonra tekrar deneyin.";
}

// Ortak biçimler: 16px+ yazı (iOS yakınlaştırmasın), 52px yükseklik, belirgin odak
export const AUTH_INPUT = "w-full min-h-[52px] rounded-xl border border-line bg-white px-4 text-base text-ink outline-none focus:border-wine focus:ring-2 focus:ring-wine/20";
export const AUTH_LABEL = "mb-1.5 block text-[15px] font-semibold text-ink";
const BTN_MAIN = "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-wine px-6 text-base font-bold text-white active:bg-wine-hover disabled:opacity-60";
const BTN_SOFT = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-wine px-6 text-base font-bold text-wine active:bg-wine-soft";
const BTN_LINK = "inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-[15px] font-semibold text-wine active:opacity-70";
const bigIcon = (name, ok) => h("span", { class: `mx-auto grid h-16 w-16 place-items-center rounded-full ${ok ? "bg-emerald-100 text-emerald-800" : "bg-wine-soft text-wine"}`, "aria-hidden": "true" }, icon(name, 30));

/** Formun altında Türkçe açıklama + teknik ayrıntı gösterir (sorunu bulmayı kolaylaştırır). */
function errorBox(error) {
  console.error("Supabase Auth hatası:", error);
  // Yanlış e-posta/şifrede teknik ayrıntı gösterilmez; yalnızca sade uyarı çıkar
  const wrongLogin = String(error?.code) === "invalid_credentials" || /invalid login credentials/i.test(String(error?.message));
  const detail = wrongLogin ? "" : [error?.code, error?.status, error?.message].filter(Boolean).join(" · ");
  return h("div", { class: "flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900", role: "alert" },
    h("span", { class: "mt-0.5 shrink-0" }, icon("alert", 20)),
    h("div", { class: "min-w-0" },
      h("div", { class: "font-semibold" }, authError(error)),
      detail ? h("div", { class: "mt-1 break-words text-xs opacity-80" }, `Teknik ayrıntı: ${detail}`) : null,
    ),
  );
}

/** Göster/gizle düğmeli şifre alanı (düğme kutunun içinde, sağda) */
export function passwordField(id, label, { autocomplete = "current-password", hint } = {}) {
  const input = h("input", { class: `${AUTH_INPUT} pr-24`, id, type: "password", autocomplete, minlength: MIN_PASSWORD, required: true, autocapitalize: "none", autocorrect: "off", spellcheck: "false", enterkeyhint: "go" });
  const toggle = h("button", { type: "button", class: "absolute right-1 top-1/2 inline-flex h-11 -translate-y-1/2 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-wine active:bg-wine-soft", "aria-controls": id, "aria-pressed": "false", onclick: () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    toggle.setAttribute("aria-pressed", String(show));
    toggle.replaceChildren(show ? "Gizle" : "Göster");
  } }, "Göster");
  return {
    input,
    el: h("div", { class: "tw-scope" },
      h("label", { for: id, class: AUTH_LABEL }, label),
      h("div", { class: "relative" }, input, toggle),
      hint ? h("p", { class: "mt-1.5 text-[13px] leading-snug text-muted" }, hint) : null,
    ),
  };
}

/** Cinsiyet seçimi (yalnız hitap için). value() → "kadin" | "erkek" | "belirtilmedi" | null */
export function genderField(initial = null) {
  let value = initial;
  const group = h("div", { class: "grid grid-cols-3 gap-2", role: "radiogroup", "aria-labelledby": "gender-label" });
  const draw = () => group.replaceChildren(...GENDERS.map(([k, l]) => h("button", {
    type: "button", role: "radio", "aria-checked": String(value === k),
    class: `min-h-12 rounded-xl border px-2 text-center text-sm font-semibold leading-tight ${value === k ? "border-wine bg-wine-soft text-wine ring-1 ring-wine" : "border-line bg-white text-ink"}`,
    onclick: () => { value = k; draw(); },
  }, l)));
  draw();
  return {
    value: () => value,
    el: h("div", { class: "tw-scope" },
      h("div", { id: "gender-label", class: AUTH_LABEL }, "Cinsiyetiniz"),
      group,
      h("p", { class: "mt-1.5 text-[13px] leading-snug text-muted" }, "Size nasıl hitap edeceğimizi bilmek için soruyoruz (Hanım / Bey). Başkalarına gösterilmez."),
    ),
  };
}

/**
 * Giriş sonrası nereye gidilir: her zaman ana sayfa. Yalnızca yarıda kalmış bir işlem için
 * giriş istendiyse (ürün yayınlama, satıcıya yazma, bir sohbeti açma) o işe geri dönülür.
 */
const RESUME = [/^\/sat$/, /^\/urun\/[\w-]+$/, /^\/sohbet\/[\w-]+$/];
export const afterLogin = (next) => (RESUME.some((re) => re.test(next || "")) ? next : "/");

export default async function render(root, { query }) {
  const next = query.next || "/";
  // Davet bağlantısı (#/giris?davet=KOD ya da #/kayit?davet=KOD): kodu sakla; davetle gelen çoğunlukla yeni üyedir → "Üye ol" açılır
  const invited = !!captureReferral(query.davet);
  let mode = query.mod === "kayit" || invited || location.hash.startsWith("#/kayit") ? "signup" : "signin";
  const body = h("div", { class: "grid gap-5" });
  const tabs = h("div", { class: "grid grid-cols-2 gap-1 rounded-full bg-wine-soft p-1", role: "tablist" });
  const heading = h("h1", { class: "font-display text-3xl leading-tight text-wine" });
  const lead = h("p", { class: "mt-2 text-[15px] leading-snug text-muted" });

  root.className = "app app-wide"; // masaüstünde yan slogan alanlı ortalanmış kart
  const perk = (ico, title, text) => h("li", { class: "flex items-start gap-3.5" },
    h("span", { class: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15" }, icon(ico, 20)),
    h("span", {}, h("strong", { class: "block text-base" }, title), h("span", { class: "text-[15px] leading-snug text-white/80" }, text)));
  const aside = h("aside", { class: "hidden flex-col justify-between gap-10 bg-wine p-12 text-white lg:flex" },
    h("div", {},
      h("p", { class: "text-sm font-bold uppercase tracking-widest text-white/70" }, "Femoria"),
      h("p", { class: "mt-4 font-display text-4xl leading-tight" }, "Ellerinizin emeği, mahallenizin sofrasında."),
      h("p", { class: "mt-4 max-w-sm text-base leading-relaxed text-white/80" }, "Evde üreten kadınların reçelini, örgüsünü ve el işini komşularıyla buluşturan güvenli pazar yeri.")),
    h("ul", { class: "grid gap-5" },
      perk("shield-check", "Ödemeniz emanette", "Ürün size ulaşana kadar para satıcıya geçmez."),
      perk("heart", "Birebir mesajlaşma", "Üreticiyle doğrudan konuşun, sorunuzu sorun."),
      perk("users", "Komşuluk güveni", "Yakınınızdaki üreticileri keşfedin, elden teslim alın.")));
  root.append(
    h("div", { class: "tw-scope mx-auto w-full max-w-md px-1 pb-24 pt-3 md:max-w-lg md:px-0 md:pb-8 md:pt-6 lg:max-w-5xl" },
      h("div", { class: "md:rounded-3xl md:border md:border-line md:bg-white md:shadow-sm lg:grid lg:grid-cols-2 lg:overflow-hidden" },
        aside,
        h("div", { class: "md:p-8 lg:flex lg:flex-col lg:justify-center lg:p-14" },
          h("div", { class: "mb-6" }, heading, lead),
          h("div", { class: "mb-6" }, tabs),
          body)),
    ),
  );
  const setHead = (t, p) => { heading.textContent = t; lead.textContent = p; };

  if (!isConfigured) {
    tabs.hidden = true;
    setHead("Giriş yap", "");
    body.append(h("p", { class: "flex gap-2 rounded-xl bg-wine-soft p-4 text-sm" }, icon("alert", 20), NOT_CONFIGURED));
    return;
  }
  const fieldWrap = (id, label, input, hint) => h("div", {}, h("label", { for: id, class: AUTH_LABEL }, label), input, hint ? h("p", { class: "mt-1.5 text-[13px] leading-snug text-muted" }, hint) : null);
  const emailInput = (value = "") => h("input", { class: AUTH_INPUT, id: "email", type: "email", inputmode: "email", autocomplete: "email", autocapitalize: "none", autocorrect: "off", spellcheck: "false", enterkeyhint: "next", required: true, value, placeholder: "ornek@eposta.com" });
  if (state.user) return finish();

  const drawTabs = () => tabs.replaceChildren(...[["signin", "Giriş yap"], ["signup", "Üye ol"]].map(([k, l]) =>
    h("button", { type: "button", role: "tab", "aria-selected": String(mode === k),
      class: `min-h-11 rounded-full text-center text-[15px] font-bold ${mode === k ? "bg-white text-wine shadow-sm" : "text-muted"}`,
      onclick: () => { mode = k; drawTabs(); draw(); } }, l)));

  function draw() {
    tabs.hidden = false;
    if (mode === "signup") signUpForm();
    else signInForm();
  }

  // ---------- Giriş ----------
  function signInForm(prefillEmail = "") {
    setHead("Tekrar hoş geldiniz", "Satmak, mesajlaşmak ve alışveriş yapmak için hesabınıza girin.");
    const email = emailInput(prefillEmail);
    const pw = passwordField("password", "Şifre");
    const cap = captchaWidget();
    const btn = h("button", { class: BTN_MAIN, type: "submit" }, "Giriş yap");
    const errSlot = h("div");
    body.replaceChildren(
      h("form", { class: "grid gap-4", novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        if (!EMAIL_RE.test(email.value.trim())) return toast("E-posta adresini kontrol edin.");
        if (cap.enabled && !cap.token()) return toast(CAPTCHA_MSG);
        btn.disabled = true;
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: pw.input.value, options: cap.enabled ? { captchaToken: cap.token() } : undefined });
        btn.disabled = false;
        errSlot.replaceChildren();
        if (error) {
          cap.reset();
          errSlot.append(errorBox(error));
          if (String(error.message).toLowerCase().includes("not confirmed")) checkInbox(email.value.trim());
          return;
        }
        track("login_success", { method: "email" });
        await syncSession(data.session);
        finish();
      } },
        fieldWrap("email", "E-posta adresiniz", email),
        pw.el,
        cap.el,
        errSlot,
        btn,
      ),
      h("button", { type: "button", class: BTN_LINK, onclick: () => forgotForm(email.value.trim()) }, "Şifremi unuttum"),
      h("p", { class: "text-center text-sm text-muted" }, "Hesabınız yok mu? ",
        h("a", { href: "#", class: "inline-block min-h-11 py-3 font-bold text-wine", onclick: (e) => { e.preventDefault(); mode = "signup"; drawTabs(); draw(); } }, "Hemen üye olun")),
    );
    if (prefillEmail) pw.input.focus();
  }

  // ---------- Üye ol ----------
  function signUpForm() {
    setHead("Aramıza katılın", "Birkaç bilgiyle hesabınız hazır; ürün koymak ve almak ücretsiz.");
    const name = h("input", { class: AUTH_INPUT, id: "name", autocomplete: "given-name", autocapitalize: "words", enterkeyhint: "next", required: true, placeholder: "Adınız", value: "" });
    const email = emailInput();
    const pw = passwordField("password", "Şifre", { autocomplete: "new-password", hint: `En az ${MIN_PASSWORD} karakter. Hatırlaması kolay, tahmini zor bir şey seçin.` });
    const gender = genderField();
    const kvkk = h("input", { type: "checkbox", id: "kvkk", required: true, class: "mt-0.5 h-6 w-6 shrink-0 accent-[#6e1e39]" });
    const cap = captchaWidget();
    const btn = h("button", { class: BTN_MAIN, type: "submit" }, "Üye ol");
    const errSlot = h("div");
    body.replaceChildren(
      h("form", { class: "grid gap-4", novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        if (name.value.trim().length < 2) return toast("Adınızı yazın.");
        if (!gender.value()) return toast("Cinsiyetinizi seçin. İsterseniz \"Belirtmek istemiyorum\"u seçebilirsiniz.");
        if (!EMAIL_RE.test(email.value.trim())) return toast("E-posta adresini kontrol edin.");
        if (pw.input.value.length < MIN_PASSWORD) return toast(`Şifre en az ${MIN_PASSWORD} karakter olmalı.`);
        if (!kvkk.checked) return toast("Devam etmek için aydınlatma metnini ve kullanım koşullarını onaylayın.");
        if (cap.enabled && !cap.token()) return toast(CAPTCHA_MSG);
        try { localStorage.setItem("femoria:consent-pending", LEGAL_VERSION); } catch { /* özel gezinti */ }
        btn.disabled = true;
        const { data, error } = await supabase.auth.signUp({
          email: email.value.trim(),
          password: pw.input.value,
          options: { data: { full_name: name.value.trim(), gender: gender.value(), kvkk_version: KVKK_VERSION }, emailRedirectTo: authRedirectUrl(), ...(cap.enabled ? { captchaToken: cap.token() } : {}) },
        });
        btn.disabled = false;
        errSlot.replaceChildren();
        cap.reset();
        if (error) { errSlot.append(errorBox(error)); errSlot.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        // Supabase, var olan bir e-posta için de hata vermeden döner (identities boş gelir).
        // Hesap numaralandırmayı önlemek için yeni ve var olan adreste AYNI ekran gösterilir (hangi adresin kayıtlı olduğu sızmaz).
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          track("signup", { method: "email", needs_confirm: true });
          return checkInbox(email.value.trim());
        }
        track("signup", { method: "email", needs_confirm: !data.session });
        if (!data.session) return checkInbox(email.value.trim());
        await syncSession(data.session);
        finish();
      } },
        fieldWrap("name", "Adınız", name),
        gender.el,
        fieldWrap("email", "E-posta adresiniz", email),
        pw.el,
        h("label", { for: "kvkk", class: "flex cursor-pointer items-start gap-3 rounded-xl bg-wine-soft/60 p-3.5 text-sm leading-snug text-ink" },
          kvkk,
          h("span", { class: "flex-1" }, h("a", { href: "#/aydinlatma", target: "_blank", rel: "noopener", class: "font-bold text-wine underline" }, "Aydınlatma metnini"), " okudum ve anladım; ", h("a", { href: "#/yasal/kullanim-kosullari", target: "_blank", rel: "noopener", class: "font-bold text-wine underline" }, "Kullanım Koşulları"), "nı kabul ediyorum."),
        ),
        cap.el,
        errSlot,
        btn,
      ),
      h("div", { class: "flex gap-2.5 rounded-xl border border-line bg-white p-3.5 text-[13px] leading-snug text-muted" },
        h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("lock", 18)),
        h("p", {}, "Konumunuz profilinizde tutulmaz. Ürün satarken yalnızca o ürünün mahallesi görünür; ev adresinizi kimse görmez.")),
    );
  }

  // ---------- E-posta onayı bekleniyor ----------
  function checkInbox(email) {
    let cooldown = false;
    tabs.hidden = true;
    setHead("E-postanızı kontrol edin", "");
    body.replaceChildren(
      bigIcon("mail"),
      h("p", { class: "text-center text-[15px] leading-relaxed" }, h("strong", { class: "break-all" }, email), " adresine bir onay bağlantısı gönderdik. Bağlantıya dokununca hesabınız açılır."),
      h("p", { class: "text-center text-sm text-muted" }, "Birkaç dakika içinde gelmezse “Gereksiz” (spam) klasörüne de bakın. Daha önce üye olduysanız e-posta gelmez; giriş yapın ya da “Şifremi unuttum”u kullanın."),
      h("button", { type: "button", class: BTN_SOFT, onclick: async () => {
        if (cooldown) return toast("Lütfen bir dakika bekleyin.");
        const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: authRedirectUrl() } });
        if (error) { console.error("Supabase Auth hatası:", error); return toast(authError(error)); }
        cooldown = true; setTimeout(() => (cooldown = false), 60000);
        toast("Onay e-postasını yeniden gönderdik.");
      } }, icon("refresh", 20), "Tekrar gönder"),
      h("button", { type: "button", class: BTN_MAIN, onclick: () => { mode = "signin"; drawTabs(); tabs.hidden = false; signInForm(email); } }, "Onayladım, giriş yap"),
    );
  }

  // ---------- Şifremi unuttum ----------
  function forgotForm(prefill = "") {
    tabs.hidden = true;
    setHead("Şifrenizi mi unuttunuz?", "E-posta adresinizi yazın; şifrenizi yenilemeniz için bir bağlantı gönderelim.");
    const email = emailInput(prefill);
    const cap = captchaWidget();
    const back = () => { tabs.hidden = false; signInForm(email.value.trim()); };
    body.replaceChildren(
      h("form", { class: "grid gap-4", novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        if (!EMAIL_RE.test(email.value.trim())) return toast("E-posta adresini kontrol edin.");
        if (cap.enabled && !cap.token()) return toast(CAPTCHA_MSG);
        const { error } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: authRedirectUrl(), ...(cap.enabled ? { captchaToken: cap.token() } : {}) });
        if (error) { cap.reset(); console.error("Supabase Auth hatası:", error); return toast(authError(error)); }
        setHead("Bağlantı gönderildi", "");
        body.replaceChildren(
          bigIcon("check", true),
          h("p", { class: "text-center text-[15px] leading-relaxed" }, "Bu adrese kayıtlı bir hesap varsa, şifre yenileme bağlantısı birkaç dakika içinde gelecek."),
          h("button", { type: "button", class: BTN_SOFT, onclick: back }, icon("chevron-left", 20), "Girişe dön"),
        );
      } },
        fieldWrap("email", "E-posta adresiniz", email),
        cap.el,
        h("button", { class: BTN_MAIN, type: "submit" }, "Bağlantı gönder"),
      ),
      h("button", { type: "button", class: BTN_LINK, onclick: back }, icon("chevron-left", 18), "Girişe dön"),
    );
    email.focus();
  }

  // ---------- İlk girişte eksik bilgiler ----------
  async function stepProfile() {
    const name = h("input", { class: AUTH_INPUT, id: "name", autocomplete: "given-name", autocapitalize: "words", placeholder: "Adınız", value: state.profile?.full_name || "" });
    const gender = genderField(state.profile?.gender || null);
    tabs.hidden = true;
    setHead("Son adım", "Size doğru hitap edebilmemiz için iki küçük bilgi.");
    body.replaceChildren(
      h("form", { class: "grid gap-4", novalidate: true, onsubmit: async (e) => {
        e.preventDefault();
        if (name.value.trim().length < 2) return toast("Adınızı yazın.");
        if (!gender.value()) return toast("Cinsiyetinizi seçin. İsterseniz \"Belirtmek istemiyorum\"u seçebilirsiniz.");
        await updateProfile({ full_name: name.value.trim(), gender: gender.value() });
        finish();
      } },
        fieldWrap("name", "Adınız", name),
        gender.el,
        h("button", { class: BTN_MAIN, type: "submit" }, "Kaydet ve devam et"),
      ),
    );
  }

  function finish() {
    const p = state.profile;
    if (!p?.full_name || !p?.gender) return stepProfile();
    try { // kayıt sırasında verilen kullanım koşulları onayı (e-posta onayıyla başka sekmede dönülse de) giriş yapılınca kaydedilir
      const v = localStorage.getItem("femoria:consent-pending");
      if (v) recordConsent("kullanim_kosullari", v).then((ok) => { if (ok) { try { localStorage.removeItem("femoria:consent-pending"); } catch { /* yok say */ } } });
    } catch { /* yok say */ }
    applyPendingReferral(); // davet kodu varsa sessizce uygulanır; sonuç beklenmez, geçersizse hiçbir şey görünmez
    toast("Hoş geldiniz! Artık hem satabilir hem alışveriş yapabilirsiniz.");
    navigate(afterLogin(next), { replace: true });
  }

  drawTabs();
  draw();
}
