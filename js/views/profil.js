// Profil — tek hesap: alıcı ve satıcı. "Sattıklarım" / "Aldıklarım" + "Kazancım".
import { paymentsEnabled } from "../config.js";
import { h, loading, emptyState, formatPrice, monthsSince, toast, prepareImage, icon, withIcon, safeImageUrl, imageFileProblem } from "../ui.js";
import { state, updateProfile, signOut } from "../store.js";
import { isAdmin, myEarnings, myProducts, myPurchasesNet, userBadges, uploadAvatar, moderationNotes } from "../api.js";
import { productCard, badgeChips, productPhoto } from "../components.js";
import { requireAuth, navigate } from "../router.js";
import { needsPayout, payoutBadge, payoutBand } from "../payout-nudge.js";
import { sellerPanelTop, loadViews } from "../seller-panel.js";
import { applyPendingReferral } from "../referral.js";

// tw-scope başlık sıfırlaması yüzünden boş durum başlığını elle biçimle
function empty(...a) {
  const el = emptyState(...a);
  el.querySelector("h3")?.classList.add("font-display", "text-xl", "text-ink", "mb-1");
  el.querySelector("p")?.classList.add("text-sm", "text-muted", "mb-4");
  return el;
}

const STATUS = { satista: "Satışta", satildi: "Satıldı", taslak: "Taslak", incelemede: "İncelemede", reddedildi: "Reddedildi" };
const ORDER_STATUS = { teklif: "Onay bekliyor", anlasildi: "Anlaşıldı", teslim_edildi: "Teslim alındı" };

const ROW = "flex items-center gap-3.5 w-full min-h-14 px-4 text-left border-t border-line first:border-t-0 active:bg-wine-soft hover:bg-wine-soft/60 transition-colors";
function row(href, ico, label, sub, opts = {}) {
  const inner = [
    h("span", { class: `shrink-0 w-9 h-9 rounded-full grid place-items-center ${opts.danger ? "bg-red-50 text-red-700" : "bg-wine-soft text-wine"}` }, icon(ico, 20)),
    h("span", { class: "flex-1 min-w-0" },
      h("span", { class: `block font-semibold text-[15px] ${opts.danger ? "text-red-700" : "text-ink"}` }, label),
      sub ? h("span", { class: "block text-xs text-muted truncate" }, sub) : null),
    opts.badge || null,
    opts.danger ? null : h("span", { class: "text-muted/60 shrink-0" }, icon("chevron-right", 18)),
  ];
  return href ? h("a", { class: ROW, href }, ...inner) : h("button", { type: "button", class: ROW, onclick: opts.onclick }, ...inner);
}
const group = (title, ...rows) => h("section", {},
  title ? h("h2", { class: "px-1 mb-2 text-xs font-bold uppercase tracking-wide text-muted" }, title) : null,
  h("div", { class: "bg-white border border-line rounded-2xl overflow-hidden" }, ...rows));

function linkList() {
  // Yönetici bağlantısı yalnız yöneticilere eklenir (yetki sunucuda denetlenir)
  const adminSlot = h("div", { hidden: true });
  isAdmin().then((yes) => { if (yes) { adminSlot.hidden = false; adminSlot.replaceChildren(row("#/yonetim", "shield-check", "Yönetim paneli")); } });
  return h("div", { class: "space-y-5 md:space-y-0 md:grid md:grid-cols-2 md:gap-5 md:items-start lg:grid-cols-1" },
    state.user ? group("Alışveriş",
      row("#/siparislerim", "package", "Siparişlerim", "Aldıklarınız ve tekliflerim"),
      row("#/favoriler", "heart", "Favorilerim", "Beğendiğiniz ürünler"),
      row("#/bildirimler", "bell", "Bildirimler", "Sipariş, mesaj ve fiyat haberleri", { badge: h("span", { "data-notif-badge": "", hidden: !state.notifUnread, class: "grid h-[22px] min-w-[22px] place-items-center rounded-full bg-wine px-1.5 text-xs font-semibold text-white tabular-nums" }, String(state.notifUnread || "")) }),
      row("#/favoriler?sekme=saticilar", "users", "Takip ettiklerim", "Takip ettiğiniz satıcılar")) : null,
    state.user ? group("Satış",
      row("#/siparislerim?sekme=satislarim", "receipt", "Satışlarım", "Gelen siparişler"),
      paymentsEnabled() ? row("#/kazanclarim", "receipt", "Kazançlarım / Hakediş", "Ne zaman yatar, sipariş sipariş") : null,
      paymentsEnabled() ? row("#/kuponlarim", "tag", "Kuponlarım", "İndirim kodları ve ilk sipariş indirimi") : null,
      paymentsEnabled() ? row("#/odeme-hesabi", "wallet", "Ödeme hesabım", state.profile?.payout_ready ? "Kartla ödeme alıyorsunuz" : needsPayout() ? null : "Online satış için", needsPayout() ? { badge: payoutBadge("Açın") } : {}) : null,
      row(`#/magaza/${state.user.id}`, "bag", "Mağazamı gör"),
      adminSlot) : null,
    group("Hesap ve yardım",
      state.user ? row("#/ayarlar", "settings", "Ayarlar") : null,
      row("#/rehber", "book", "Femoria'yı nasıl kullanırım?"),
      row("#/yazilar", "sparkles", "Yazılar ve ipuçları", "Satış, fiyat ve fotoğraf rehberleri"),
      row("#/destek", "message", "Yardım ve destek"),
      state.user ? row(null, "logout", "Çıkış yap", null, { danger: true, onclick: async () => { await signOut(); toast("Çıkış yaptınız."); navigate("/"); } }) : null),
  );
}

export default async function render(root) {
  if (!state.user) {
    root.append(h("div", { class: "tw-scope space-y-6 pb-4 mx-auto w-full md:max-w-xl" },
      h("h1", { class: "font-display text-3xl text-wine" }, "Profilim"),
      h("div", { class: "bg-white border border-line rounded-2xl p-6 text-center" },
        h("p", { class: "font-display text-xl text-ink mb-1" }, "Henüz giriş yapmadınız"),
        h("p", { class: "text-sm text-muted mb-5" }, "Önce üye olmadan etrafa bakabilirsiniz. Üyelik ancak bir şey satmak ya da almak istediğinizde sorulur."),
        h("div", { class: "grid gap-3" },
          h("a", { class: "min-h-12 grid place-items-center rounded-full bg-wine text-white font-bold", href: "#/giris" }, "Giriş yap"),
          h("a", { class: "min-h-12 grid place-items-center rounded-full border border-wine text-wine font-bold", href: "#/giris?mod=kayit" }, "Üye ol"))),
      linkList()));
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

  const badgesEl = h("div");
  const earningsEl = h("div", { class: "bg-white border border-line rounded-2xl p-4 md:p-5" }, loading());
  const tabBody = h("div", { class: "space-y-3" });
  let tab = "sattiklarim";

  const tabs = h("div", { class: "grid grid-cols-2 p-1 rounded-xl bg-wine-soft", role: "tablist" });
  const drawTabs = () => tabs.replaceChildren(...[["sattiklarim", "Sattıklarım"], ["aldiklarim", "Aldıklarım"]].map(([k, l]) =>
    h("button", { role: "tab", "aria-selected": String(tab === k), class: `min-h-11 rounded-lg text-sm font-semibold text-center ${tab === k ? "bg-white text-wine shadow-sm" : "text-muted"}`, onclick: () => { tab = k; drawTabs(); loadTab(); } }, l)));

  root.append(sellerPanelTop());
  root.append(h("div", { class: "tw-scope mt-5 space-y-5 pb-4 lg:space-y-0 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-8 lg:items-start" },
    h("div", { class: "space-y-5 lg:sticky lg:top-36" },
    h("div", { class: "bg-white border border-line rounded-2xl p-4 md:p-5 flex items-start gap-4" }, avatar, avatarInput,
      h("div", { class: "min-w-0 flex-1" },
        h("h1", { class: "font-display text-2xl text-wine leading-tight truncate" }, p.full_name || "Adınız"),
        h("div", { class: "text-xs text-muted flex items-center gap-1.5 mt-1" }, icon("calendar", 14), months ? `Femoria'da ${months} aydır` : "Femoria'ya yeni katıldınız"),
        state.user.email ? h("div", { class: "text-xs text-muted flex items-center gap-1.5 mt-0.5 min-w-0" }, icon("mail", 14), h("span", { class: "truncate" }, state.user.email), p.email_verified ? h("span", { class: "shrink-0 text-[#0B6B2E] font-semibold" }, "· doğrulandı") : null) : null,
        h("a", { class: "inline-flex items-center min-h-11 text-sm font-semibold text-wine", href: "#/ayarlar" }, "Profili düzenle"),
      ),
    ),
    badgesEl,
    earningsEl,
    linkList(),
    ),
    h("section", { class: "space-y-3 min-w-0" }, h("h2", { class: "px-1 text-xs font-bold uppercase tracking-wide text-muted" }, "Ürünlerim ve aldıklarım"), tabs, tabBody),
  ));
  drawTabs();

  // Güven rozetleri
  userBadges(state.user.id).then((b) => badgesEl.replaceChildren(badgeChips(b) || h("span")));

  // "Kazancım" / Emek Defteri
  myEarnings().then((e) => {
    earningsEl.replaceChildren(
      h("div", { class: "flex items-center justify-between mb-3" }, h("h2", { class: "font-display text-lg text-ink" }, "Kazancım"), h("span", { class: "text-xs font-semibold rounded-full bg-wine-soft text-wine px-2.5 py-1" }, "Bu ay")),
      h("div", { class: "grid grid-cols-2 gap-3" },
        h("div", { class: "rounded-xl bg-wine-soft/60 p-3" }, h("div", { class: "font-display text-2xl text-wine" }, String(e.items_sold ?? 0)), h("div", { class: "text-xs text-muted" }, "ürün sattınız")),
        h("div", { class: "rounded-xl bg-wine-soft/60 p-3" }, h("div", { class: "font-display text-2xl text-wine" }, formatPrice(e.total)), h("div", { class: "text-xs text-muted" }, "toplam kazanç")),
      ),
      e.new_neighbors ? h("p", { class: "text-xs text-muted mt-3 flex items-center gap-1.5" }, icon("users", 14), `Bu ay ${e.new_neighbors} yeni komşuya ulaştınız.`) : null,
    );
  }).catch(() => earningsEl.replaceChildren(h("p", { class: "text-sm text-muted" }, "Kazanç bilgisi şu an yüklenemedi.")));

  // Satıcının kendi ürün kartı: durum rozeti; incelemede / reddedilen ürünler "Satıldı" gibi görünmez
  function sellerCard(it) {
    const review = it.status === "incelemede" || it.status === "reddedildi";
    const c = productCard(review ? { ...it, status: "satista" } : it);
    const meta = c.querySelector(".meta");
    const MOD = {
      incelemede: ["İncelemede", "bg-[#FFF4DC] text-[#8A5A00]"],
      satista: ["Yayında", "bg-[#EFF5F0] text-[#275633]"],
      reddedildi: ["Yayına alınamadı", "bg-[#FBEAEA] text-[#9A2E2E]"],
    }[it.status];
    meta.prepend(h("span", { class: `inline-flex w-fit items-center rounded-none px-2 py-1 text-xs font-bold ${MOD ? MOD[1] : "bg-surface text-muted"}`, "data-status": it.status }, MOD ? MOD[0] : STATUS[it.status] || it.status));
    if (it.status === "incelemede") meta.append(h("p", { class: "m-0 mt-1 text-xs leading-snug text-muted" }, "Genellikle birkaç dakika içinde sonuçlanır."));
    if (it.status === "reddedildi") meta.append(
      h("p", { class: "m-0 mt-1 text-xs leading-snug text-[#9A2E2E]", "data-mod-reason": it.id }, it.moderation_reason || "Ürün kurallara uygun görünmüyor."),
      h("a", { class: "mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-none bg-wine px-3 text-sm font-bold text-white", href: `#/sat?duzenle=${it.id}` }, "Düzenle ve tekrar gönder"));
    if (it.status === "satista") {
      const vEl = h("div", { class: "m-0 mt-1 text-xs leading-snug text-muted", "data-views-7d": it.id, hidden: true });
      meta.append(vEl);
      loadViews().then((v) => { if (v) { vEl.textContent = `${v.perProduct.get(it.id) || 0} görüntülenme (7 gün)`; vEl.hidden = false; } });
    }
    if (review) c.classList.add("opacity-90");
    return c;
  }

  async function loadTab() {
    tabBody.replaceChildren(loading());
    if (tab === "sattiklarim") {
      const items = await myProducts().catch(() => []);
      const rejectedIds = items.filter((it) => it.status === "reddedildi").map((it) => it.id);
      if (rejectedIds.length) moderationNotes(rejectedIds).then((notes) => rejectedIds.forEach((id) => {
        const el = tabBody.querySelector(`[data-mod-reason="${id}"]`);
        if (el && notes[id]?.moderation_reason) el.textContent = notes[id].moderation_reason;
      }));
      tabBody.replaceChildren(...(items.length
        ? [h("div", { class: "space-y-3" }, payoutBand(), h("div", { class: "pgrid lg:grid-cols-3" }, items.map(sellerCard)))]
        : [empty("camera", "Henüz ürün koymadınız", "İlk ürününüzü bugün çekin; gerisini birlikte hallederiz.", h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/sat" }, "İlk ürünümü koyayım"))]));
    } else {
      const orders = await myPurchasesNet().catch(() => []);
      tabBody.replaceChildren(...(orders.length
        ? orders.map((o) => h("a", { class: "card card-link product-card", href: `#/sohbet/${o.conversation_id}` },
            productPhoto({ photos: o.products?.photos, category: o.products?.category || o.conversations?.product_category || "diger", title: o.products?.title || o.conversations?.product_title }),
            h("div", {},
              h("div", { class: "title" }, o.products?.title || o.conversations?.product_title || "Ürün"),
              h("div", { class: "price" }, formatPrice(Math.round((o.unit_price * o.quantity - Number(o.discount_amount || 0)) * 100) / 100)),
              h("div", { class: "meta" }, `${o.quantity} adet · ${ORDER_STATUS[o.status] || o.status}`),
            )))
        : [empty("bag", "Henüz bir şey almadınız", "El emeği ürünlere göz atın.", h("a", { class: "inline-grid place-items-center min-h-12 px-6 rounded-full bg-wine text-white font-bold", href: "#/urunler" }, "Ürünlere bak"))]));
    }
  }
  loadTab();
}
