// Femoria — uygulama girişi
import { isConfigured } from "./supabase.js";
import { state, initAuth, onChange, LS } from "./store.js";
import { route, startRouter, onRoute, navigate } from "./router.js";
import { subscribeIncoming, track, resetAdminCache, unreadCount, getCategories, categoryTree, notificationUnreadCount } from "./api.js";
import { initAssistant, assistantEvent } from "./assistant.js";
import { toast, h, icon, safeImageUrl } from "./ui.js";
import { iconSVG, ayseAvatarSVG } from "./icons.js";
import { categoryBadge } from "./category-art.js";
import { ensureKvkkConsent } from "./consent.js";
import { loadFavorites } from "./favorites.js";
import { cartCount } from "./cart.js";
import { pickBrowsePlace, getBrowsePlace, placeLabel } from "./components.js";

route(/^\/$/, "vitrin", () => import("./views/vitrin.js"), "bleed");
route(/^\/urunler$/, "urunler", () => import("./views/urunler.js"), "bleed");
// Eski "Yakınımda" bağlantıları yeni ürün listesine gider (kategori ve arama korunur)
route(/^\/yakinimda$/, "urunler", async () => ({
  default: (_root, { query }) => {
    const qs = new URLSearchParams(Object.entries(query).filter(([k]) => ["kategori", "q"].includes(k))).toString();
    navigate(`/urunler${qs ? "?" + qs : ""}`, { replace: true });
  },
}));
route(/^\/sat$/, "sat", () => import("./views/sat.js"), "medium");
route(/^\/mesajlar$/, "mesajlar", () => import("./views/mesajlar.js"), "medium");
route(/^\/favoriler$/, "favoriler", () => import("./views/favoriler.js"), "bleed");
route(/^\/bildirimler$/, "bildirimler", () => import("./views/bildirimler.js"), "bleed");
route(/^\/sepet$/, "sepet", () => import("./views/sepet.js"), "bleed");
route(/^\/odeme$/, "odeme", () => import("./views/odeme.js"), "bleed");
route(/^\/siparislerim$/, "siparislerim", () => import("./views/siparislerim.js"), "bleed");
route(/^\/odeme-hesabi$/, "profil", () => import("./views/odeme-hesabi.js"), "narrow");
route(/^\/magaza\/([\w-]+)$/, "magaza", () => import("./views/magaza.js"), "bleed");
route(/^\/sohbet\/([\w-]+)$/, "mesajlar", () => import("./views/sohbet.js"), "medium");
route(/^\/urun\/([\w-]+)$/, "urun", () => import("./views/urun.js"), "bleed");
route(/^\/profil$/, "profil", () => import("./views/profil.js"));
route(/^\/ayarlar$/, "profil", () => import("./views/ayarlar.js"), "narrow");
route(/^\/rehber$/, "rehber", () => import("./views/rehber.js"), "medium");
route(/^\/yazilar(?:\/([\w-]+))?$/, "yazilar", () => import("./views/yazilar.js"), "wide");
route(/^\/fiyat-hesaplayici$/, "yazilar", () => import("./views/fiyat-hesaplayici.js"), "wide");
route(/^\/giris$/, "giris", () => import("./views/giris.js"), "narrow");
route(/^\/sifre-yenile$/, "giris", () => import("./views/sifre.js"), "narrow");
route(/^\/kazanc$/, "profil", () => import("./views/kazanc.js"), "narrow");
route(/^\/yonetim$/, "urunler", () => import("./views/yonetim.js"), "medium");
route(/^\/yasal\/([\w-]+)$/, "aydinlatma", () => import("./views/yasal.js"), "medium");
route(/^\/destek$/, "aydinlatma", () => import("./views/destek.js"), "medium");
route(/^\/aydinlatma$/, "aydinlatma", () => import("./views/aydinlatma.js"), "medium");

// Rehber bağlantısı: rehbere hiç bakmamış kullanıcıda küçük bir dikkat noktası durur
function paintGuideHint() {
  const dot = document.getElementById("guide-dot");
  if (dot) dot.hidden = !!LS.get("guide_seen");
}
paintGuideHint();
onRoute(({ screen }) => { if (screen === "rehber") { LS.set("guide_seen", true); paintGuideHint(); } });

// Alt menüde aktif sekme
onRoute(({ screen }) => {
  document.querySelectorAll("#bottom-nav a, #site-header a[data-route]").forEach((a) => {
    const active = a.dataset.route === screen;
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
});

// Sağ üstteki yuvarlak profil fotoğrafı
function renderAvatar() {
  const el = document.getElementById("topbar-avatar");
  const p = state.profile;
  const avatar = safeImageUrl(p?.avatar_url);
  if (avatar) el.replaceChildren(h("img", { src: avatar, alt: "" }));
  else if (p?.full_name) el.textContent = p.full_name.trim()[0].toLocaleUpperCase("tr-TR");
  else el.innerHTML = iconSVG("user", 18);
  document.getElementById("account-label").textContent = state.user ? (p?.full_name?.split(" ")[0] || "Hesabım") : "Giriş yap";
  // Giriş yapılmamışsa belirgin "Giriş" düğmesi, yapılmışsa hesap bağlantısı
  document.getElementById("login-pill").hidden = !!state.user;
  document.getElementById("account-link").hidden = !state.user;
  document.querySelector(".fab-face").innerHTML = ayseAvatarSVG(40);
}

// Yeni mesaj: alt menüde kırmızı nokta + Ayşe Abla'nın ilk mesaj yardımı
let stopInbox = () => {};
let lastUserId = null;
onChange(() => {
  renderAvatar();
  ensureKvkkConsent();
  if (state.passwordRecovery) {
    state.passwordRecovery = false;
    navigate("/sifre-yenile", { replace: true });
  }
  if (state.user?.id !== lastUserId) {
    lastUserId = state.user?.id ?? null;
    resetAdminCache();
    loadFavorites();
    refreshUnread();
    refreshNotifs();
    stopInbox();
    stopInbox = subscribeIncoming((msg) => {
      // Sunucudaki sayıyı yenile; migration yoksa bu oturumdaki yeni mesajları sayar
      if (!location.hash.includes(msg.conversation_id)) { if (!countSupported) paintUnread(unread + 1); refreshUnread(); }
      assistantEvent("message_received", msg);
    });
  }
});

// Mesaj simgesindeki okunmamış sohbet sayısı (üst çubuk + alt menü + sekme başlığı)
let unread = 0, countSupported = true;
function paintUnread(n) {
  unread = n;
  for (const id of ["unread-dot", "unread-dot-top"]) {
    const el = document.getElementById(id);
    el.textContent = n > 99 ? "99+" : String(n);
    el.hidden = !n;
  }
  document.title = n ? `(${n}) ${document.title.replace(/^\(\d+\+?\)\s*/, "")}` : document.title.replace(/^\(\d+\+?\)\s*/, "");
}
async function refreshUnread() {
  if (!state.user) return paintUnread(0);
  const n = await unreadCount().catch(() => null);
  if (n === null) { countSupported = false; return; }
  countSupported = true;
  paintUnread(n);
}
window.addEventListener("focus", refreshUnread);
setInterval(() => { if (!document.hidden) refreshUnread(); }, 45000);

// Bildirim merkezi: okunmamış sayısı (masaüstü başlıktaki çan, hesap simgesindeki nokta, profil satırı)
function paintNotifs(n) {
  state.notifUnread = n;
  document.querySelectorAll("[data-notif-badge]").forEach((el) => {
    el.textContent = n > 99 ? "99+" : String(n);
    el.hidden = !n;
  });
  const dot = document.getElementById("notif-dot-account");
  if (dot) dot.hidden = !n;
}
async function refreshNotifs() {
  if (!state.user) return paintNotifs(0);
  const n = await notificationUnreadCount().catch(() => null);
  if (n !== null) paintNotifs(n); // migration yoksa (null) rozet gösterilmez
}
window.addEventListener("focus", refreshNotifs);
window.addEventListener("femoria:notifs", refreshNotifs);
setInterval(() => { if (!document.hidden) refreshNotifs(); }, 60000);

onRoute(({ screen }) => {
  setTimeout(refreshNotifs, 400);
  setTimeout(refreshUnread, screen === "mesajlar" ? 1200 : 300); // sohbet açılınca okundu işaretlenir, ardından sayı güncellenir
  setTimeout(ensureKvkkConsent, 0); // aydınlatma sayfasından çıkınca onay iste
  // Başlıktaki arama kutusu ürün listesi dışında temizlenir
  if (screen !== "urunler") document.getElementById("q").value = "";
  expandFab();
  // Yazı alanı ve yapışık düğmeleri olan ekranlarda Ayşe Abla düğmesi üstüne binmesin (sat formu, sohbet)
  const hash = location.hash.slice(1);
  const hideFab = screen === "sat" || /^\/sohbet\//.test(hash);
  const fab = document.getElementById("assistant-fab");
  if (fab && !document.getElementById("assistant-panel")?.matches(":not([hidden])")) fab.hidden = hideFab;
});

// İlk ziyarette Ayşe Abla paneli kendiliğinden açılıp sayfayı kapatmaz: düğme sessizce halka çizerek dikkat çeker,
// panel kullanıcı dokununca açılır (assistant.js "ayse_intro_done" işaretini görünce karşılamayı atlar).
function welcomeQuietly() {
  if (LS.get("ayse_intro_done")) return;
  LS.set("ayse_intro_done", true);
  const fab = document.getElementById("assistant-fab");
  const ring = h("span", { class: "absolute inset-0 rounded-full ring-2 ring-wine/40 animate-ping motion-reduce:animate-none pointer-events-none", "aria-hidden": "true" });
  fab.append(ring);
  const stop = () => { ring.remove(); clearTimeout(t); };
  const t = setTimeout(stop, 12000);
  fab.addEventListener("click", stop, { once: true });
}

// Ayşe Abla düğmesi: her sayfada birkaç saniye adıyla görünür, sonra avatara küçülür.
let fabTimer;
function expandFab() {
  const fab = document.getElementById("assistant-fab");
  fab.classList.remove("compact");
  clearTimeout(fabTimer);
  fabTimer = setTimeout(() => fab.classList.add("compact"), 3500);
}
window.addEventListener("scroll", () => {
  if (window.scrollY > 40) document.getElementById("assistant-fab").classList.add("compact");
}, { passive: true });

// Kabuktaki ikonlar (alt menü, Ayşe Abla düğmesi)
function paintShell() {
  document.querySelectorAll("[data-icon]").forEach((el) => el.insertAdjacentHTML("afterbegin", iconSVG(el.dataset.icon, 24)));
}

// Altbilgi: telefonda başlıklar akordeon (kapalı başlar), geniş ekranda hepsi açık ve sabit
function footerAccordion() {
  const wide = matchMedia("(min-width: 768px)");
  const groups = [...document.querySelectorAll("#site-footer .ftr-grp")];
  const sync = () => groups.forEach((d) => { d.open = wide.matches; });
  groups.forEach((d) => d.addEventListener("toggle", () => { if (wide.matches && !d.open) d.open = true; }));
  wide.addEventListener("change", sync);
  sync();
}
footerAccordion();

// Başlıktaki arama: sonuçlar "Tüm ürünler" sayfasında gösterilir
document.getElementById("header-search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = document.getElementById("q").value.trim();
  if (q) rememberSearch(q);
  hideSuggest();
  document.getElementById("q").blur();
  navigate(q ? `/urunler?q=${encodeURIComponent(q)}` : "/urunler");
});

// Arama kutusuna odaklanınca: son aramalar + öneriler (telefonda dokunması kolay çipler)
const POPULAR = ["Reçel", "Örgü", "Doğal sabun", "Turşu", "Amigurumi", "Bileklik", "Mum", "Baklava"];
function recentSearches() { const r = LS.get("recent_q", []); return Array.isArray(r) ? r.filter((x) => typeof x === "string").slice(0, 6) : []; }
function rememberSearch(q) { LS.set("recent_q", [q, ...recentSearches().filter((x) => x.toLocaleLowerCase("tr-TR") !== q.toLocaleLowerCase("tr-TR"))].slice(0, 6)); }
const suggestBox = document.getElementById("search-suggest");
const searchInput = document.getElementById("q");
const clearBtn = document.getElementById("search-clear");
function hideSuggest() { suggestBox.hidden = true; }
function paintSuggest() {
  const typed = searchInput.value.trim();
  const go = (q) => { searchInput.value = q; document.getElementById("header-search").requestSubmit(); };
  const chip = (txt, ico) => h("button", { type: "button", class: "inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full bg-surface border border-line text-sm text-ink active:bg-wine-soft hover:border-wine/50 transition-colors", onclick: () => go(txt) }, ico ? icon(ico, 14) : null, txt);
  const parts = [];
  const rec = recentSearches();
  if (rec.length && !typed) {
    parts.push(h("div", { class: "flex items-center justify-between mb-2" },
      h("h3", { class: "text-sm font-semibold text-ink" }, "Son aramalar"),
      h("button", { type: "button", class: "text-sm text-wine font-semibold min-h-[36px] px-1", onclick: () => { LS.set("recent_q", null); paintSuggest(); } }, "Temizle")));
    parts.push(h("div", { class: "flex flex-wrap gap-2 mb-5" }, rec.map((q) => chip(q))));
  }
  const pool = typed ? POPULAR.filter((x) => x.toLocaleLowerCase("tr-TR").includes(typed.toLocaleLowerCase("tr-TR")) && x.toLocaleLowerCase("tr-TR") !== typed.toLocaleLowerCase("tr-TR")) : POPULAR;
  if (typed) parts.push(h("button", { type: "button", class: "w-full flex items-center gap-3 min-h-[48px] text-left text-ink", onclick: () => go(typed) }, h("span", { class: "text-wine" }, icon("search", 18)), h("span", { class: "truncate" }, `“${typed}” için ara`)));
  if (pool.length) {
    parts.push(h("h3", { class: "text-sm font-semibold text-ink mb-2" }, typed ? "Öneriler" : "Çok aranan"));
    parts.push(h("div", { class: "flex flex-wrap gap-2" }, pool.map((q) => chip(q, "search"))));
  }
  suggestBox.replaceChildren(h("div", { class: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4" }, ...parts));
}
function showSuggest() { paintSuggest(); suggestBox.hidden = false; }
searchInput.addEventListener("focus", showSuggest);
searchInput.addEventListener("input", () => { clearBtn.classList.toggle("hidden", !searchInput.value); clearBtn.classList.toggle("flex", !!searchInput.value); paintSuggest(); suggestBox.hidden = false; });
clearBtn.addEventListener("click", () => { searchInput.value = ""; clearBtn.classList.add("hidden"); clearBtn.classList.remove("flex"); searchInput.focus(); });
suggestBox.addEventListener("pointerdown", (e) => e.preventDefault()); // odak kutuda kalsın, çipe dokunma kaybolmasın
searchInput.addEventListener("blur", () => setTimeout(hideSuggest, 120));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !suggestBox.hidden) { hideSuggest(); searchInput.blur(); } });
onRoute(() => hideSuggest());

// Başlıktaki konum düğmesi: il / ilçe seç → o yerin ürünleri
function paintPlace(place = getBrowsePlace()) {
  const label = document.getElementById("place-label");
  const name = [place?.district, place?.city].filter(Boolean).join(", ");
  if (place?.current && name) {
    // İki satır: küçük "Mevcut konum" etiketi + yer adı (kısalıp kaybolmasın)
    label.textContent = place.district || place.city;
    label.title = "Mevcut konum";
  } else {
    label.textContent = placeLabel(place);
    label.title = "";
  }
  document.getElementById("place-pill").title = placeLabel(place);
  // Telefondaki konum çipi: kısa ve net ("Trabzon", "Tüm Türkiye")
  const chip = document.getElementById("place-label-m");
  if (chip) chip.textContent = place?.district || place?.city || "Türkiye";
}
async function openPlacePicker() {
  const place = await pickBrowsePlace();
  if (!place) return;
  const qs = new URLSearchParams();
  if (place.city) qs.set("il", place.city);
  if (place.district) qs.set("ilce", place.district);
  if (place.current) qs.set("konum", "mevcut");
  navigate(`/urunler${qs.toString() ? "?" + qs : ""}`);
}
document.getElementById("place-pill").addEventListener("click", openPlacePicker);
document.getElementById("place-chip")?.addEventListener("click", openPlacePicker);
window.addEventListener("femoria:place", (e) => paintPlace(e.detail));

// Üst kategori çubuğu: "Tüm Kategoriler" paneli (alt kategoriler sütunlar halinde) + ana kategoriler
async function fillCategoryBar() {
  const tree = categoryTree(await getCategories());
  const bar = document.getElementById("category-bar");
  const fcol = document.getElementById("footer-cats");
  const linkCls = "whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-muted hover:text-ink transition-colors";
  for (const g of tree) {
    bar.append(h("a", { href: `#/urunler?kategori=${g.slug}`, class: linkCls, "data-cat": g.slug }, g.name));
    if (fcol && g.slug !== "diger") fcol.append(h("li", {}, h("a", { class: "hover:text-wine transition-colors", href: `#/urunler?kategori=${g.slug}` }, g.name)));
  }
  // Açık kategori vurgulanır
  const paintActive = ({ screen, query }) => {
    const cur = screen === "urunler" ? String(query?.kategori || "").split(",")[0] : "";
    bar.querySelectorAll("a[data-cat]").forEach((a) => {
      const on = !!cur && a.dataset.cat === cur;
      a.classList.toggle("border-wine", on); a.classList.toggle("text-wine", on); a.classList.toggle("font-semibold", on);
      a.classList.toggle("border-transparent", !on); a.classList.toggle("text-muted", !on);
    });
  };
  onRoute(paintActive);

  const btn = document.getElementById("all-cats-btn");
  const mega = document.getElementById("cat-mega");
  mega.replaceChildren(h("div", { class: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6" },
    h("div", { class: "flex items-center justify-between pb-4 mb-5 border-b border-line" },
      h("div", { class: "flex items-center gap-3 flex-wrap" },
        h("h2", { class: "font-display text-xl font-semibold text-ink" }, "Tüm kategoriler ve alt bölümler"),
        h("a", { class: "px-4 py-1.5 rounded-full bg-wine-soft text-wine text-sm font-semibold hover:bg-[#f2dce4]", href: "#/urunler" }, "Tüm ürünleri gör")),
      h("button", { type: "button", id: "mega-close", "aria-label": "Kategori menüsünü kapat", class: "w-10 h-10 rounded-full flex items-center justify-center text-muted hover:bg-surface cursor-pointer" }, icon("x", 20))),
    h("div", { class: "grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-x-6 gap-y-7" }, tree.filter((g) => g.slug !== "diger").map((g) => h("section", { class: "space-y-2" },
      h("a", { class: "flex items-center gap-2 font-semibold text-ink hover:text-wine transition-colors", href: `#/urunler?kategori=${g.slug}` },
        categoryBadge(g.slug, { size: 30 }), h("span", { class: "text-sm" }, g.name)),
      h("ul", { class: "space-y-1 pl-1" }, g.children.map((c) => h("li", {}, h("a", { class: "text-xs sm:text-sm text-muted hover:text-wine hover:underline py-0.5 inline-block", href: `#/urunler?kategori=${c.slug}` }, c.name)))),
    )))));
  const set = (open) => {
    mega.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.querySelector(".all-cats-caret")?.classList.toggle("rotate-180", open);
  };
  btn.addEventListener("click", (e) => { e.stopPropagation(); set(mega.hidden); });
  mega.addEventListener("click", (e) => { if (e.target.closest("a, #mega-close")) set(false); });
  document.addEventListener("click", (e) => { if (!mega.hidden && !e.target.closest("#cat-mega, #all-cats-btn")) set(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !mega.hidden) { set(false); btn.focus(); } });
  onRoute(() => set(false));
}

// Başlıktaki sepet sayısı (sepet bu cihazda tutulur)
function paintCartCount() {
  const n = cartCount();
  const el = document.getElementById("cart-count");
  el.hidden = !n;
  el.textContent = n > 99 ? "99+" : String(n);
  const nav = document.getElementById("cart-count-nav"); // alt gezinme çubuğundaki rozet
  if (nav) { nav.hidden = !n; nav.textContent = n > 99 ? "99+" : String(n); }
}
window.addEventListener("femoria:cart", paintCartCount);
window.addEventListener("storage", (e) => e.key === "femoria:cart" && paintCartCount()); // başka sekmede değişirse

async function main() {
  paintShell();
  paintPlace();
  fillCategoryBar();
  document.getElementById("config-banner").hidden = isConfigured;
  await initAuth();
  renderAvatar();
  loadFavorites();
  paintCartCount();
  welcomeQuietly();
  initAssistant();
  startRouter();
  if (state.authLinkError) toast("Bağlantının süresi dolmuş ya da daha önce kullanılmış. Lütfen yeni bir bağlantı isteyin.", 6000);
  if (state.passwordRecovery) { state.passwordRecovery = false; navigate("/sifre-yenile", { replace: true }); }

  const lastVisit = LS.get("last_visit");
  track("app_open", { returning: !!lastVisit, days_since: lastVisit ? Math.floor((Date.now() - lastVisit) / 864e5) : null });
  LS.set("last_visit", Date.now());
}

// Ana ekrana eklenebilirlik ve çevrimdışı yedek için servis çalışanı
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

main();
