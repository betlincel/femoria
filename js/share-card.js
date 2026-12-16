// Paylaşım kartı: mağaza (/m/<id>) ve ürün (/p/<id>) önizleme bağlantıları (api/urun.js + vercel.json rewrite),
// hazır metin, WhatsApp / Kopyala / Paylaş düğmeleri ve canvas ile 1080x1080 paylaşım görseli.
import { h, icon, toast } from "./ui.js";
import { track } from "./api.js";

const BTN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold";
const WINE = "#6E1E39";
const CREAM = "#F9EEF2";

export const storeLink = (id) => `${location.origin}/m/${id}`;
export const productLink = (id) => `${location.origin}/p/${id}`;
export const storeShareText = (link) => `Femoria'da el emeği ürünlerimi görün: ${link}`;
export const productShareText = (link, title) => `Femoria'da el emeği ürünüme bakın${title ? ` (${title})` : ""}: ${link}`;
export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Paylaşım yapıldı: yolculuk kartındaki "mağaza linkini paylaş" adımı bununla işaretlenir. */
export function markShared() {
  try { localStorage.setItem("femoria:store_shared", "1"); } catch { /* yoksay */ }
  try { document.dispatchEvent(new CustomEvent("femoria:journey")); } catch { /* yoksay */ }
}
export const wasShared = () => { try { return localStorage.getItem("femoria:store_shared") === "1"; } catch { return false; } };

// ---------- 1080x1080 görsel ----------
function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous"; // CORS yoksa yüklenmez → düz kart; canvas kirlenmez
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
    setTimeout(() => resolve(null), 8000);
  });
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxWidth || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function coverDraw(ctx, img, x, y, w, h2) {
  const s = Math.max(w / img.naturalWidth, h2 / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h2); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h2 - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * @param {{title:string, sub?:string, photoUrl?:string|null}} o
 * @returns {Promise<Blob>} PNG. Fotoğraf yüklenemez ya da canvas kirlenirse düz renkli karta düşer.
 */
export async function makeShareImage({ title, sub = "El emeği ürünler", photoUrl = null }) {
  try { await document.fonts?.load('700 64px "Plus Jakarta Sans"'); } catch { /* yoksay: sistem yazı tipi */ }
  const font = (w, px) => `${w} ${px}px "Plus Jakarta Sans", -apple-system, "Segoe UI", sans-serif`;
  const draw = (img) => {
    const c = document.createElement("canvas");
    c.width = 1080; c.height = 1080;
    const ctx = c.getContext("2d");
    ctx.fillStyle = WINE; ctx.fillRect(0, 0, 1080, 1080);
    ctx.textBaseline = "alphabetic";
    if (img) {
      coverDraw(ctx, img, 0, 0, 1080, 700);
      ctx.fillStyle = WINE; ctx.fillRect(0, 700, 1080, 380);
      ctx.fillStyle = CREAM; ctx.font = font(600, 34); ctx.fillText(sub, 72, 790);
      ctx.fillStyle = "#FFFFFF"; ctx.font = font(700, 70);
      wrapLines(ctx, title, 936, 2).forEach((l, i) => ctx.fillText(l, 72, 880 + i * 84));
      ctx.fillStyle = CREAM; ctx.font = font(700, 36); ctx.textAlign = "right"; ctx.fillText("Femoria", 1008, 1030); ctx.textAlign = "left";
    } else {
      ctx.fillStyle = CREAM; ctx.fillRect(72, 72, 936, 936);
      ctx.fillStyle = WINE; ctx.font = font(600, 40); ctx.fillText(sub, 132, 220);
      ctx.font = font(800, 104);
      wrapLines(ctx, title, 816, 4).forEach((l, i) => ctx.fillText(l, 132, 400 + i * 124));
      ctx.font = font(700, 48); ctx.fillText("Femoria", 132, 940);
    }
    return c;
  };
  const toBlob = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png yok"))), "image/png"));
  const img = await loadImage(photoUrl);
  if (img) {
    try { return await toBlob(draw(img)); } catch { /* kirlenmiş canvas → düz kart */ }
  }
  return toBlob(draw(null));
}

// ---------- Kart ----------
/**
 * @param {{kind:"store"|"product", id:string, title:string, name:string, photoUrl?:string|null, heading?:string, lead?:string}} o
 */
export function shareCard({ kind, id, name, photoUrl = null, productTitle = "", heading, lead }) {
  const link = kind === "product" ? productLink(id) : storeLink(id);
  const text = kind === "product" ? productShareText(link, productTitle) : storeShareText(link);
  const done = (how) => { markShared(); track(kind === "product" ? "product_shared" : "store_shared", { how }); };

  const wa = h("a", { class: `${BTN} bg-wine text-white active:bg-wine-hover`, href: whatsappUrl(text), target: "_blank", rel: "noopener", "data-share": "whatsapp", onclick: () => done("whatsapp") }, icon("message", 18), "WhatsApp'ta paylaş");
  const copy = h("button", { type: "button", class: `${BTN} border border-wine bg-white text-wine active:bg-wine-soft`, "data-share": "copy", onclick: async () => {
    try { await navigator.clipboard.writeText(text); toast("Bağlantı kopyalandı."); done("copy"); }
    catch { toast("Kopyalanamadı. Metni elle seçip kopyalayabilirsiniz."); }
  } }, icon("file", 18), "Kopyala");
  const share = navigator.share ? h("button", { type: "button", class: `${BTN} border border-wine bg-white text-wine active:bg-wine-soft`, "data-share": "native", onclick: async () => {
    try { await navigator.share({ title: "Femoria", text, url: link }); done("native"); } catch { /* vazgeçti */ }
  } }, icon("share", 18), "Paylaş") : null;

  // Görsel: istek üzerine üretilir (her açılışta canvas çizilmesin)
  const preview = h("div", { class: "grid gap-2.5", hidden: true });
  let objectUrl = null;
  const imgBtn = h("button", { type: "button", class: `${BTN} w-full border border-line bg-surface text-ink active:bg-wine-soft`, "data-share": "image", onclick: async () => {
    imgBtn.disabled = true;
    try {
      const blob = await makeShareImage({ title: name, sub: kind === "product" ? "El emeği ürün" : "El emeği ürünler", photoUrl });
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(blob);
      const file = new File([blob], "femoria-paylasim.png", { type: "image/png" });
      const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      preview.replaceChildren(
        h("img", { src: objectUrl, alt: "Paylaşım görseli önizlemesi", loading: "eager", class: "block aspect-square w-full max-w-xs rounded-none border border-line" }),
        h("div", { class: "grid gap-2.5 sm:grid-cols-2" },
          canShareFile ? h("button", { type: "button", class: `${BTN} bg-wine text-white active:bg-wine-hover`, onclick: async () => {
            try { await navigator.share({ files: [file], text, title: "Femoria" }); done("image"); } catch { /* vazgeçti */ }
          } }, icon("share", 18), "Görseli paylaş") : null,
          h("a", { class: `${BTN} border border-wine bg-white text-wine active:bg-wine-soft`, href: objectUrl, download: "femoria-paylasim.png", onclick: () => done("download") }, icon("image", 18), "Görseli indir")));
      preview.hidden = false;
    } catch (e) { console.warn("[Paylaşım görseli]", e); toast("Görsel hazırlanamadı. Bağlantıyı paylaşabilirsiniz."); }
    imgBtn.disabled = false;
  } }, icon("image", 18), "Paylaşım görseli hazırla");

  return h("section", { class: "tw-scope rounded-none border border-line bg-white p-4", id: kind === "store" ? "magaza-paylas" : "urun-paylas", "data-share-card": kind },
    h("div", { class: "flex items-start gap-3" },
      h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("share", 24)),
      h("div", { class: "min-w-0 flex-1 space-y-1" },
        h("h2", { class: "m-0 text-lg font-bold leading-snug text-ink" }, heading || (kind === "product" ? "Ürünü paylaş" : "Mağazanı paylaş")),
        h("p", { class: "m-0 text-base leading-snug text-muted" }, lead || (kind === "product" ? "Tanıdıklarınıza gönderin; bağlantıya dokunan bu ürünü hemen görür." : "Tanıdıklarınıza gönderin; bağlantıya dokunan ürünlerinizi hemen görür.")))),
    h("p", { class: "m-0 mt-3 break-words rounded-none bg-surface p-3 text-base leading-snug text-ink", "data-share-text": "" }, text),
    h("div", { class: "mt-3 grid gap-2.5 sm:grid-cols-2" }, wa, share, copy),
    h("div", { class: "mt-2.5 grid gap-2.5" }, imgBtn, preview));
}
