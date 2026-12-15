// Yorumlar — ortak parçalar: metin süzgeci, yıldız seçici, puan dağılımı çubukları, yorum kartı (fotoğraf, "Doğrulanmış alıcı",
// satıcı yanıtı, şikâyet) ve satıcının yanıt penceresi. Ürün sayfası, mağaza sayfası ve değerlendirme ekranı kullanır.
import { h, icon, sheet, toast, withIcon } from "./ui.js";
import { state } from "./store.js";
import { reviewPhotoUrl, replyReview } from "./api.js";
import { openLightbox } from "./lightbox.js";
import { openReport } from "./report.js";
import { requireAuth } from "./router.js";

export const REVIEW_MAX = 500;
export const REPLY_MAX = 300;
export const PHOTO_MAX = 3;
export const STAR_LABELS = ["", "Kötü", "Fena değil", "İyi", "Çok iyi", "Harika"];

export const dateTr = (d) => (d ? new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "");

// ---------- Temel süzgeç: bağlantı, telefon, hesap numarası, küfür → "***" ----------
// Sunucudaki public.mask_contact() ile aynı kurallar (asıl güvence sunucudadır; bu yalnız anında geri bildirim içindir).
const TR = "a-zA-ZçğıöşüÇĞİÖŞÜ";
export function maskContact(text) {
  let t = String(text ?? "");
  t = t.replace(/(https?:\/\/|www\.)\S+/gi, "***");
  t = t.replace(/[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|info|biz|xyz|tk|ru|shop|store|site|online|link|me|io|co|tr)(\/\S*)?(?![a-z0-9-])/gi, "***");
  t = t.replace(/(\+?\s*90[\s.-]*)?0?[\s.-]*\(?5[0-9]{2}\)?[\s.-]*[0-9]{3}[\s.-]*[0-9]{2}[\s.-]*[0-9]{2}/g, "***");
  t = t.replace(/(tr\s?)?[0-9][0-9\s-]{12,}[0-9]/gi, "***");
  t = t.replace(new RegExp(`(^|[^${TR}])(orospu|yarrak|amc[iıİ]k|s[iıİ]kt[iıİ]r|s[iıİ]ke[yr][iıİ]|s[iıİ]k[iıİ]k|ibne|pezevenk|gavat|[sş]erefsiz|kahpe|fahi[sş]e)[${TR}]*`, "gi"), "$1***");
  t = t.replace(new RegExp(`(^|[^${TR}])(amk|amq|aq|pi[cç]|g[oö]t)(?![${TR}])`, "gi"), "$1***");
  return t;
}

// ---------- Yıldızlar ----------
export const starLine = (n, { size = "text-sm" } = {}) => h("span", { class: `${size} leading-none tracking-tight text-[#E2A100] whitespace-nowrap`, role: "img", "aria-label": `5 üzerinden ${n} puan` },
  "★".repeat(n), h("span", { class: "text-[#D9CDD2]" }, "★".repeat(5 - n)));

/** Büyük yıldız seçici: dokunma + klavye (oklar, Home/End, 1-5); role=radiogroup. */
export function starPicker({ value = 0, onChange } = {}) {
  let rating = value;
  const label = h("p", { class: "m-0 min-h-[24px] text-center text-base font-semibold text-wine", "aria-live": "polite" });
  const row = h("div", { class: "flex items-center justify-center gap-1", role: "radiogroup", "aria-label": "Puanınız (5 üzerinden)" });
  const btns = [1, 2, 3, 4, 5].map((n) => h("button", {
    type: "button", role: "radio", "aria-label": `${n} yıldız, ${STAR_LABELS[n]}`,
    class: "inline-flex h-14 w-14 items-center justify-center rounded-full text-[40px] leading-none transition-transform active:scale-90 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-wine",
    onclick: () => set(n, true),
    onkeydown: (e) => {
      const k = e.key;
      let to = null;
      if (k === "ArrowRight" || k === "ArrowUp") to = Math.min(5, (rating || 0) + 1);
      else if (k === "ArrowLeft" || k === "ArrowDown") to = Math.max(1, (rating || 2) - 1);
      else if (k === "Home") to = 1;
      else if (k === "End") to = 5;
      else if (/^[1-5]$/.test(k)) to = +k;
      if (to != null) { e.preventDefault(); set(to, true); btns[to - 1].focus(); }
    },
  }, "★"));
  function paint() {
    btns.forEach((b, i) => {
      const n = i + 1;
      b.setAttribute("aria-checked", String(rating === n));
      b.tabIndex = rating ? (rating === n ? 0 : -1) : (n === 1 ? 0 : -1);
      b.classList.toggle("text-[#E2A100]", n <= rating);
      b.classList.toggle("text-[#D9CDD2]", n > rating);
    });
    label.textContent = rating ? STAR_LABELS[rating] : "Dokunarak puan verin";
  }
  function set(n, notify) { rating = n; paint(); if (notify) onChange?.(n); }
  row.append(...btns);
  paint();
  return { el: h("div", { class: "space-y-1" }, row, label), get: () => rating, set: (n) => set(n, false) };
}

// ---------- Puan dağılımı (5-4-3-2-1) ----------
export function ratingBars(dist) {
  const total = [1, 2, 3, 4, 5].reduce((t, n) => t + (dist[n] || 0), 0);
  return h("div", { class: "flex-1 min-w-0 space-y-1.5", role: "group", "aria-label": "Puan dağılımı" }, [5, 4, 3, 2, 1].map((n) => {
    const c = dist[n] || 0;
    const fill = h("span", { class: "block h-full bg-[#E2A100]" });
    fill.style.width = `${total ? Math.round((c / total) * 100) : 0}%`;
    return h("div", { class: "flex items-center gap-2 text-xs text-muted", "aria-label": `${n} yıldız: ${c} yorum` },
      h("span", { class: "w-3 tabular-nums text-ink" }, n), h("span", { class: "text-[#E2A100]", "aria-hidden": "true" }, "★"),
      h("span", { class: "flex-1 h-2 bg-line overflow-hidden", "aria-hidden": "true" }, fill),
      h("span", { class: "w-7 text-right tabular-nums" }, c));
  }));
}

/** Özet: ortalama + yıldız + dağılım çubukları. dist yoksa eldeki satırlardan hesaplanır. */
export function ratingSummary(rows, dist) {
  const d = dist || [1, 2, 3, 4, 5].reduce((o, n) => ({ ...o, [n]: rows.filter((r) => r.rating === n).length }), {});
  const total = [1, 2, 3, 4, 5].reduce((t, n) => t + (d[n] || 0), 0);
  if (!total) return null;
  const avg = [1, 2, 3, 4, 5].reduce((t, n) => t + n * (d[n] || 0), 0) / total;
  return h("div", { class: "flex items-center gap-4" },
    h("div", { class: "shrink-0 text-center" },
      h("div", { class: "text-4xl font-bold text-ink tabular-nums leading-none" }, avg.toFixed(1).replace(".", ",")),
      h("div", { class: "mt-1.5" }, starLine(Math.min(5, Math.round(avg)))),
      h("div", { class: "mt-1 text-xs text-muted" }, `${total} yorum`)),
    ratingBars(d));
}

// ---------- Yorum kartı ----------
export function reviewItem(r, { onChanged, showProduct = false } = {}) {
  const me = state.user?.id;
  const urls = (r.photos || []).map(reviewPhotoUrl).filter(Boolean);
  const thumbs = urls.length ? h("div", { class: "flex flex-wrap gap-2 pt-1" }, urls.map((u, i) => h("button", {
    type: "button", class: "h-16 w-16 shrink-0 overflow-hidden border border-line bg-surface", "aria-label": `Yorum fotoğrafı ${i + 1} / ${urls.length}, büyüt`,
    onclick: () => openLightbox(urls, i, "Yorum fotoğrafı"),
  }, h("img", { src: u, alt: "", class: "h-full w-full object-cover" })))) : null;

  const actions = [];
  if (me && me === r.seller_id && !r.seller_reply) {
    actions.push(h("button", { type: "button", class: "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-wine px-4 text-sm font-semibold text-wine hover:bg-wine-soft",
      onclick: () => replySheet(r, onChanged) }, ...withIcon("message", "Yanıtla")));
  }
  if (me !== r.reviewer_id) {
    actions.push(h("button", { type: "button", class: "inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm text-muted hover:text-wine",
      onclick: () => { if (requireAuth(location.hash.slice(1) || "/")) openReport({ reportedId: r.reviewer_id, productId: r.product_id || null }); } }, icon("flag", 14), "Şikâyet et"));
  }

  return h("article", { class: "space-y-1.5 py-4 first:pt-0 last:pb-0" },
    h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-1" },
      starLine(r.rating),
      h("strong", { class: "text-sm text-ink" }, r.reviewer_name || "Komşu"),
      h("span", { class: "text-xs text-muted" }, dateTr(r.created_at)),
      h("span", { class: "inline-flex items-center gap-1 rounded-full bg-[#EFF5F0] px-2.5 py-0.5 text-xs font-semibold text-[#275633]" }, icon("shield-check", 12), "Doğrulanmış alıcı")),
    showProduct && r.product_title ? h("div", { class: "text-xs text-muted" }, r.product_title) : null,
    r.comment ? h("p", { class: "m-0 whitespace-pre-line break-words text-sm leading-relaxed text-ink/90" }, r.comment) : null,
    thumbs,
    r.seller_reply ? h("div", { class: "mt-2 border-l-2 border-wine bg-surface p-3" },
      h("div", { class: "text-xs font-semibold text-wine" }, "Satıcının yanıtı", r.seller_replied_at ? h("span", { class: "font-normal text-muted" }, ` · ${dateTr(r.seller_replied_at)}`) : null),
      h("p", { class: "m-0 mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ink" }, r.seller_reply)) : null,
    actions.length ? h("div", { class: "flex flex-wrap items-center gap-2" }, actions) : null);
}

/** Özet + liste (ürün ve mağaza sayfaları) */
export function reviewsPanel(rows, { dist = null, onChanged, showProduct = false } = {}) {
  const summary = ratingSummary(rows, dist);
  return h("div", { class: "space-y-4" }, summary,
    h("div", { class: "divide-y divide-line" }, rows.map((r) => reviewItem(r, { onChanged, showProduct }))));
}

// ---------- Satıcı yanıtı ----------
export function replySheet(r, onDone) {
  sheet("Yoruma yanıt yazın", (close) => {
    const note = h("p", { class: "m-0 text-sm text-muted" }, "Yanıtınız yorumun altında herkese görünür ve alıcıya bildirilir. Bir kez yazılır, sonradan değiştirilemez. Telefon ve bağlantı paylaşmayın.");
    const count = h("span", { class: "text-xs tabular-nums text-muted" }, `0/${REPLY_MAX}`);
    const ta = h("textarea", { class: "input", rows: 4, maxlength: REPLY_MAX, "aria-label": "Yanıtınız", placeholder: "Teşekkür edin ya da bir sorunu çözmek için yazın…",
      oninput: () => { count.textContent = `${ta.value.length}/${REPLY_MAX}`; } });
    const send = h("button", { type: "button", class: "inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-wine px-5 text-sm font-semibold text-white disabled:opacity-60", onclick: async () => {
      const text = maskContact(ta.value.trim());
      if (!text) return toast("Lütfen bir yanıt yazın.");
      send.disabled = true;
      try { await replyReview(r.id, text.slice(0, REPLY_MAX)); close(); toast("Yanıtınız yayınlandı."); onDone?.(); }
      catch (e) { toast(e.message || "Yanıt gönderilemedi. Birazdan yeniden deneyin."); send.disabled = false; }
    } }, "Yanıtı yayınla");
    return h("div", { class: "stack" }, note, ta, h("div", { class: "flex justify-end" }, count), send);
  });
}
