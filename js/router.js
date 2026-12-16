// Basit hash yönlendirici: #/yol?sorgu=deger
import { state } from "./store.js";
import { errorState, toast, closeTopSheet } from "./ui.js";

const routes = [];
let cleanup = null;
let current = { screen: "vitrin", path: "/" };
let seq = 0; // her render'a numara: geç gelen eski sayfa yenisinin üstüne yazmasın
const listeners = new Set();

// layout: "wide" (vitrin, ürün listesi) | "medium" (sohbet, rehber) | "narrow" (formlar)
export const route = (pattern, screen, load, layout = "wide") => routes.push({ pattern, screen, load, layout });
export const currentScreen = () => current.screen;
export const onRoute = (fn) => (listeners.add(fn), () => listeners.delete(fn));

// ---------- Kaydırma konumu: geri tuşunda kaldığınız yere dönülür, yeni sayfada en üste çıkılır ----------
const scrollMem = new Map(); // geçmiş kaydı no → kaydırma
let entryNo = 0;
let curEntry = 0;
let restoreY = 0;
const stamp = () => {
  if (history.state && history.state.fe != null) return history.state.fe;
  const n = ++entryNo;
  try { history.replaceState({ ...(history.state || {}), fe: n }, ""); } catch { /* yoksay */ }
  return n;
};
try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch { /* yoksay */ }

export function navigate(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (replace) {
    try { history.replaceState({ fe: curEntry }, "", target); } catch { /* yoksay */ }
    scrollMem.delete(curEntry);
    restoreY = 0;
    render();
  } else if (location.hash === target) { restoreY = 0; render(); }
  else location.hash = target;
}

/** Bir önceki sayfaya döner; uygulama içinde geri gidecek yer yoksa (doğrudan bağlantıyla açıldıysa) verilen sayfaya gider. */
export function goBack(fallback = "/") {
  if (history.state && history.state.fe > 1) history.back();
  else navigate(fallback, { replace: true });
}

/** Giriş gerektiren işlemlerden önce çağrılır. Üyelik yalnız gerektiğinde istenir. */
export function requireAuth(next = location.hash.slice(1) || "/") {
  if (state.user) return true;
  navigate(`/giris?next=${encodeURIComponent(next)}`);
  return false;
}

function parse() {
  const raw = location.hash.slice(1) || "/";
  const [pathPart, qs = ""] = raw.split("?");
  const path = pathPart.split("#")[0]; // "/rehber#satmak" → "/rehber" (sayfa içi bölüm)
  return { path: path || "/", query: Object.fromEntries(new URLSearchParams(qs)) };
}

// ---------- İnce ilerleme çubuğu (sayfa yüklenirken) ----------
const bar = (() => {
  let el, delay, reset;
  return {
    start() {
      clearTimeout(delay); clearTimeout(reset);
      delay = setTimeout(() => { // hızlı geçişlerde titremesin
        if (!el) { el = document.createElement("div"); el.id = "route-bar"; el.className = "route-bar"; el.setAttribute("aria-hidden", "true"); document.body.append(el); }
        el.className = "route-bar";
        void el.offsetWidth;
        el.className = "route-bar run";
      }, 120);
    },
    done() {
      clearTimeout(delay);
      if (!el || !el.classList.contains("run")) return;
      el.className = "route-bar end";
      reset = setTimeout(() => { el.className = "route-bar"; }, 520);
    },
  };
})();

function failureText(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "Bağlanınca kaldığınız yerden devam edebilirsiniz. İnternetiniz geri gelince bu sayfa kendiliğinden yenilenir.";
  const m = String(err?.message || err || "");
  if (/Failed to fetch|dynamically imported|Importing a module|NetworkError|Load failed/i.test(m)) return "Sayfa şu an açılamadı. Bağlantınızı kontrol edip bir daha deneyelim mi?";
  return "Bu sayfayı açarken bir aksilik oldu. Bir daha deneyelim mi?";
}

export async function render() {
  const mine = ++seq;
  const { path, query } = parse();
  let match = routes.map((r) => ({ r, m: path.match(r.pattern) })).find((x) => x.m);
  // "#/olmayan-sayfa": ana sayfaya atmak yerine 404 gösterilir (geri tuşu çalışır, adres bozulmaz).
  // "#access_token=…" gibi "/" ile başlamayan parçalar (e-posta bağlantısı kalıntısı) eskisi gibi ana sayfaya gider.
  if (!match && path.startsWith("/") && path !== "/") match = { r: { screen: "yok", layout: "narrow", load: () => import("./views/yok.js") }, m: [] };
  if (typeof cleanup === "function") { try { cleanup(); } catch { /* yoksay */ } }
  cleanup = null;

  if (!match) return navigate("/", { replace: true });
  current = { screen: match.r.screen, path, query };
  listeners.forEach((fn) => fn(current));

  // Her sayfa kendi taze kabuğuna çizilir: yarım kalmış önceki sayfa sonradan gelip yenisinin üstüne yazamaz
  const prev = document.getElementById("app");
  const root = prev.cloneNode(false);
  prev.replaceWith(root);
  root.className = `app app-${match.r.layout}`;
  root.setAttribute("aria-busy", "true");
  document.body.dataset.screen = match.r.screen;
  // önceki sayfanın açık alt sayfaları kapanır (zorunlu onay ekranları hariç)
  document.querySelectorAll("#sheet-root > :not([data-persistent])").forEach((el) => el.remove());
  window.scrollTo(0, 0);
  bar.start();
  let cleanupNext = null;
  try {
    const mod = await match.r.load();
    if (mine !== seq) return;
    cleanupNext = await mod.default(root, { params: match.m.slice(1), query });
    if (mine !== seq) { if (typeof cleanupNext === "function") { try { cleanupNext(); } catch { /* yoksay */ } } return; }
    cleanup = cleanupNext;
  } catch (err) {
    if (mine !== seq) return;
    console.error(err);
    root.className = "app app-narrow";
    root.replaceChildren(errorState(failureText(err), () => render()));
  }
  if (mine !== seq) return;
  bar.done();
  root.removeAttribute("aria-busy");
  if (restoreY > 0) { const y = restoreY; restoreY = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }
  root.focus({ preventScroll: true });
}

function onHashChange() {
  scrollMem.set(curEntry, window.scrollY); // ayrıldığımız sayfanın konumu
  const revisit = !!(history.state && history.state.fe != null); // geri/ileri ile bilinen kayda dönüldü
  curEntry = stamp();
  restoreY = revisit ? scrollMem.get(curEntry) || 0 : 0;
  render();
}

// Beklenmeyen hatalar: sayfa çökmesin, kullanıcı korkutulmasın
let lastErrToast = 0;
function softError(msg) {
  if (Date.now() - lastErrToast < 15000) return;
  lastErrToast = Date.now();
  toast(msg);
}
const NETWORKISH = /Failed to fetch|NetworkError|Load failed|network request failed|timed? ?out/i;

export function startRouter() {
  curEntry = stamp();
  window.addEventListener("hashchange", onHashChange);
  // Android geri tuşu (Capacitor): önce açık pencereyi kapat; yoksa tarayıcı geçmişinde geri git
  window.addEventListener("femoria:back", (e) => { if (closeTopSheet()) e.preventDefault?.(); });
  window.addEventListener("unhandledrejection", (e) => {
    const m = String(e.reason?.message || e.reason || "");
    console.warn("[Femoria] yakalanmamış söz hatası:", e.reason);
    if (NETWORKISH.test(m)) softError("Bağlantıda küçük bir sorun oldu. Bir daha dener misiniz?");
  });
  window.addEventListener("error", (e) => {
    if (/ResizeObserver|Script error/i.test(e.message || "")) return;
    console.warn("[Femoria] beklenmeyen hata:", e.error || e.message);
    if (e.filename && e.filename.startsWith(location.origin)) softError("Bir şeyler ters gitti. Bir daha dener misiniz?");
  });
  render();
}
