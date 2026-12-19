// Femoria — uygulama girişi
import { isConfigured } from "./supabase.js";
import { MAINTENANCE, LEGAL, APP_ENV, legalMissing } from "./config.js";
import { initErrorTracking } from "./errors.js";
initErrorTracking();
import { state, initAuth, onChange, LS } from "./store.js";
import { route, startRouter, onRoute, navigate, currentScreen } from "./router.js";
import { subscribeIncoming, track, isAdmin, resetAdminCache, unreadCount, getCategories, categoryTree, notificationUnreadCount, subscribeNotifications } from "./api.js";
import { initAssistant, assistantEvent } from "./assistant.js";
import { toast, h, icon, safeImageUrl } from "./ui.js";
import { iconSVG, ayseAvatarSVG } from "./icons.js";
import { categoryBadge } from "./category-art.js";
import { ensureKvkkConsent } from "./consent.js";
import { loadFavorites } from "./favorites.js";
import { cartCount } from "./cart.js";
import { pushCardDue, showPushCard, closePushCard, syncPush, dropLocalPush } from "./push.js";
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
route(/^\/siparis\/([\w-]+)$/, "siparislerim", () => import("./views/siparis-takip.js"), "narrow");
route(/^\/degerlendir\/([\w-]+)$/, "siparislerim", () => import("./views/degerlendir.js"), "narrow");
route(/^\/odeme-hesabi$/, "profil", () => import("./views/odeme-hesabi.js"), "narrow");
route(/^\/magaza\/([\w-]+)$/, "magaza", () => import("./views/magaza.js"), "bleed");
route(/^\/sohbet\/([\w-]+)$/, "mesajlar", () => import("./views/sohbet.js"), "medium");
route(/^\/urun\/([\w-]+)$/, "urun", () => import("./views/urun.js"), "bleed");
route(/^\/profil$/, "profil", () => import("./views/profil.js"));
route(/^\/satici$/, "profil", () => import("./views/satici.js"), "wide");
route(/^\/ayarlar$/, "profil", () => import("./views/ayarlar.js"), "narrow");
route(/^\/rehber$/, "rehber", () => import("./views/rehber.js"), "medium");
route(/^\/yazilar(?:\/([\w-]+))?$/, "yazilar", () => import("./views/yazilar.js"), "wide");
route(/^\/fiyat-hesaplayici$/, "yazilar", () => import("./views/fiyat-hesaplayici.js"), "wide");
route(/^\/giris$/, "giris", () => import("./views/giris.js"), "narrow");
route(/^\/kayit$/, "giris", () => import("./views/giris.js"), "narrow"); // davet bağlantısı kısa adresi: #/kayit?davet=KOD
route(/^\/sifre-yenile$/, "giris", () => import("./views/sifre.js"), "narrow");
// Eski adres (bildirim/e-posta/yer imi): yeni sayfaya yönlendir
route(/^\/kazanc$/, "profil", async () => ({ default: async () => navigate("/kazanclarim", { replace: true }) }), "narrow");
route(/^\/kazanclarim$/, "profil", () => import("./views/kazanclarim.js"), "medium");
route(/^\/kuponlarim$/, "profil", () => import("./views/kuponlarim.js"), "narrow");
route(/^\/yonetim$/, "urunler", () => import("./views/yonetim.js"), "medium");
route(/^\/yasal\/([\w-]+)$/, "aydinlatma", () => import("./views/yasal.js"), "medium");
route(/^\/destek$/, "aydinlatma", () => import("./views/destek.js"), "medium");
route(/^\/aydinlatma$/, "aydinlatma", () => import("./views/aydinlatma.js"), "medium");

// Sekme başlığı: rota başına varsayılan (kendi başlığını koyan sayfalar — ürün, yasal, destek, yazılar — bunu sonradan ezer)
const TITLES = [
  [/^\/$/, "Femoria — mahallenin el emeği pazarı"], [/^\/urunler$/, "Ürünler"], [/^\/sat$/, "Ürün sat"], [/^\/mesajlar$/, "Mesajlar"],
  [/^\/sohbet\//, "Sohbet"], [/^\/favoriler$/, "Favorilerim"], [/^\/bildirimler$/, "Bildirimler"], [/^\/sepet$/, "Sepetim"],
  [/^\/odeme$/, "Ödeme"], [/^\/siparislerim$/, "Siparişlerim"], [/^\/odeme-hesabi$/, "Ödeme hesabım"], [/^\/magaza\//, "Mağaza"],
  [/^\/profil$/, "Hesabım"], [/^\/satici$/, "Satıcı paneli"], [/^\/ayarlar$/, "Ayarlar"], [/^\/rehber$/, "Kullanım rehberi"], [/^\/yazilar/, "Yazılar"],
  [/^\/giris$/, "Giriş yap / Üye ol"], [/^\/sifre-yenile$/, "Şifre yenile"], [/^\/kazanclarim$/, "Kazançlarım"], [/^\/kuponlarim$/, "Kuponlarım"],
  [/^\/yonetim$/, "Yönetim"], [/^\/aydinlatma$/, "Aydınlatma metni (KVKK)"], [/^\/destek$/, "Destek ve iletişim"], [/^\/fiyat-hesaplayici$/, "Fiyat hesaplayıcı"],
];
onRoute(({ path, screen }) => {
  if (screen === "yok") return; // 404 kendi başlığını koyar
  const hit = TITLES.find(([re]) => re.test(path));
  const base = hit ? (hit[1].includes("Femoria") ? hit[1] : `${hit[1]} — Femoria`) : "Femoria";
  document.title = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
});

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

// Askıdaki hesap: üstte bilgi bandı (giriş serbest; yeni ilan/sipariş/mesaj sunucuda engellenir)
function paintSuspendBanner() {
  const reason = state.user && state.profile?.suspended_at ? (state.profile.suspended_reason || "Ayrıntı için destekle iletişime geçin") : null;
  let el = document.getElementById("suspend-banner");
  if (!reason) { el?.remove(); return; }
  const mail = LEGAL.email;
  const next = h("div", { id: "suspend-banner", role: "alert", class: "tw-scope bg-wine px-4 py-3 text-center text-[14px] font-semibold leading-snug text-white" },
    `Hesabınız askıya alındı: ${reason}. Destek: `,
    mail ? h("a", { href: `mailto:${mail}`, class: "inline-flex min-h-11 items-center break-all underline" }, mail)
      : h("a", { href: "#/destek", class: "inline-flex min-h-11 items-center underline" }, "Destek sayfası"));
  if (el) el.replaceWith(next); else document.body.prepend(next);
}
onChange(paintSuspendBanner);

// Yeni mesaj: alt menüde kırmızı nokta + Ayşe Abla'nın ilk mesaj yardımı
let stopInbox = () => {};
let stopNotifs = () => {};
let lastUserId = null;
onChange(() => {
  renderAvatar();
  ensureKvkkConsent();
  if (state.passwordRecovery) {
    state.passwordRecovery = false;
    navigate("/sifre-yenile", { replace: true });
  }
  if (state.user?.id !== lastUserId) {
    const hadUser = !!lastUserId;
    lastUserId = state.user?.id ?? null;
    // Canlı bildirim akışı + push aboneliği (çıkışta bu cihazın abonelik bağı bırakılır)
    stopNotifs();
    stopNotifs = subscribeNotifications({ onInsert: onLiveNotif, onResync: refreshNotifs });
    if (state.user) syncPush(state.user.id); else if (hadUser) { dropLocalPush(); closePushCard(); }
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

// Canlı bildirim (Supabase Realtime): rozet anında artar, kısa bir toast çıkar, bildirim merkezi açıksa listeye eklenir.
// Kısa sürede çok bildirim gelirse tek toast'ta birleşir. Sohbet o kişiyle açıksa o sohbetin mesaj bildirimi gösterilmez.
const SAFE_PATH = /^\/[\w\-/?=&%.]*$/;
const liveSeen = new Set();
let liveBuf = [], liveTimer = 0;
const inThatChat = (n) => n.kind === "mesaj" && !!n.link && location.hash.slice(1).split("?")[0] === n.link;
function onLiveNotif(n) {
  if (!n?.id || liveSeen.has(n.id)) return;
  liveSeen.add(n.id);
  if (liveSeen.size > 100) liveSeen.delete(liveSeen.values().next().value);
  window.dispatchEvent(new CustomEvent("femoria:notif-new", { detail: n }));
  if (inThatChat(n)) { setTimeout(refreshNotifs, 2500); return; } // sohbet zaten açık: rozet ve toast yok (sohbet okunmuş sayılır)
  paintNotifs((state.notifUnread || 0) + 1);
  setTimeout(refreshNotifs, 2500); // sunucudaki kesin sayı
  liveBuf.push(n);
  if (!liveTimer) liveTimer = setTimeout(flushLive, 1200);
  if (["mesaj", "teklif", "ozel_teklif", "yeni_siparis", "odeme_onaylandi"].includes(n.kind)) offerPush(7500);
}
function flushLive() {
  const list = liveBuf.filter((n) => !inThatChat(n));
  liveBuf = []; liveTimer = 0;
  if (!list.length || document.hidden) return;
  if (list.length === 1) {
    const n = list[0];
    toast(String(n.subject || "Yeni bildiriminiz var").slice(0, 90), 5000, { href: typeof n.link === "string" && SAFE_PATH.test(n.link) && !n.link.startsWith("//") ? n.link : "/bildirimler" });
  } else toast(`${list.length} yeni bildiriminiz var`, 5000, { href: "/bildirimler" });
}

// Telefona bildirim izni kartı: yalnız ilk sohbet/siparişten sonra bir kez ve kullanıcı çalışmıyorken
let offerTimer = 0;
function offerPush(delay = 1500) {
  if (!state.user || !pushCardDue()) return;
  clearTimeout(offerTimer);
  offerTimer = setTimeout(() => {
    if (!state.user || document.hidden || ["sat", "odeme"].includes(currentScreen()) || location.hash.startsWith("#/sohbet/")) return;
    showPushCard(state.user.id, (r) => {
      if (r.ok) toast("Tamam, haber vereceğiz.");
      else if (r.reason === "reddedildi") toast("Bildirim izni verilmedi. İsterseniz tarayıcı ayarlarından açabilirsiniz.");
      else if (r.reason === "hata") toast("Bildirim açılamadı, biraz sonra tekrar deneyin.");
    });
  }, delay);
}
// Bildirime tıklayınca (uygulama açıksa) servis çalışanı sayfayı odaklar ve gideceği yolu yollar
navigator.serviceWorker?.addEventListener("message", (e) => {
  const link = e.data?.type === "femoria:go" ? e.data.link : null;
  if (typeof link === "string" && SAFE_PATH.test(link) && !link.startsWith("//")) navigate(link);
});
setInterval(() => { if (!document.hidden) refreshNotifs(); }, 60000);

let prevPath = "/";
onRoute(({ screen, path }) => {
  // Bir sohbet ya da ödeme ekranından çıkıldı: ilk mesaj/sipariş sonrası bildirim iznini nazikçe sor
  if (/^\/(sohbet\/|odeme$)/.test(prevPath) && !/^\/(sohbet\/|odeme$|sat$)/.test(path)) offerPush();
  if (/^\/(sohbet\/|odeme$|sat$)/.test(path)) closePushCard();
  prevPath = path;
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

// Arama kutusu (ARIA combobox): odaklanınca son aramalar + çok aranan; yazınca (250 ms bekleyerek) kategori, ürün
// başlığı ve "bunu mu demek istediniz" önerileri. Ok tuşları / Enter / Esc ile kullanılır; en çok 6 öneri.
const POPULAR = ["Reçel", "Örgü", "Doğal sabun", "Turşu", "Amigurumi", "Bileklik", "Mum", "Baklava"];
const SUG_MAX = 6;
const recentSearches = () => { const r = LS.get("recent_q", []); return Array.isArray(r) ? r.filter((x) => typeof x === "string").slice(0, 6) : []; };
function rememberSearch(q) { LS.set("recent_q", [q, ...recentSearches().filter((x) => x.toLocaleLowerCase("tr-TR") !== q.toLocaleLowerCase("tr-TR"))].slice(0, 6)); }
const suggestBox = document.getElementById("search-suggest");
const searchInput = document.getElementById("q");
const clearBtn = document.getElementById("search-clear");
const searchForm = document.getElementById("header-search");
let sugItems = [], sugActive = -1, sugSeq = 0, sugTimer = 0, sugData = { cats: [], products: [], fix: null }, sugFor = "", sugCats = [], disc = null;
const loadDisc = () => (disc ? Promise.resolve(disc) : import("./discover.js").then((m) => (disc = m)).catch(() => null));
const foldQ = (s) => (disc ? disc.fold(s) : String(s).toLocaleLowerCase("tr-TR"));

function hideSuggest() { suggestBox.hidden = true; sugActive = -1; searchInput.setAttribute("aria-expanded", "false"); searchInput.removeAttribute("aria-activedescendant"); }
function setActive(i) {
  sugActive = sugItems.length ? (i + sugItems.length) % sugItems.length : -1;
  sugItems.forEach((it, k) => it.el.setAttribute("aria-selected", String(k === sugActive)));
  if (sugActive >= 0) { searchInput.setAttribute("aria-activedescendant", sugItems[sugActive].el.id); sugItems[sugActive].el.scrollIntoView?.({ block: "nearest" }); }
  else searchInput.removeAttribute("aria-activedescendant");
}
const goSearch = (q) => { searchInput.value = q; searchForm.requestSubmit(); };
const goTo = (path) => { hideSuggest(); searchInput.blur(); navigate(path); };

function paintSuggest() {
  const typed = searchInput.value.trim();
  const keep = sugActive >= 0 ? sugItems[sugActive]?.key : null;
  const groups = []; // { title, chips, rows: [{ key, label, icon, run }] }
  if (!typed) {
    const rec = recentSearches();
    if (rec.length) groups.push({ title: "Son aramalar", rows: rec.map((q) => ({ key: "r:" + q, label: q, icon: "clock", run: () => goSearch(q) })) });
    groups.push({ title: "Çok aranan", chips: true, rows: POPULAR.map((q) => ({ key: "p:" + q, label: q, icon: "search", run: () => goSearch(q) })) });
  } else {
    groups.push({ title: null, rows: [{ key: "t:" + typed, label: `“${typed}” için ara`, icon: "search", run: () => goSearch(typed) }] });
    const d = sugFor === typed ? sugData : { cats: [], products: [], fix: null };
    let room = SUG_MAX;
    if (d.fix) groups.push({ title: "Bunu mu demek istediniz?", rows: [{ key: "f:" + d.fix, label: d.fix, icon: "sparkles", run: () => goSearch(d.fix) }] });
    const cats = d.cats.slice(0, room); room -= cats.length;
    if (cats.length) groups.push({ title: "Kategoriler", rows: cats.map((c) => ({ key: "c:" + c.slug, label: c.name, icon: "grid", run: () => goTo(`/urunler?kategori=${c.slug}`) })) });
    const prods = d.products.slice(0, room); room -= prods.length;
    if (prods.length) groups.push({ title: "Ürünler", rows: prods.map((p) => ({ key: "u:" + p.id, label: p.title, icon: "bag", run: () => goTo(`/urun/${p.id}`) })) });
    const fq = foldQ(typed);
    const pop = POPULAR.filter((x) => foldQ(x).includes(fq) && foldQ(x) !== fq && !d.products.some((p) => foldQ(p.title) === foldQ(x))).slice(0, Math.max(0, room));
    if (pop.length && !d.fix) groups.push({ title: "Çok aranan", rows: pop.map((q) => ({ key: "p:" + q, label: q, icon: "search", run: () => goSearch(q) })) });
  }
  sugItems = [];
  let n = 0;
  const optEl = (row) => {
    const el = h("div", { id: `sug-${n++}`, role: "option", "aria-selected": "false", tabindex: "-1",
      class: row.chip
        ? "inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full bg-surface border border-line text-sm text-ink cursor-pointer aria-selected:border-wine aria-selected:bg-wine-soft hover:border-wine/50"
        : "flex items-center gap-3 min-h-[48px] px-2 text-ink cursor-pointer hover:bg-surface aria-selected:bg-wine-soft",
      onclick: row.run }, h("span", { class: "text-wine shrink-0", "aria-hidden": "true" }, icon(row.icon, row.chip ? 14 : 18)), h("span", { class: "truncate" }, row.label));
    sugItems.push({ el, key: row.key, run: row.run });
    return el;
  };
  const kids = groups.map((g, gi) => {
    const hid = `sug-g${gi}`;
    return h("div", { role: "group", "aria-labelledby": g.title ? hid : null, "aria-label": g.title ? null : "Ara", class: gi ? "mt-3" : "" },
      g.title ? h("h3", { id: hid, class: "text-sm font-semibold text-muted mb-1 px-2" }, g.title) : null,
      g.chips ? h("div", { class: "flex flex-wrap gap-2" }, g.rows.map((r) => optEl({ ...r, chip: true }))) : g.rows.map(optEl));
  });
  const hasRecent = !typed && recentSearches().length;
  suggestBox.replaceChildren(h("div", { class: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3" },
    h("div", { id: "search-listbox", role: "listbox", "aria-label": "Arama önerileri" }, kids),
    hasRecent ? h("button", { type: "button", class: "mt-2 text-sm text-wine font-semibold min-h-[44px] px-2", onclick: () => { LS.set("recent_q", null); paintSuggest(); } }, "Son aramaları temizle") : null,
    h("div", { class: "sr-only", role: "status", "aria-live": "polite" }, typed ? `${sugItems.length} öneri` : "")));
  const idx = keep ? sugItems.findIndex((it) => it.key === keep) : -1;
  if (idx >= 0) setActive(idx);
  else { sugActive = -1; searchInput.removeAttribute("aria-activedescendant"); }
}
function showSuggest() { paintSuggest(); suggestBox.hidden = false; searchInput.setAttribute("aria-expanded", "true"); }

async function fetchSuggest() {
  const typed = searchInput.value.trim();
  const seq = ++sugSeq;
  if (typed.length < 2) { sugFor = ""; return; }
  const m = await loadDisc();
  if (!m || seq !== sugSeq) return;
  if (!sugCats.length) sugCats = await getCategories().catch(() => []);
  if (seq !== sugSeq) return;
  // Kategori eşleşmeleri anında, ürünler istekten sonra
  sugFor = typed; sugData = { cats: m.matchCategories(typed, sugCats, 2), products: [], fix: null };
  paintSuggest();
  const res = await m.searchSuggestions(typed, sugCats).catch(() => null);
  if (!res || seq !== sugSeq) return;
  sugData = res; sugFor = typed;
  if (!suggestBox.hidden) paintSuggest();
}

searchInput.addEventListener("focus", () => { loadDisc(); showSuggest(); });
searchInput.addEventListener("input", () => {
  const has = !!searchInput.value;
  clearBtn.classList.toggle("hidden", !has); clearBtn.classList.toggle("flex", has);
  sugActive = -1; sugSeq++; clearTimeout(sugTimer);
  showSuggest();
  sugTimer = setTimeout(fetchSuggest, 250); // her tuşta istek atılmaz
});
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (suggestBox.hidden) showSuggest();
    setActive(e.key === "ArrowDown" ? sugActive + 1 : (sugActive < 0 ? sugItems.length : sugActive) - 1);
  } else if (e.key === "Enter" && !suggestBox.hidden && sugActive >= 0) {
    e.preventDefault();
    sugItems[sugActive]?.run();
  }
});
clearBtn.addEventListener("click", () => { searchInput.value = ""; clearBtn.classList.add("hidden"); clearBtn.classList.remove("flex"); sugSeq++; searchInput.focus(); showSuggest(); });
suggestBox.addEventListener("pointerdown", (e) => e.preventDefault()); // odak kutuda kalsın, öneriye dokunma kaybolmasın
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

// Alt bilgideki telif satırı: şirket unvanı girildiyse o görünür
function paintLegalFooter() {
  const el = document.getElementById("footer-legal");
  if (el && LEGAL.company) el.textContent = `© ${new Date().getFullYear()} ${LEGAL.company} · Femoria — kadın emeğinin mahalle pazarı`;
}

// Eksik yasal/iletişim bilgisi: yalnız YÖNETİCİYE (oturum başına bir kez) ve konsola
let legalWarned = false;
async function warnLegalAdmin() {
  const miss = legalMissing();
  if (legalWarned || !miss.length || !state.user) return;
  legalWarned = true;
  console.warn(`[Femoria] Yasal/iletişim bilgisi eksik (js/config.js → LEGAL): ${miss.join(", ")}. Ortam: ${APP_ENV}.`);
  if (await isAdmin().catch(() => false)) toast(`Yönetici uyarısı: yasal bilgiler eksik (${miss.join(", ")}). js/config.js → LEGAL`, 9000);
}

async function main() {
  if (MAINTENANCE.on) { (await import("./maintenance.js")).showMaintenance(); return; }
  paintShell();
  paintLegalFooter();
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
  warnLegalAdmin();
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

// Açılışta beklenmedik bir hata (ör. ağ yok) olursa boş sayfa yerine "tekrar dene" göster
main().catch((err) => {
  console.error(err);
  const app = document.getElementById("app");
  if (app) import("./ui.js").then(({ errorState }) => app.replaceChildren(errorState("Femoria şu an açılamadı. Bağlantınızı kontrol edip bir daha deneyelim mi?", () => location.reload())));
});
