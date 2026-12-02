// Profil — tek hesap: alıcı ve satıcı. "Sattıklarım" / "Aldıklarım" + "Kazancım".
import { h, loading, emptyState, formatPrice, monthsSince, toast, prepareImage, icon, withIcon, safeImageUrl, imageFileProblem } from "../ui.js";
import { state, updateProfile, signOut } from "../store.js";
import { isAdmin, myEarnings, myProducts, myPurchases, userBadges, uploadAvatar } from "../api.js";
import { productCard, badgeChips, productPhoto } from "../components.js";
import { requireAuth, navigate } from "../router.js";

const STATUS = { satista: "Satışta", satildi: "Satıldı", taslak: "Taslak" };
const ORDER_STATUS = { teklif: "Onay bekliyor", anlasildi: "Anlaşıldı", teslim_edildi: "Teslim alındı" };

function linkList() {
  // Yönetici bağlantısı yalnız yöneticilere eklenir (yetki sunucuda denetlenir)
  const adminSlot = h("span", { hidden: true });
  isAdmin().then((yes) => { if (yes) { adminSlot.hidden = false; adminSlot.replaceChildren(h("a", { class: "list-item", href: "#/yonetim" }, icon("shield-check"), h("div", { class: "body" }, h("strong", {}, "Yönetim paneli")), icon("chevron-right"))); } });
  const row = (href, ico, label) => h("a", { class: "list-item", href }, icon(ico), h("div", { class: "body" }, h("strong", {}, label)), icon("chevron-right"));
  return h("div", { class: "list" },
    row("#/siparislerim", "package", "Siparişlerim ve tekliflerim"),
    row("#/kazanc", "wallet", "Kazancım ve ödemelerim"),
    row("#/odeme-hesabi", "wallet", "Ödeme hesabım (online satış)"),
    adminSlot,
    state.user ? row(`#/magaza/${state.user.id}`, "bag", "Mağazamı gör") : null,
    row("#/ayarlar", "settings", "Ayarlar"),
    state.user ? h("button", { class: "list-item", onclick: async () => { await signOut(); toast("Çıkış yaptınız."); navigate("/"); } },
      icon("logout"), h("div", { class: "body" }, h("strong", {}, "Çıkış yap"))) : null,
    row("#/rehber", "book", "Femoria'yı nasıl kullanırım?"),
  );
}

export default async function render(root) {
  if (!state.user) {
    root.append(h("h1", {}, "Profilim"),
      emptyState("user", "Henüz giriş yapmadınız", "Önce üye olmadan etrafa bakabilirsiniz. Üyelik ancak bir şey satmak ya da almak istediğinizde sorulur.",
        h("div", { class: "stack", style: { maxWidth: "320px", margin: "0 auto" } },
          h("a", { class: "btn btn-primary", href: "#/giris" }, "Giriş yap"),
          h("a", { class: "btn btn-secondary", href: "#/giris?mod=kayit" }, "Üye ol"),
        )),
      linkList(),
    );
    return;
  }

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
      avatar.replaceChildren(h("img", { src: safeImageUrl(url) || "", alt: "" }));
    } catch { toast("Fotoğraf yüklenemedi."); }
  } });
  const avatar = h("button", { class: "avatar avatar-lg", "aria-label": "Profil fotoğrafını değiştir", onclick: () => avatarInput.click(), style: { cursor: "pointer" } },
    safeImageUrl(p.avatar_url) ? h("img", { src: safeImageUrl(p.avatar_url), alt: "" }) : (p.full_name || "?")[0].toLocaleUpperCase("tr-TR"));

  const badgesEl = h("div");
  const earningsEl = h("div", { class: "card section" }, loading());
  const tabBody = h("div", { class: "stack" });
  let tab = "sattiklarim";

  const tabs = h("div", { class: "tabs", role: "tablist" });
  const drawTabs = () => tabs.replaceChildren(...[["sattiklarim", "Sattıklarım"], ["aldiklarim", "Aldıklarım"]].map(([k, l]) =>
    h("button", { role: "tab", "aria-selected": String(tab === k), onclick: () => { tab = k; drawTabs(); loadTab(); } }, l)));

  root.append(
    h("div", { class: "profile-head" }, avatar, avatarInput,
      h("div", {},
        h("h1", {}, p.full_name || "Adınız"),
        h("div", { class: "meta" }, icon("calendar"), months ? `Femoria'da ${months} aydır` : "Femoria'ya yeni katıldınız"),
        state.user.email ? h("div", { class: "meta" }, icon("message"), state.user.email, p.email_verified ? h("span", { class: "chip chip-ok" }, "Doğrulandı") : null) : null,
      ),
    ),
    badgesEl,
    earningsEl,
    tabs,
    tabBody,
    h("div", { class: "section" }, linkList()),
  );
  drawTabs();

  // Güven rozetleri
  userBadges(state.user.id).then((b) => badgesEl.replaceChildren(badgeChips(b) || h("span")));

  // "Kazancım" / Emek Defteri
  myEarnings().then((e) => {
    earningsEl.replaceChildren(
      h("div", { class: "section-title" }, h("h2", {}, "Kazancım"), h("span", { class: "chip" }, "Bu ay")),
      h("div", { class: "stats" },
        h("div", { class: "stat" }, h("div", { class: "num" }, e.items_sold), h("div", { class: "lbl" }, "ürün sattınız")),
        h("div", { class: "stat" }, h("div", { class: "num" }, formatPrice(e.total)), h("div", { class: "lbl" }, "toplam kazanç")),
      ),
      h("a", { class: "btn btn-secondary", href: "#/kazanc", style: { marginTop: "12px" } }, "Ödemelerim ve ayrıntılar"),
      e.new_neighbors ? h("p", { class: "meta", style: { marginTop: "12px" } }, icon("users"), `Bu ay ${e.new_neighbors} yeni komşuya ulaştınız.`) : null,
    );
  }).catch(() => earningsEl.replaceChildren(h("p", { class: "muted" }, "Kazanç bilgisi şu an yüklenemedi.")));

  async function loadTab() {
    tabBody.replaceChildren(loading());
    if (tab === "sattiklarim") {
      const items = await myProducts().catch(() => []);
      tabBody.replaceChildren(...(items.length
        ? [h("div", { class: "pgrid pgrid-4" }, items.map((it) => { const c = productCard(it); c.querySelector(".meta").prepend(h("span", { class: `chip ${it.status === "satista" ? "chip-ok" : ""}` }, STATUS[it.status] || it.status)); return c; }))]
        : [emptyState("camera", "Henüz ürün koymadınız", "İlk ürününüzü bugün çekin; gerisini birlikte hallederiz.", h("a", { class: "btn btn-primary", href: "#/sat" }, "Bir şey sat"))]));
    } else {
      const orders = await myPurchases().catch(() => []);
      tabBody.replaceChildren(...(orders.length
        ? orders.map((o) => h("a", { class: "card card-link product-card", href: `#/sohbet/${o.conversation_id}` },
            productPhoto({ photos: o.products?.photos, category: o.products?.category || o.conversations?.product_category || "diger", title: o.products?.title || o.conversations?.product_title }),
            h("div", {},
              h("div", { class: "title" }, o.products?.title || o.conversations?.product_title || "Ürün"),
              h("div", { class: "price" }, formatPrice(o.unit_price * o.quantity)),
              h("div", { class: "meta" }, `${o.quantity} adet · ${ORDER_STATUS[o.status] || o.status}`),
            )))
        : [emptyState("bag", "Henüz bir şey almadınız", "El emeği ürünlere göz atın.", h("a", { class: "btn btn-primary", href: "#/urunler" }, "Ürünlere bak"))]));
    }
  }
  loadTab();
}
