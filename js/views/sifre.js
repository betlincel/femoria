// Şifre yenileme — e-postadaki bağlantıdan gelinir (Supabase PASSWORD_RECOVERY oturumu).
import { h, toast, icon } from "../ui.js";
import { supabase, isConfigured } from "../supabase.js";
import { state } from "../store.js";
import { navigate } from "../router.js";
import { passwordField, authError, MIN_PASSWORD } from "./giris.js";

const BTN_MAIN = "inline-flex min-h-14 w-full items-center justify-center rounded-full bg-wine px-6 text-base font-bold text-white active:bg-wine-hover disabled:opacity-60";
const badge = (name) => h("span", { class: "mx-auto grid h-16 w-16 place-items-center rounded-full bg-wine-soft text-wine", "aria-hidden": "true" }, icon(name, 30));

export default async function render(root) {
  root.className = "app app-wide";
  const card = h("div", { class: "tw-scope mx-auto grid w-full max-w-md gap-5 px-1 pb-8 pt-6 md:my-6 md:max-w-lg md:rounded-3xl md:border md:border-line md:bg-white md:p-10 md:shadow-sm" });
  root.append(card);

  if (!isConfigured || !state.user) {
    card.append(
      badge("lock"),
      h("h1", { class: "text-center font-display text-3xl leading-tight text-wine" }, "Bağlantının süresi dolmuş"),
      h("p", { class: "text-center text-[15px] leading-snug text-muted" }, "Şifre yenileme bağlantısı geçersiz ya da kullanılmış. Yeni bir bağlantı isteyebilirsiniz."),
      h("a", { class: BTN_MAIN, href: "#/giris" }, "Girişe dön"),
    );
    return;
  }

  const pw = passwordField("new-password", "Yeni şifre", { autocomplete: "new-password", hint: `En az ${MIN_PASSWORD} karakter.` });
  const pw2 = passwordField("new-password-2", "Yeni şifre (tekrar)", { autocomplete: "new-password" });
  card.append(
    badge("lock"),
    h("h1", { class: "text-center font-display text-3xl leading-tight text-wine" }, "Yeni şifrenizi belirleyin"),
    h("form", { class: "grid gap-4", novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (pw.input.value.length < MIN_PASSWORD) return toast(`Şifre en az ${MIN_PASSWORD} karakter olmalı.`);
      if (pw.input.value !== pw2.input.value) return toast("İki şifre aynı değil.");
      const { error } = await supabase.auth.updateUser({ password: pw.input.value });
      if (error) return toast(authError(error));
      toast("Şifreniz değişti.");
      navigate("/", { replace: true });
    } }, pw.el, pw2.el, h("button", { class: BTN_MAIN, type: "submit" }, "Şifremi kaydet")),
  );
  pw.input.focus();
}
