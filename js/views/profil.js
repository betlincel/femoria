// Hesabım (#/profil): Trendyol'daki gibi sade hesap merkezi. Satış işleri ayrı "Satıcı paneli" sayfasındadır (#/satici).
import { h, monthsSince, toast, prepareImage, icon, safeImageUrl, imageFileProblem } from "../ui.js";
import { state, updateProfile, signOut } from "../store.js";
import { isAdmin, userBadges, uploadAvatar, myProducts } from "../api.js";
import { badgeChips } from "../components.js";
import { navigate } from "../router.js";
import { applyPendingReferral } from "../referral.js";
import { row, group, tile } from "../account-ui.js";

const notifBadge = () => h("span", { "data-notif-badge": "", hidden: !state.notifUnread, class: "absolute right-2 top-2 grid h-[20px] min-w-[20px] place-items-center rounded-full bg-wine px-1 text-[11px] font-bold text-white tabular-nums" }, state.notifUnread > 99 ? "99+" : String(state.notifUnread || ""));

// Yardım grubu giriş yapmayanlara da açık
const helpGroup = () => group("Yardım",
  row("#/rehber", "book", "Femoria'yı nasıl kullanırım?"),
  row("#/yazilar", "sparkles", "Yazılar ve ipuçları", "Satış, fiyat ve fotoğraf rehberleri"),
  row("#/destek", "message", "Yardım ve destek"));

export default async function render(root) {
  if (!state.user) {
    root.append(h("div", { class: "tw-scope space-y-6 pb-4 mx-auto w-full md:max-w-xl" },
      h("h1", { class: "font-display text-3xl text-wine" }, "Hesabım"),
      h("div", { class: "bg-white border border-line rounded-2xl p-6 text-center" },
        h("p", { class: "font-display text-xl text-ink mb-1" }, "Henüz giriş yapmadınız"),
        h("p", { class: "text-sm text-muted mb-5" }, "Önce üye olmadan etrafa bakabilirsiniz. Üyelik ancak bir şey satmak ya da almak istediğinizde sorulur."),
        h("div", { class: "grid gap-3" },
          h("a", { class: "min-h-12 grid place-items-center rounded-full bg-wine text-white font-bold", href: "#/giris" }, "Giriş yap"),
          h("a", { class: "min-h-12 grid place-items-center rounded-full border border-wine text-wine font-bold", href: "#/giris?mod=kayit" }, "Üye ol"))),
      helpGroup()));
    return;
  }

  applyPendingReferral(); // davetle gelip e-posta onayından sonra ilk kez açıldıysa kod burada uygulanır (sessiz)
  const p = state.profile || {};
  const months = monthsSince(p.created_at || Date.now());
  const avatarInput = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const bad = imageFileProblem(f);
    if (bad) return toast(bad);
    try {
      const url = await uploadAvatar(await prepareImage(f, 512));
      await updateProfile({ avatar_url: url });
      toast("Fotoğrafınız güncellendi.");
      document.dispatchEvent(new CustomEvent("femoria:journey")); // yolculuk kartı yeniden hesaplansın
      avatar.replaceChildren(h("img", { src: safeImageUrl(url) || "", alt: "" }));
    } catch { toast("Fotoğraf yüklenemedi."); }
  } });
  const avatar = h("button", { class: "relative shrink-0 w-[72px] h-[72px] rounded-full overflow-hidden bg-wine-soft text-wine font-display text-3xl grid place-items-center border-2 border-white shadow", "aria-label": "Profil fotoğrafını değiştir", onclick: () => avatarInput.click() },
    safeImageUrl(p.avatar_url) ? h("img", { src: safeImageUrl(p.avatar_url), alt: "" }) : (p.full_name || "?")[0].toLocaleUpperCase("tr-TR"));

  const badgesEl = h("div", { class: "empty:hidden" });
  const adminSlot = h("div", { hidden: true });
  isAdmin().then((yes) => { if (yes) { adminSlot.hidden = false; adminSlot.replaceChildren(group("Yönetim", row("#/yonetim", "shield-check", "Yönetim paneli", "Ürün incelemesi, uyuşmazlıklar, gönderimler, kullanıcılar"))); } });

  // Satıcı paneli kartı: bekleyen iş varsa küçük özet gösterir
  const sellerSub = h("span", { class: "block truncate text-xs text-muted" }, "Ürünlerim, satışlarım, kazancım");
  const sellerBadge = h("span", { hidden: true, class: "shrink-0 rounded-full bg-[#FFF4DC] px-2.5 py-1 text-xs font-bold text-[#8A5A00]" });
  myProducts().then((items) => {
    const wait = (items || []).filter((it) => it.status === "incelemede" || it.status === "reddedildi").length;
    if (wait) { sellerBadge.textContent = `${wait} ürün bekliyor`; sellerBadge.hidden = false; }
    else if (!(items || []).length) sellerSub.textContent = "İlk ürününüzü ekleyin";
  }).catch(() => {});

  root.append(h("div", { class: "tw-scope mx-auto w-full space-y-5 pb-4 md:max-w-2xl" },
    h("h1", { class: "sr-only" }, "Hesabım"),
    h("div", { class: "flex items-start gap-4 rounded-2xl border border-line bg-white p-4 md:p-5" }, avatar, avatarInput,
      h("div", { class: "min-w-0 flex-1" },
        h("div", { class: "truncate font-display text-2xl leading-tight text-wine" }, p.full_name || "Adınız"),
        h("div", { class: "mt-1 flex items-center gap-1.5 text-xs text-muted" }, icon("calendar", 14), months ? `Femoria'da ${months} aydır` : "Femoria'ya yeni katıldınız"),
        state.user.email ? h("div", { class: "text-xs text-muted flex items-center gap-1.5 mt-0.5 min-w-0" }, icon("mail", 14), h("span", { class: "truncate" }, state.user.email), p.email_verified ? h("span", { class: "shrink-0 text-[#0B6B2E] font-semibold" }, "· doğrulandı") : null) : null,
        h("a", { class: "inline-flex min-h-11 items-center text-sm font-semibold text-wine", href: "#/ayarlar" }, "Profili düzenle"))),
    badgesEl,
    h("div", { class: "grid grid-cols-4 gap-2.5" },
      tile("#/siparislerim", "package", "Siparişlerim"),
      tile("#/favoriler", "heart", "Favorilerim"),
      tile("#/bildirimler", "bell", "Bildirimler", notifBadge()),
      tile("#/favoriler?sekme=saticilar", "users", "Takip ettiklerim")),
    h("a", { href: "#/satici", class: "flex min-h-[72px] items-center gap-3.5 rounded-2xl border border-wine/30 bg-wine-soft px-4 text-ink active:bg-wine-soft/70" },
      h("span", { class: "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wine text-white" }, icon("bag", 22)),
      h("span", { class: "min-w-0 flex-1" }, h("span", { class: "block text-base font-bold" }, "Satıcı paneli"), sellerSub),
      sellerBadge,
      h("span", { class: "shrink-0 text-muted/70" }, icon("chevron-right", 18))),
    group("Hesabım",
      row("#/ayarlar", "settings", "Ayarlar", "Profil, adres ve bildirim tercihleri"),
      row("#/mesajlar", "message", "Mesajlarım", "Alıcı ve satıcılarla yazışmalar")),
    helpGroup(),
    adminSlot,
    group(null, row(null, "logout", "Çıkış yap", null, { danger: true, onclick: async () => { await signOut(); toast("Çıkış yaptınız."); navigate("/"); } }))));

  // Güven rozetleri
  userBadges(state.user.id).then((b) => badgesEl.replaceChildren(badgeChips(b) || h("span")));
}
