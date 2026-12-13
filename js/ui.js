// Küçük arayüz yardımcıları: DOM oluşturma, bildirim, alt sayfa, ses, görsel.
import { icon } from "./icons.js";
import { SUPABASE_URL } from "./config.js";

export { icon };

// Koşullu içerik (ör. `koşul ? öğe : null`) append / replaceChildren ile eklendiğinde
// tarayıcı null'ı "null" yazısı olarak basıyor. Bu yöntemler artık null / undefined / false
// değerleri atlar; böylece ekranda yanlışlıkla "null" görünmez.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const name of ["append", "prepend", "replaceChildren"]) {
    const original = proto[name];
    proto[name] = function (...nodes) {
      return original.apply(this, nodes.filter((n) => n != null && n !== false));
    };
  }
}

/** h("button", { class: "btn", onclick }, "Metin") */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  if (tag === "img") { el.decoding = "async"; if (!props || props.loading == null) el.loading = "lazy"; } // görseller görününce yüklensin
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);

// ---------- Güvenli adres denetimi ----------
// Kullanıcının yazabildiği alanlardan (profil fotoğrafı adresi vb.) gelen görsel adresleri yalnız şu durumlarda kabul edilir:
// bu siteden göreli yol, kendi Supabase Storage adresimiz, blob: ya da base64 görsel (data:image/png|jpeg|webp|gif).
// javascript:, dış sitelerdeki izleme pikselleri ve http: reddedilir.
const SUPABASE_HOST = (() => { try { return new URL(SUPABASE_URL).host; } catch { return ""; } })();
export function safeImageUrl(u) {
  if (typeof u !== "string" || !u || u.length > 3_000_000) return null;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(u)) return u;
  if (/^blob:/i.test(u)) return u;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u.startsWith("//") ? null : u; // göreli yol (assets/...)
  try {
    const url = new URL(u);
    if (url.protocol === "https:" && SUPABASE_HOST && url.host === SUPABASE_HOST) return url.href;
  } catch { /* geçersiz adres */ }
  return null;
}

/** Ödeme sağlayıcısına (iyzico) yönlendirme adresi: yalnız https ve iyzico alan adları. */
export function safePaymentUrl(u) {
  try {
    const url = new URL(String(u));
    return url.protocol === "https:" && /(^|\.)(iyzipay|iyzico)\.com$/i.test(url.hostname) ? url.href : null;
  } catch { return null; }
}

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
/** Seçilen dosya makul bir görsel mi? (Asıl doğrulama sunucuda; bu yalnız erken geri bildirim ve kötüye kullanım caydırıcısıdır.) */
export function imageFileProblem(file) {
  if (!file) return "Bir fotoğraf seçmediniz.";
  if (!/^image\//i.test(file.type || "") || /svg/i.test(file.type)) return "Lütfen JPEG, PNG ya da WebP türünde bir fotoğraf seçin.";
  if (file.size > MAX_IMAGE_BYTES) return "Bu fotoğraf biraz büyük; en çok 25 MB olabilir.";
  return null;
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ---------- Biçimlendirme ----------
const tl = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
export const formatPrice = (n) => `${tl.format(Number(n || 0))} TL`;

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return "";
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)} metre`;
  return `${tl.format(Math.round(km * 10) / 10)} km`;
}

export function timeAgo(date) {
  const s = (Date.now() - new Date(date).getTime()) / 1000;
  if (s < 60) return "az önce";
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} saat önce`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} gün önce`;
  return new Date(date).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

export const clockTime = (d) => new Date(d).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

export function monthsSince(date) {
  const d = new Date(date);
  const now = new Date();
  return Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth());
}

export const GENDERS = [["kadin", "Kadın"], ["erkek", "Erkek"], ["belirtilmedi", "Belirtmek istemiyorum"]];

/** Hitap: kadın → "Ayşe Hanım", erkek → "Erdem Bey", belirtilmedi/bilinmiyor → "Ayşe" */
export function hitap(name, gender) {
  const first = String(name || "").trim().split(/\s+/)[0];
  if (!first) return "";
  return gender === "kadin" ? `${first} Hanım` : gender === "erkek" ? `${first} Bey` : first;
}

export function greeting(name, gender) {
  const hr = new Date().getHours();
  const g = hr < 11 ? "Günaydın" : hr < 18 ? "İyi günler" : "İyi akşamlar";
  const who = hitap(name, gender);
  return who ? `${g} ${who}` : g;
}

// ---------- Klavye ve görünür alan ----------
// iOS/Android'de ekran klavyesi açılınca alt sayfa, asistan paneli ve bildirim klavyenin üstünde kalsın:
// --kb (klavyenin yüksekliği) ve --vvh (görünür alanın yüksekliği) CSS değişkenlerini güncel tutar.
const rootEl = document.documentElement;
const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
{
  let raf = 0, lastKb = -1, lastH = -1;
  const sync = () => {
    raf = 0;
    const vv = window.visualViewport;
    if (!vv) return;
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    const vh = Math.round(vv.height);
    if (kb !== lastKb) { lastKb = kb; rootEl.style.setProperty("--kb", `${kb}px`); rootEl.classList.toggle("kb-open", kb > 80); }
    if (vh !== lastH) { lastH = vh; rootEl.style.setProperty("--vvh", `${vh}px`); }
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(sync); };
  window.visualViewport?.addEventListener("resize", queue);
  window.visualViewport?.addEventListener("scroll", queue);
  window.addEventListener("orientationchange", queue);
  sync();
}

// ---------- Bildirim (kuyruklu) ----------
const toastQueue = [];
let toastTimer, toastBusy = false, toastCurrent = "";

function hideToast(el) {
  clearTimeout(toastTimer);
  el.classList.add("out");
  const finish = () => { el.hidden = true; el.classList.remove("in", "out"); toastBusy = false; toastCurrent = ""; showNextToast(); };
  if (reducedMotion()) finish(); else toastTimer = setTimeout(finish, 180);
}

function showNextToast() {
  const el = $("#toast");
  const next = toastQueue.shift();
  if (!el || !next) { toastBusy = false; return; }
  toastBusy = true;
  toastCurrent = next.msg;
  if (next.href) { // tıklanınca sayfaya götüren, ayrıca kapatılabilen bildirim (canlı bildirimler)
    el.replaceChildren(h("span", { class: "flex items-center justify-center gap-3" },
      h("a", { class: "min-w-0 text-left font-medium text-white no-underline", href: `#${next.href}` }, next.msg),
      h("button", { type: "button", class: "-my-2 -mr-4 grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-xl leading-none text-white/80", "aria-label": "Bildirimi kapat",
        onclick: (e) => { e.stopPropagation(); hideToast(el); } }, "×")));
  } else el.textContent = next.msg;
  el.hidden = false;
  el.classList.remove("out");
  el.classList.add("in");
  // Kısa mesaj kısa kalır; sırada bekleyen varsa daha çabuk geçer. Özellikle uzun istenmişse (ms > 3200) istenen süre korunur.
  const natural = Math.max(2200, 1500 + next.msg.length * 40);
  const dur = next.ms > 3200 ? next.ms : Math.min(next.ms, toastQueue.length ? Math.min(natural, 1800) : natural);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hideToast(el), dur);
}

/** Kısa, sıcak bir bildirim gösterir; art arda gelenler sıraya girer, aynı mesaj tekrarlanmaz. */
export function toast(msg, ms = 3200, { href = null } = {}) {
  const el = $("#toast");
  if (typeof href !== "string" || !/^\/[\w\-/?=&%.]*$/.test(href) || href.startsWith("//")) href = null; // yalnız site içi yol
  msg = String(msg ?? "").trim();
  if (!el || !msg) return;
  if (!el.dataset.ready) {
    el.dataset.ready = "1";
    el.setAttribute("aria-live", "polite");
    el.addEventListener("click", () => toastBusy && hideToast(el));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && toastBusy && !el.hidden) hideToast(el); });
  }
  if (toastBusy && msg === toastCurrent) return;
  if (toastQueue.some((q) => q.msg === msg)) return;
  toastQueue.push({ msg, ms, href });
  if (toastQueue.length > 3) toastQueue.shift();
  if (!toastBusy) showNextToast();
}

// ---------- Alt sayfa ----------
const sheetMeta = new WeakMap(); // arka plan öğesi → { close, dismissible }
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const topSheet = () => {
  const list = document.querySelectorAll("#sheet-root > .sheet-backdrop:not(.closing)");
  return list[list.length - 1] || null;
};

// Alt sayfa açıkken arkadaki sayfa dokunmaya ve klavyeye kapanır, kaydırma kilitlenir.
let sheetWatcher = null;
function watchSheets() {
  if (sheetWatcher) return;
  const root = $("#sheet-root");
  const apply = () => {
    const open = !!topSheet();
    rootEl.classList.toggle("sheet-open", open);
    for (const el of document.body.children) {
      if (el.id === "sheet-root" || el.id === "toast" || el.id === "net-strip" || el.id === "route-bar" || el.tagName === "SCRIPT") continue;
      if (open) { if (!el.inert) { el.inert = true; el.dataset.sheetInert = "1"; } }
      else if (el.dataset.sheetInert) { el.inert = false; delete el.dataset.sheetInert; }
    }
  };
  sheetWatcher = new MutationObserver(apply);
  sheetWatcher.observe(root, { childList: true, attributes: true, subtree: false, attributeFilter: ["class"] });
  document.addEventListener("keydown", (e) => {
    const top = topSheet();
    if (!top) return;
    const meta = sheetMeta.get(top);
    if (e.key === "Escape") { if (meta?.dismissible) { e.preventDefault(); e.stopPropagation(); meta.close(); } return; }
    if (e.key !== "Tab") return;
    const box = top.querySelector(".sheet");
    const items = [...box.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
    if (!items.length) { e.preventDefault(); box.focus(); return; }
    const first = items[0], last = items[items.length - 1];
    if (!box.contains(document.activeElement) || document.activeElement === box) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, true);
}

/** Parmakla aşağı çekerek kapatma (tutamaçtan, başlıktan ya da en üstteyken içerikten). */
function enableSheetDrag(box, backdrop, close) {
  let y0 = 0, t0 = 0, dy = 0, tracking = false, dragging = false, fromGrip = false;
  const scrolledInside = (t) => {
    for (let n = t; n && n !== box; n = n.parentElement) if (n.scrollTop > 0) return true;
    return box.scrollTop > 0;
  };
  box.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) { tracking = false; return; }
    const t = e.target;
    fromGrip = !!t.closest?.(".sheet-grip, .sheet-title");
    tracking = !t.closest?.("input, textarea, select, [contenteditable]") && (fromGrip || !scrolledInside(t));
    y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; dragging = false;
  }, { passive: true });
  box.addEventListener("touchmove", (e) => {
    if (!tracking) return;
    dy = e.touches[0].clientY - y0;
    if (!dragging) {
      if (dy > 10 && (fromGrip || box.scrollTop <= 0)) { dragging = true; box.classList.add("dragging"); }
      else { if (dy < -6) tracking = false; return; }
    }
    if (e.cancelable) e.preventDefault();
    const d = Math.max(0, dy);
    box.style.transform = `translateY(${d}px)`;
    backdrop.style.setProperty("--dim", String(Math.max(0.15, 1 - d / 420)));
  }, { passive: false });
  const end = () => {
    if (!dragging) { tracking = false; return; }
    dragging = false; tracking = false;
    box.classList.remove("dragging");
    const speed = dy / Math.max(1, Date.now() - t0);
    if (dy > 110 || (dy > 40 && speed > 0.6)) { box.dataset.dragged = "1"; close(); }
    else { box.style.transform = ""; backdrop.style.removeProperty("--dim"); }
  };
  box.addEventListener("touchend", end);
  box.addEventListener("touchcancel", end);
}

/**
 * Alt sayfa açar. content: Node | (close) => Node. Döndürür: close()
 * Telefonda alttan açılır (tutamaçlı, aşağı çekince kapanır); büyük ekranda ortada durur.
 * dismissible: false → arka plana dokunmak, Esc, aşağı çekmek ve sayfa değiştirmek kapatmaz (zorunlu onaylar için).
 * className: alt sayfaya ek sınıf (isteğe bağlı).
 */
export function sheet(title, content, { dismissible = true, className = "" } = {}) {
  const root = $("#sheet-root");
  watchSheets();
  const opener = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.classList.add("closing");
    box.setAttribute("aria-hidden", "true");
    const done = () => {
      const had = backdrop.contains(document.activeElement);
      backdrop.remove();
      // odak, sayfayı açan düğmeye dönsün (başka bir alt sayfa açılmadıysa)
      if ((had || document.activeElement === document.body) && !topSheet() && opener?.isConnected && opener.focus) opener.focus({ preventScroll: true });
    };
    if (reducedMotion() || !backdrop.isConnected) { done(); return; }
    if (box.dataset.dragged) box.style.transform = "translateY(105%)";
    setTimeout(done, 210);
  };
  const body = typeof content === "function" ? content(close) : content;
  const titleId = `sheet-t-${Math.random().toString(36).slice(2, 8)}`;
  const box = h("div", { class: `sheet ${className}`.trim(), role: "dialog", "aria-modal": "true", tabindex: "-1",
    "aria-labelledby": title ? titleId : null, "aria-label": title ? null : "Pencere" },
    h("div", { class: "sheet-grip", "aria-hidden": "true" }, h("span", {})),
    title ? h("h2", { id: titleId, class: "sheet-title" }, title) : null,
    body,
  );
  const backdrop = h("div", { class: "sheet-backdrop", "data-persistent": dismissible ? null : "1",
    onclick: (e) => dismissible && e.target === backdrop && close() }, box);
  sheetMeta.set(backdrop, { close, dismissible });
  if (dismissible) enableSheetDrag(box, backdrop, close);
  else box.classList.add("locked");
  // Klavye açılınca yazılan alan görünür kalsın
  box.addEventListener("focusin", (e) => {
    if (e.target.matches?.("input, textarea, select")) setTimeout(() => e.target.scrollIntoView?.({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" }), 280);
  });
  root.append(backdrop);
  // Odak pencerenin kendisine gelir: klavye kendiliğinden açılmaz, ekran okuyucu başlığı okur
  box.focus({ preventScroll: true });
  box.scrollTop = 0;
  return close;
}

/** Açık olan en üstteki alt sayfayı kapatır (Android geri tuşu için). Bir sayfa açıksa true döner. */
export function closeTopSheet() {
  const top = topSheet();
  const meta = top && sheetMeta.get(top);
  if (meta?.dismissible) { meta.close(); return true; }
  return !!top; // kapatılamayan (zorunlu) sayfa açıkken geri tuşu da bir şey yapmaz
}

/** Evet/Hayır sorusu — Promise<boolean> */
export function ask(title, text, yes = "Evet", no = "Vazgeç") {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (v, close) => { answered = true; close?.(); resolve(v); };
    sheet(title, (close) => h("div", { class: "stack" },
      text ? h("p", { class: "sheet-text" }, text) : null,
      h("button", { class: "btn btn-primary", type: "button", onclick: () => answer(true, close) }, yes),
      h("button", { class: "btn btn-secondary", type: "button", onclick: () => answer(false, close) }, no),
    ));
    // Arka plana dokunup ya da Esc ile kapatırsa "vazgeç" sayılır (söz asılı kalmasın)
    const bd = $("#sheet-root").lastElementChild;
    const obs = new MutationObserver(() => { if (!bd.isConnected) { obs.disconnect(); if (!answered) resolve(false); } });
    obs.observe($("#sheet-root"), { childList: true });
  });
}

/** Düğmeyi "çalışıyor" durumuna alır/çıkarır (çift dokunmayı önler, dönen halka gösterir). */
export function setBusy(btn, on = true, label) {
  if (!btn) return;
  if (on) {
    if (btn.dataset.busy) return;
    btn.dataset.busy = "1";
    btn.setAttribute("aria-busy", "true");
    btn.disabled = true;
    btn.classList.add("is-loading");
    if (label != null) { btn.dataset.label = btn.textContent; btn.textContent = label; }
  } else {
    if (!btn.dataset.busy) return;
    delete btn.dataset.busy;
    btn.removeAttribute("aria-busy");
    btn.disabled = false;
    btn.classList.remove("is-loading");
    if (btn.dataset.label != null) { btn.textContent = btn.dataset.label; delete btn.dataset.label; }
  }
}

/** Yüklenirken gösterilen yumuşak iskelet. */
export function loading(text = "Bir saniye, hazırlıyorum…") {
  return h("div", { class: "stack", "aria-busy": "true", role: "status" },
    h("span", { class: "sr-only" }, text),
    h("div", { class: "skeleton" }), h("div", { class: "skeleton" }),
  );
}

/** Ürün ızgarası için iskelet kartlar. */
export function skeletonCards(n = 4) {
  return h("div", { class: "skeleton-grid", "aria-busy": "true", role: "status" },
    h("span", { class: "sr-only" }, "Bir saniye, hazırlıyorum…"),
    Array.from({ length: n }, () => h("div", { class: "skeleton-card" },
      h("div", { class: "skeleton sk-img" }), h("div", { class: "skeleton sk-line" }), h("div", { class: "skeleton sk-line short" }))),
  );
}

/** İkonlu, metinli düğme içeriği: [ikon, "Metin"] */
export const withIcon = (name, label) => [icon(name), label];

export function iconCircle(name, cls = "") {
  return h("div", { class: `icon-circle ${cls}`, "aria-hidden": "true" }, icon(name));
}

export function statusScreen(name, text, { spin = false } = {}) {
  const c = iconCircle(name);
  if (spin) c.firstChild.classList.add("spin");
  return h("div", { class: "status-screen", role: "status" }, c, h("p", {}, text));
}

export function emptyState(iconName, title, text, action) {
  return h("div", { class: "empty" },
    iconCircle(iconName),
    h("h3", {}, title),
    text ? h("p", {}, text) : null,
    action || null,
  );
}

/**
 * Yükleme başarısız olduğunda "Tekrar dene" düğmeli, sıcak bir ekran.
 * retry: () => void | Promise — çalışırken düğme dönen halka gösterir. İnternet geri gelince bir kez kendiliğinden denenir.
 */
export function errorState(msg, retry, { title = "Bir aksilik oldu", icon: iconName = "alert", label = "Tekrar dene" } = {}) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const btn = retry ? h("button", { class: "btn btn-primary", type: "button" }, withIcon("refresh", label)) : null;
  const el = h("div", { class: "empty error-state", role: "alert" },
    iconCircle(iconName),
    h("h3", {}, offline ? "İnternet yok gibi görünüyor" : title),
    h("p", {}, msg || (offline ? "Bağlanınca kaldığınız yerden devam edebilirsiniz." : "Bir şeyler yolunda gitmedi. Birazdan tekrar deneyebilirsiniz.")),
    btn,
  );
  if (btn) {
    let running = false;
    const run = async () => {
      if (running) return;
      running = true;
      setBusy(btn, true);
      try { await retry(); } finally { running = false; if (btn.isConnected) setBusy(btn, false); }
    };
    btn.addEventListener("click", run);
    window.addEventListener("online", () => { if (el.isConnected) run(); }, { once: true });
  }
  return el;
}

// ---------- İnternet durumu şeridi ----------
{
  let strip, text, hideTimer;
  const ensure = () => {
    if (strip || !document.body) return;
    text = h("span", {});
    strip = h("div", { id: "net-strip", class: "net-strip", role: "status", "aria-live": "polite" }, icon("alert", 18), text);
    document.body.prepend(strip);
  };
  const show = (msg, cls) => {
    ensure();
    clearTimeout(hideTimer);
    text.textContent = msg;
    strip.className = `net-strip show ${cls}`;
  };
  const offline = () => show("İnternet yok, bağlanınca devam eder", "off");
  const online = () => {
    if (!strip?.classList.contains("show")) return;
    show("Yeniden bağlandınız", "on");
    hideTimer = setTimeout(() => strip.classList.remove("show"), 2200);
  };
  window.addEventListener("offline", offline);
  window.addEventListener("online", online);
  if (navigator.onLine === false) offline();
}

// ---------- Ses: sesli okuma (TTS) — Ayşe Abla'nın kadın sesi ----------
// İsteğe bağlıdır ve varsayılan olarak kapalıdır. Kapalıyken yalnızca kullanıcı
// "Dinle" düğmesine bastığında okunur ({ force: true }).
//
// 1) Asıl ses: ayse-abla Edge Function → Gemini (ya da yedek OpenAI) ile üretilen sabit kadın sesi (her cihazda aynı).
// 2) Yedek: tarayıcının Türkçe sesi; bilinen kadın sesleri seçilir, erkek sesleri atlanır,
//    yalnız erkek sesi varsa ses inceltilir.
let ttsEnabled = false;
export const setTTS = (on) => (ttsEnabled = !!on);
export const ttsOn = () => ttsEnabled;
const hasBrowserTTS = "speechSynthesis" in window;
export const canSpeak = hasBrowserTTS || typeof Audio !== "undefined";

const FEMALE_TR = /(emel|filiz|yelda|seda|zeynep|elif|ay[sş]e|female|kad[ıi]n|google t[uü]rk[cç]e)/i;
const MALE_TR = /(tolga|ahmet|cem|mehmet|male\b|erkek)/i;

let speakSeq = 0;          // yeni okuma eskisini iptal eder
let currentAudio = null;
const audioCache = new Map(); // metin → blob URL (en fazla 30)

/** iPhone: mikrofondan sonra ses hoparlöre kayabiliyor; oturumu "oynatma" olarak ayarlayınca bağlı kulaklığa döner. */
function playbackSession() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* eski tarayıcı */ }
}

export function stopSpeaking() {
  speakSeq++;
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  if (hasBrowserTTS) window.speechSynthesis.cancel();
}

export function speak(text, { force = false } = {}) {
  if ((!ttsEnabled && !force) || !canSpeak || !text) return;
  stopSpeaking();
  const seq = speakSeq;
  const clean = String(text).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  const parts = splitForSpeech(clean);
  playbackSession();
  playCloud(parts, seq).catch((e) => {
    // Ayşe Abla'nın sesi her zaman aynı kalsın: tarayıcı sesine yalnızca sunucu hiç yapılandırılmamışsa düşülür
    if (seq === speakSeq && e?.notConfigured) browserSpeak(parts.slice(e?.from || 0).join(" "));
  });
}

/** Uzun metni ~400 karakterlik, cümle sınırında parçalara böler. */
export function splitForSpeech(text, max = 400) {
  const sentences = text.match(/[^.!?…]+[.!?…]*\s*/g) || [text];
  const parts = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > max && cur) { parts.push(cur.trim()); cur = ""; }
    if (s.length > max) { for (let i = 0; i < s.length; i += max) parts.push(s.slice(i, i + max).trim()); continue; }
    cur += s;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.filter(Boolean);
}

async function cloudAudioUrl(part) {
  if (audioCache.has(part)) return audioCache.get(part);
  const { supabase, isConfigured } = await import("./supabase.js");
    if (!isConfigured) throw Object.assign(new Error("sunucu sesi yok"), { notConfigured: true });
  // Geçici hata (sınır, ağ) olursa kısa beklemeyle yeniden dene: ses asla değişmesin
  let data = null;
  for (let attempt = 0; attempt < 4 && !data; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500 * attempt));
    const res = await supabase.functions.invoke("ayse-abla", { body: { mode: "speak", text: part } });
    if (!res.error && res.data instanceof Blob && res.data.size) data = res.data;
  }
  if (!data) throw new Error("sunucu sesi alınamadı");
  // Gemini WAV ("RIFF"), OpenAI MP3 döndürür; türü ilk baytlardan anla
  const head = new Uint8Array(await data.slice(0, 4).arrayBuffer());
  const isWav = String.fromCharCode(...head) === "RIFF";
  const url = URL.createObjectURL(new Blob([data], { type: isWav ? "audio/wav" : "audio/mpeg" }));
  audioCache.set(part, url);
  if (audioCache.size > 30) { const [k, v] = audioCache.entries().next().value; URL.revokeObjectURL(v); audioCache.delete(k); }
  return url;
}

/** Parçaları sırayla çalar; bir sonrakini çalarken hazırlar. */
async function playCloud(parts, seq) {
  let next = cloudAudioUrl(parts[0]);
  for (let i = 0; i < parts.length; i++) {
    let url;
    try { url = await next; } catch (e) { throw Object.assign(e, { from: i }); }
    if (!url) throw Object.assign(new Error("parça alınamadı"), { from: i });
    if (seq !== speakSeq) return;
    if (i + 1 < parts.length) next = cloudAudioUrl(parts[i + 1]).catch(() => null);
    await new Promise((resolve, reject) => {
      const a = new Audio(url);
      currentAudio = a;
      a.onended = resolve;
      a.onerror = () => reject(Object.assign(new Error("çalınamadı"), { from: i }));
      a.play().catch((e) => reject(Object.assign(e, { from: i })));
    });
    if (seq !== speakSeq) return;
  }
}

function pickBrowserVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("tr"));
  return voices.find((v) => FEMALE_TR.test(v.name))
    || voices.find((v) => !MALE_TR.test(v.name))
    || voices[0] || null;
}

function browserSpeak(text) {
  if (!hasBrowserTTS) return;
  const run = () => {
    const voice = pickBrowserVoice();
    // Yalnız erkek sesi varsa sesi incelt (kadın sesine yaklaştır)
    const onlyMale = voice && MALE_TR.test(voice.name) && !FEMALE_TR.test(voice.name);
    for (const part of splitForSpeech(text, 220)) {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = "tr-TR";
      u.rate = 0.92;
      u.pitch = onlyMale ? 1.45 : 1.1;
      if (voice) u.voice = voice;
      window.speechSynthesis.speak(u);
    }
  };
  // Sesler bazı tarayıcılarda geç yüklenir
  if (window.speechSynthesis.getVoices().length) run();
  else window.speechSynthesis.addEventListener("voiceschanged", run, { once: true });
}

// ---------- Ses: konuşmayı yazıya çevirme (tarayıcı içi) ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!Recognition;

/** Dinlemeye başlar; stop() döndürür. onText(fullText, isFinal) */
export function listen({ onText, onEnd, onError } = {}) {
  if (!Recognition) {
    onError?.("Bu telefon sesle yazmayı desteklemiyor. Klavyeyle yazabilirsiniz.");
    return () => {};
  }
  const rec = new Recognition();
  rec.lang = "tr-TR";
  rec.interimResults = true;
  rec.continuous = true;
  let finalText = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + " ";
      else interim += r[0].transcript;
    }
    onText?.((finalText + interim).trim(), !interim);
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed") onError?.("Mikrofon izni verilmedi. Telefon ayarlarından izin verebilirsiniz.");
    else if (e.error !== "no-speech" && e.error !== "aborted") onError?.("Sesinizi alamadım, bir daha dener misiniz?");
  };
  rec.onend = () => { playbackSession(); onEnd?.(finalText.trim()); };
  rec.start();
  return () => rec.stop();
}

/**
 * Mikrofon düğmesi. Basılı tutunca dinler, bırakınca durur;
 * kısa dokunuşta açık kalır, ikinci dokunuşta durur.
 */
export function micButton({ onText, onEnd, size = "lg", label = "Konuşmak için basılı tutun" } = {}) {
  let stop = null;
  let downAt = 0;
  const btn = h("button", {
    type: "button",
    class: size === "lg" ? "mic-btn" : "mic-sm",
    "aria-label": label,
    title: label,
  }, icon("mic"));

  const start = () => {
    if (stop) return;
    btn.classList.add("listening");
    stop = listen({
      onText,
      onEnd: (t) => { btn.classList.remove("listening"); stop = null; onEnd?.(t); },
      onError: (m) => { toast(m); btn.classList.remove("listening"); stop = null; },
    });
  };
  const end = () => { if (stop) { stop(); } };

  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (stop) { end(); downAt = 0; return; }
    downAt = Date.now();
    start();
  });
  btn.addEventListener("pointerup", () => {
    if (downAt && Date.now() - downAt > 500) end(); // basılı tutup bıraktı
    downAt = 0;
  });
  btn.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stop ? end() : start(); }
  });
  return btn;
}

// ---------- Görsel: küçültme + otomatik ışık düzeltme ----------
export async function prepareImage(source, maxSide = 1280) {
  const img = await loadImage(source);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const hgt = Math.round(img.height * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: hgt });
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, hgt);
  autoLevels(ctx, w, hgt);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Görseli renk düzeltmesi yapmadan JPEG'e çevirip küçültür (yapay zeka çıktısı için; şeffaflık beyaza basılır). */
export async function recompressImage(source, maxSide = 1280, quality = 0.9) {
  const img = await loadImage(source);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Bir adresteki (ör. yüklü ürün fotoğrafı) görseli data URL olarak alır. */
export async function urlToDataUrl(url) {
  const blob = await (await fetch(url, { mode: "cors" })).blob();
  return await recompressImage(blob);
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    if (source instanceof Blob) img.src = URL.createObjectURL(source);
    else img.src = source;
  });
}

// Loş ışıkta çekilmiş fotoğrafı aydınlatır: %1–%99 aralığını tam aralığa yayar.
function autoLevels(ctx, w, hgt) {
  const data = ctx.getImageData(0, 0, w, hgt);
  const px = data.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) hist[(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0]++;
  const total = px.length / 4;
  let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) < total * 0.01) lo++;
  acc = 0;
  while (hi > 0 && (acc += hist[hi]) < total * 0.01) hi--;
  if (hi - lo < 40 || (lo < 8 && hi > 247)) return; // zaten iyi
  const k = 255 / (hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = Math.min(255, Math.max(0, (px[i] - lo) * k));
    px[i + 1] = Math.min(255, Math.max(0, (px[i + 1] - lo) * k));
    px[i + 2] = Math.min(255, Math.max(0, (px[i + 2] - lo) * k));
  }
  ctx.putImageData(data, 0, 0);
}

export async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob();
}

// ---------- Akıllı mesaj kalkanı (istemci tarafı ön uyarı) ----------
// Sunucudaki message_shield_flags() ile aynı kurallar.
export function shieldCheck(text) {
  const t = String(text || "");
  const flags = [];
  if (/(\+?9\s*0|0)?\s*\(?5\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}/i.test(t)) flags.push("telefon");
  if (/tr\s*\d{2}[\s\d]{20,}/i.test(t) || /\biban\b/i.test(t)) flags.push("iban");
  if (/(sokak|sok\.|cadde|cad\.|bulvar|apartman|apt\.|daire|kap[ıi] no|no\s*:\s*\d)/i.test(t)) flags.push("adres");
  if (/(kapora|[öo]n [öo]deme|[öo]nce (para|[öo]deme)|havale yap|eft yap|[şs]ifre|kart numara)/i.test(t)) flags.push("dolandiricilik");
  return flags;
}

// ---------- Yazı düzeltme (ilan başlığı / açıklaması) ----------
const LOWER_WORDS = new Set(["ve", "ile", "için", "veya", "de", "da", "ki", "mi", "mı", "mu", "mü"]);
const UNIT = /^\d*(g|gr|kg|ml|lt|l|cl|cm|mm|m|adet|ad)\.?$/i;
/** "ev yapımı  vişne reçeli - 400 G" → "Ev Yapımı Vişne Reçeli - 400 g" */
export function tidyTitle(text) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return words.map((w, i) => {
    if (UNIT.test(w) && /\d/.test(w)) return w.toLocaleLowerCase("tr-TR");
    if (/^\d/.test(w) || /^[-–—&+/]+$/.test(w)) return w;
    if (UNIT.test(w) && i > 0 && /\d/.test(words[i - 1])) return w.toLocaleLowerCase("tr-TR");
    if (i > 0 && LOWER_WORDS.has(w.toLocaleLowerCase("tr-TR"))) return w.toLocaleLowerCase("tr-TR");
    if (w.length <= 3 && w === w.toLocaleUpperCase("tr-TR") && /\p{L}/u.test(w)) return w; // KDV, XL gibi kısaltmalar
    const lower = w.toLocaleLowerCase("tr-TR");
    return lower.charAt(0).toLocaleUpperCase("tr-TR") + lower.slice(1);
  }).join(" ");
}
/** Cümle başlarını büyütür, noktalamadan önceki boşlukları ve fazla boşlukları temizler. */
export function tidyText(text) {
  const t = String(text || "").replace(/[ \t]+/g, " ").replace(/ +([,.;:!?])/g, "$1").replace(/ *\n */g, "\n");
  return t.replace(/(^|[.!?]\s+|\n)(\p{Ll})/gu, (_, pre, ch) => pre + ch.toLocaleUpperCase("tr-TR")).trim();
}
