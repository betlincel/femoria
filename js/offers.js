// Özel sipariş / teklif akışı arayüzü: satıcının sohbette hazırladığı teklif formu ve sohbetteki teklif kartı.
// Sunucu kuralları migration 20261206000027'dedir (custom_offers + create_offer / withdraw_offer / reject_offer);
// buradaki denetimler yalnız kullanıcıya erken ve anlaşılır geri bildirim içindir, güvenlik sunucudadır.
import { h, toast, sheet, ask, icon, formatPrice, shieldCheck } from "./ui.js";
import { COMMISSION_RATE, paymentsEnabled } from "./config.js";
import { createOffer, withdrawOffer, rejectOffer, track } from "./api.js";
import { navigate } from "./router.js";

const round2 = (n) => Math.round(n * 100) / 100;
const PCT = Math.round(COMMISSION_RATE * 100);
export const OFFER_LIMITS = { priceMax: 9999999, feeMax: 9999, readyMax: 60, titleMax: 80, descMax: 600 };

/** Teklifin alıcıdan alınacak toplam tutarı (fiyat + alıcı kargo bedeli) */
export const offerTotal = (o) => round2(Number(o.price) + (o.shipping_mode === "alici" ? Number(o.shipping_fee) : 0));
/** Satıcının eline geçecek tutar: komisyon ödenen toplam tutar üzerinden kesilir (ödeme akışıyla aynı) */
export const sellerNet = (total) => round2(total - round2(total * COMMISSION_RATE));

export function shippingText(o) {
  if (o.shipping_mode === "alici") return `Alıcı öder: ${formatPrice(o.shipping_fee)}`;
  if (o.shipping_mode === "elden") return "Elden teslim";
  return "Fiyata dahil";
}

/** "6 gün 4 saat", "5 saat 12 dakika", "12 dakika" */
export function leftText(sec) {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400), hr = Math.floor((s % 86400) / 3600), mn = Math.floor((s % 3600) / 60);
  if (d >= 1) return hr ? `${d} gün ${hr} saat` : `${d} gün`;
  if (hr >= 1) return mn ? `${hr} saat ${mn} dakika` : `${hr} saat`;
  return mn >= 1 ? `${mn} dakika` : "1 dakikadan az";
}
const untilText = (sec) => new Date(Date.now() + sec * 1000).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

// ---------------------------------------------------------------------
// Satıcı: teklif hazırla (alt sayfa)
// ---------------------------------------------------------------------
export function offerSheet({ conversationId, productTitle = "", onCreated }) {
  const f = { title: "", desc: "", price: null, mode: "dahil", fee: null, ready: 7, valid: 7 };
  const num = (v) => { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const lbl = (id, text, hint) => h("div", { class: "grid gap-0.5" }, h("label", { for: id }, text), hint ? h("span", { class: "text-[13px] leading-snug text-muted" }, hint) : null);

  const title = h("input", { class: "input", id: "of-title", maxlength: OFFER_LIMITS.titleMax, autocomplete: "off", enterkeyhint: "next",
    placeholder: "Örn. Mavi tonlarda bebek battaniyesi, 80x100 cm", oninput: (e) => { f.title = e.target.value; } });
  const desc = h("textarea", { class: "input", id: "of-desc", rows: 3, maxlength: OFFER_LIMITS.descMax,
    placeholder: "Renk, ölçü, malzeme gibi ayrıntıları yazabilirsiniz.", oninput: (e) => { f.desc = e.target.value; } });
  const price = h("input", { class: "input", id: "of-price", type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "Örn. 450",
    oninput: (e) => {
      const v = e.target.value.replace(/[^\d,.]/g, "");
      if (v !== e.target.value) e.target.value = v;
      const n = num(v);
      f.price = v === "" || n === null ? null : Math.min(OFFER_LIMITS.priceMax, round2(n));
      paintEarn();
    } });
  const ready = h("input", { class: "input", id: "of-ready", type: "number", inputmode: "numeric", min: 1, max: OFFER_LIMITS.readyMax, value: f.ready,
    oninput: (e) => { f.ready = Math.round(Number(e.target.value)) || 0; } });
  const fee = h("input", { class: "input", id: "of-fee", type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "Örn. 60",
    oninput: (e) => {
      const v = e.target.value.replace(/[^\d,.]/g, "");
      if (v !== e.target.value) e.target.value = v;
      const n = num(v);
      f.fee = v === "" || n === null ? null : Math.min(OFFER_LIMITS.feeMax, round2(n));
      paintEarn();
    } });
  const feeWrap = h("div", { class: "stack", hidden: true }, h("label", { for: "of-fee" }, "Kargo tutarı (TL)"), fee);

  const modeWrap = h("div", { class: "btn-group", role: "group", "aria-label": "Kargo" });
  const MODES = [["dahil", "Fiyata dahil"], ["alici", "Alıcı öder"], ["elden", "Elden"]];
  const drawMode = () => {
    modeWrap.replaceChildren(...MODES.map(([v, l]) => h("button", { type: "button", class: "btn btn-secondary btn-choice", "aria-pressed": String(f.mode === v),
      onclick: () => { f.mode = v; feeWrap.hidden = v !== "alici"; drawMode(); paintEarn(); if (v === "alici") fee.focus({ preventScroll: true }); } }, l)));
  };
  const validWrap = h("div", { class: "btn-group", role: "group", "aria-label": "Geçerlilik süresi" });
  const drawValid = () => validWrap.replaceChildren(...[1, 3, 7, 14].map((d) =>
    h("button", { type: "button", class: "btn btn-secondary btn-choice", "aria-pressed": String(f.valid === d), onclick: () => { f.valid = d; drawValid(); } }, `${d} gün`)));
  drawMode(); drawValid();

  // Eline geçecek tutar: sat.js'teki gibi komisyon COMMISSION_RATE'ten
  const earn = h("div", { class: "tw-scope space-y-1.5 rounded-2xl bg-wine-soft p-4 text-sm text-ink", "aria-live": "polite", hidden: true });
  const paintEarn = () => {
    const p = Number(f.price) || 0;
    if (p <= 0) { earn.hidden = true; return; }
    const sf = f.mode === "alici" ? Number(f.fee) || 0 : 0;
    const total = round2(p + sf), cut = round2(total * COMMISSION_RATE), net = round2(total - cut);
    const row = (a, b, cls = "") => h("div", { class: `flex items-baseline justify-between gap-3 ${cls}` }, h("span", {}, a), h("span", { class: "tabular-nums" }, b));
    earn.hidden = false;
    earn.replaceChildren(
      row("Alıcının ödeyeceği", formatPrice(total), "font-semibold"),
      row(`Femoria komisyonu (%${PCT})`, `− ${formatPrice(cut)}`, "text-muted"),
      h("div", { class: "flex items-baseline justify-between gap-3 border-t border-wine/15 pt-2 text-base font-bold text-wine" }, h("span", {}, "Eline geçecek"), h("span", { class: "tabular-nums" }, formatPrice(net))),
      h("p", { class: "pt-1 text-[13px] leading-snug text-muted" }, f.mode === "alici" ? "Kargo bedeli de ödeme tutarına dahildir; komisyon toplam üzerinden kesilir." : "Ödeme, alıcı ürünü teslim aldığını onayladıktan sonra hesabınıza aktarılır."));
  };

  let busy = false;
  const send = h("button", { type: "button", class: "btn btn-primary btn-xl" }, "Teklifi gönder");
  const problem = () => {
    const t = f.title.replace(/\s+/g, " ").trim();
    if (t.length < 3) return "Ne yapılacağını kısaca yazın (en az 3 harf).";
    if (!f.price || f.price < 1) return "Fiyatı yazın (en az 1 TL).";
    if (f.mode === "alici" && !(f.fee >= 1)) return "Kargo tutarını yazın ya da \"Fiyata dahil\" seçin.";
    if (!(f.ready >= 1 && f.ready <= OFFER_LIMITS.readyMax)) return `Hazırlık süresi 1 ile ${OFFER_LIMITS.readyMax} gün arasında olmalı.`;
    if (shieldCheck(`${f.title} ${f.desc}`).some((x) => x === "iban" || x === "telefon")) return "Teklif metnine telefon ya da IBAN yazmayın; ödeme Femoria üzerinden yapılır.";
    return null;
  };

  sheet("Teklif hazırla", (close) => {
    send.onclick = async () => {
      if (busy) return;
      const pr = problem();
      if (pr) return toast(pr);
      busy = true; send.disabled = true; send.textContent = "Gönderiliyor…";
      try {
        const id = await createOffer(conversationId, {
          title: f.title.replace(/\s+/g, " ").trim(), description: f.desc.trim(), price: f.price,
          shippingMode: f.mode, shippingFee: f.fee || 0, readyDays: f.ready, validDays: f.valid,
        });
        track("offer_created", { mode: f.mode });
        close();
        toast("Teklifiniz gönderildi.");
        onCreated?.(id);
      } catch (e) {
        busy = false; send.disabled = false; send.textContent = "Teklifi gönder";
        toast(e.message || "Teklif gönderilemedi. Tekrar dener misiniz?");
      }
    };
    return h("div", { class: "stack" },
      h("p", { class: "muted" }, productTitle ? `"${productTitle}" sohbetinde alıcıya özel bir teklif gönderirsiniz.` : "Alıcıya özel bir teklif gönderirsiniz.",
        " Alıcı kabul ederse ödeme Femoria üzerinden alınır."),
      lbl("of-title", "Ne yapacaksınız?"), title,
      lbl("of-desc", "Açıklama", "İsteğe bağlı"), desc,
      lbl("of-price", "Fiyat (TL)"), price,
      lbl("of-ready", "Kaç günde hazırlarsınız?", "Kargoya vermeye hazır olacağınız gün sayısı"), ready,
      h("label", {}, "Kargo"), modeWrap, feeWrap,
      h("label", {}, "Teklif kaç gün geçerli olsun?"), validWrap,
      earn,
      send,
    );
  });
}

// ---------------------------------------------------------------------
// Sohbetteki teklif kartı
// ---------------------------------------------------------------------
const STATUS = {
  bekliyor: ["Yanıt bekliyor", "bg-amber-100 text-amber-900"],
  kabul: ["Ödeme sürüyor", "bg-sky-100 text-sky-900"],
  satin_alindi: ["Satın alındı", "bg-emerald-100 text-emerald-900"],
  suresi_doldu: ["Süresi doldu", "bg-line text-muted"],
  geri_cekildi: ["Geri çekildi", "bg-line text-muted"],
  reddedildi: ["Kabul edilmedi", "bg-line text-muted"],
};

/**
 * @param o        list_custom_offers satırı (status sunucu saatine göre; seconds_left: alındığı andaki kalan süre)
 * @param opts     { role: "buyer"|"seller", fetchedAt: ms, onChange: () => void }
 */
export function offerCard(o, { role, fetchedAt = Date.now(), onChange = () => {} } = {}) {
  const seller = role === "seller";
  const total = offerTotal(o);
  const open = o.status === "bekliyor";
  const [statusLabel, tone] = STATUS[o.status] || STATUS.bekliyor;
  const badge = h("span", { class: `shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone}` }, seller && open ? "Yanıt bekliyor" : open ? "Teklif" : statusLabel);

  const row = (a, b, cls = "") => h("div", { class: "flex justify-between gap-4 py-1.5 text-sm" }, h("span", { class: "shrink-0 text-muted" }, a), h("span", { class: `min-w-0 text-right font-semibold text-ink ${cls}` }, b));
  const left = () => Math.max(0, Number(o.seconds_left) - (Date.now() - fetchedAt) / 1000);
  const timeRow = h("div", { class: "flex justify-between gap-4 py-1.5 text-sm" });
  const paintTime = () => {
    if (!open) { timeRow.hidden = true; return; }
    timeRow.replaceChildren(h("span", { class: "shrink-0 text-muted" }, "Geçerlilik"),
      h("span", { class: "min-w-0 text-right font-semibold text-ink" }, `${leftText(left())} kaldı`, h("span", { class: "block text-xs font-normal text-muted" }, `${untilText(left())} tarihine kadar`)));
  };
  paintTime();

  const actions = h("div", { class: "mt-3 grid gap-2" });
  const main = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-wine px-5 text-base font-bold text-white active:bg-wine-hover disabled:opacity-60";
  const ghost = "inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm font-semibold text-muted active:bg-wine-soft";
  const note = (txt) => h("p", { class: "text-center text-sm leading-snug text-muted" }, txt);

  if (open && !seller) {
    actions.append(
      h("button", { type: "button", class: main, onclick: () => { track("offer_accept_click"); navigate(`/odeme?teklif=${o.id}`); } }, icon("lock", 20), "Teklifi kabul et ve öde"),
      h("button", { type: "button", class: ghost, onclick: async (e) => {
        const b = e.currentTarget;
        if (!(await ask("Teklifi kabul etmeyelim mi?", "Satıcıya teklifin kabul edilmediği bildirilir. Dilerseniz sohbetten yeni bir istekte bulunabilirsiniz.", "Evet, kabul etme", "Vazgeç"))) return;
        b.disabled = true;
        try { await rejectOffer(o.id); onChange(); } catch (err) { b.disabled = false; toast(err.message || "Olmadı, tekrar dener misiniz?"); onChange(); }
      } }, "Reddet"));
  } else if (open && seller) {
    actions.append(h("button", { type: "button", class: ghost, onclick: async (e) => {
      const b = e.currentTarget;
      if (!(await ask("Teklifi geri çekelim mi?", "Alıcı artık bu teklifi göremeyecek ve kabul edemeyecek. Sonra yeni bir teklif hazırlayabilirsiniz.", "Evet, geri çek", "Vazgeç"))) return;
      b.disabled = true;
      try { await withdrawOffer(o.id); onChange(); } catch (err) { b.disabled = false; toast(err.message || "Olmadı, tekrar dener misiniz?"); onChange(); }
    } }, "Teklifi geri çek"));
  } else if (o.status === "kabul") {
    actions.append(note(seller ? "Alıcı teklifi kabul etti ve ödeme sayfasında." : "Ödeme sayfası açıldı. Yarım kaldıysa birkaç dakika sonra tekrar deneyebilirsiniz."));
  } else if (o.status === "satin_alindi") {
    actions.append(h("a", { class: "inline-flex min-h-12 w-full items-center justify-center rounded-full border border-wine px-5 text-base font-bold text-wine active:bg-wine-soft",
      href: `#/siparislerim${seller ? "?sekme=satislarim" : ""}` }, "Siparişlerim'de takip et"));
  } else if (o.status === "suresi_doldu") {
    actions.append(note(seller ? "Süresi doldu. İsterseniz yeni bir teklif hazırlayabilirsiniz." : "Bu teklifin süresi doldu. Satıcıdan yeni bir teklif isteyebilirsiniz."));
  } else if (o.status === "geri_cekildi") {
    actions.append(note(seller ? "Bu teklifi geri çektiniz." : "Satıcı bu teklifi geri çekti."));
  } else if (o.status === "reddedildi") {
    actions.append(note(seller ? "Alıcı bu teklifi kabul etmedi." : "Bu teklifi kabul etmediniz."));
  }

  const el = h("div", { class: `my-1.5 w-full rounded-2xl border bg-white p-4 shadow-sm ${open ? "border-wine/40" : "border-line"}`, "data-offer": o.id },
    h("div", { class: "mb-1 flex items-center justify-between gap-3" },
      h("span", { class: "flex min-w-0 items-center gap-2 font-display text-lg text-wine" }, icon("tag", 20), h("span", { class: "truncate" }, "Özel sipariş teklifi")),
      badge),
    h("div", { class: "pb-2 pt-1" },
      h("p", { class: "break-words text-base font-bold leading-snug text-ink" }, o.title),
      o.description ? h("p", { class: "mt-1 whitespace-pre-wrap break-words text-sm leading-snug text-muted" }, o.description) : null),
    h("div", { class: "divide-y divide-line border-t border-line" },
      row("Fiyat", formatPrice(o.price)),
      row("Kargo", shippingText(o)),
      row("Toplam", formatPrice(total), "text-wine"),
      row("Hazırlık", `${o.ready_days} gün`),
      timeRow,
      seller && open ? row("Eline geçecek", `${formatPrice(sellerNet(total))}`) : null),
    seller && open ? h("p", { class: "mt-1 text-xs leading-snug text-muted" }, `Femoria komisyonu (%${PCT}) toplam tutardan düşülmüştür.`) : null,
    open ? h("p", { class: "mt-3 flex gap-2 rounded-xl bg-wine-soft p-3 text-[13px] leading-snug text-ink" },
      h("span", { class: "shrink-0 text-wine" }, icon("file", 18)),
      h("span", {}, "Kişiye özel hazırlanan ürünlerde cayma hakkı sınırlı olabilir; ayrıntı için ", h("a", { class: "font-semibold text-wine underline", href: "#/yasal/iade-politikasi", target: "_blank", rel: "noopener" }, "iade koşullarına"), " bakın.")) : null,
    actions);

  // Süre bilgisi dakikada bir tazelenir; süre dolunca kart sunucudan yeniden istenir
  if (open) {
    const iv = setInterval(() => {
      if (!el.isConnected) { clearInterval(iv); return; } // sohbet yeniden çizildi / sayfa değişti
      if (left() <= 0) { clearInterval(iv); onChange(); return; }
      paintTime();
    }, 30000);
  }
  return el;
}
