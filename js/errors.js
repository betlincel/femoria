// Femoria — kendi barındırdığımız hafif hata izleme (üçüncü taraf servis/SDK yok).
// Yakalar: window 'error', 'unhandledrejection' ve elle çağrılan reportError(err, { ctx }).
// Toplanan: kısaltılmış mesaj/yığın, rota (SORGUSUZ), kısa tarayıcı özeti, oturum açık mı (kullanıcı kimliğini sunucu kendi görür).
// Toplanmayan: e-posta, telefon, adres, mesaj içeriği, sorgu parametreleri. Bkz. docs/hata-izleme.md
// Kendi hatasına yol açmaz: her şey try/catch içinde, başarısızlık sessizdir.
import { supabase, isConfigured } from "./supabase.js";

const MAX_PER_SESSION = 20;      // oturum başına en çok kayıt
const MIN_GAP_MS = 1500;         // iki gönderim arası en az süre (throttle)
const MAX_MSG = 300, MAX_STACK = 2000;
const seen = new Set();          // gönderilmiş imzalar (oturum içi dedupe)
let sent = 0, lastAt = 0, installed = false;

// Kişisel veri olabilecek parçaları siler: e-posta, uzun rakam dizileri (telefon/IBAN/kart), JWT benzeri belirteçler, sorgu dizesi
function scrub(s) {
  return String(s ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[e-posta]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[belirtec]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[sayi]")
    .replace(/\?[^\s)'"#]*/g, "?…");
}
function routeNow() {
  const raw = (location.hash || "#/").replace(/^#/, "").split("?")[0] || "/";
  return raw.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id").slice(0, 120);
}
function uaShort() {
  const u = navigator.userAgent || "";
  const br = (u.match(/(Edg|OPR|SamsungBrowser|Firefox|Chrome|CriOS|FxiOS|Version)\/([\d]+)/) || []);
  const name = { Edg: "Edge", OPR: "Opera", SamsungBrowser: "Samsung", CriOS: "Chrome iOS", FxiOS: "Firefox iOS", Version: "Safari" }[br[1]] || br[1] || "?";
  const os = /Android/.test(u) ? "Android" : /iPhone|iPad|iPod/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac OS/.test(u) ? "macOS" : /Linux/.test(u) ? "Linux" : "?";
  const mobile = /Mobi|Android|iPhone/.test(u) ? "mobil" : "masaüstü";
  return `${name} ${br[2] || ""} · ${os} · ${mobile} · ${innerWidth}px`.slice(0, 190);
}
function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
// Yığından yalnız ilk iki satır imzaya girer; satır/sütun numaraları dışarıda (aynı hata farklı sürümde aynı gruba düşsün)
function signature(msg, stack, ctx) {
  const frames = String(stack || "").split("\n").slice(1, 3).join("|").replace(/:\d+:\d+/g, "").replace(/https?:\/\/[^/]+/g, "");
  return `${ctx || "-"}:${hash(msg + "|" + frames)}`;
}
function authed() { try { return !!JSON.parse(localStorage.getItem("femoria-auth") || "null")?.user; } catch { return false; } }

/** Elle bildirim: reportError(err, { ctx: "odeme" }). Hiçbir zaman fırlatmaz, bir şey döndürmez. */
export function reportError(err, opts = {}) {
  try {
    if (!isConfigured || !supabase) return;
    const e = err instanceof Error ? err : { message: typeof err === "string" ? err : (err?.message || "Bilinmeyen hata"), stack: err?.stack };
    const message = scrub(e.message || String(err)).slice(0, MAX_MSG);
    if (!message) return;
    // Tarayıcı/eklenti kaynaklı gürültü
    if (/ResizeObserver loop|^Script error\.?$|Non-Error promise rejection/i.test(message)) return;
    const stack = scrub(e.stack || "").slice(0, MAX_STACK);
    const ctx = opts.ctx ? String(opts.ctx).slice(0, 40) : null;
    const sig = signature(message, stack, ctx);
    if (seen.has(sig) || sent >= MAX_PER_SESSION) return;
    const now = Date.now();
    if (now - lastAt < MIN_GAP_MS) return;           // throttle: fazlası atılır (aynı hata sonra yine denenebilir)
    seen.add(sig); sent++; lastAt = now;
    const tail = authed() ? " [oturum açık]" : "";
    Promise.resolve(supabase.rpc("log_client_error", {
      p_message: message, p_stack: stack || null, p_route: routeNow(), p_ua: (uaShort() + tail).slice(0, 200),
      p_ctx: ctx, p_sig: sig,
    })).catch(() => {});
  } catch { /* sessiz */ }
}

export function initErrorTracking() {
  if (installed) return;
  installed = true;
  try {
    window.addEventListener("error", (ev) => {
      // Kaynak yükleme hataları (img/script) ev.error taşımaz; yalnız betik hatalarını izle
      if (ev.error || ev.message) reportError(ev.error || new Error(ev.message), { ctx: "pencere" });
    });
    window.addEventListener("unhandledrejection", (ev) => reportError(ev.reason ?? new Error("Yakalanmamış söz reddi"), { ctx: "soz" }));
  } catch { /* sessiz */ }
}
