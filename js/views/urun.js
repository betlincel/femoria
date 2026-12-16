// Ürün sayfası — telefonda tam genişlik kaydırmalı galeri, yapışık satın alma çubuğu, açılır bölümler; geniş ekranda iki sütun.
import { h, formatPrice, monthsSince, toast, loading, emptyState, ask, icon, safeImageUrl } from "../ui.js";
import { categoryBadge } from "../category-art.js";
import { state } from "../store.js";
import { moderationNotes, getProduct, similarProducts, photoUrl, categoryOf, categoryPath, startConversation, setProductStatus, removeProduct, track, DELIVERY_LABEL } from "../api.js";
import { reportLink } from "../report.js";
import { sellerStars, badgeChips, breadcrumb, favButton, cartButton, productRow, addProductToCart, softImage, emptyBlock, PILL_PRIMARY, PILL_SECONDARY, priceDrop } from "../components.js";
import { inCart } from "../cart.js";
import { rememberProduct } from "../recent.js";
import { trackView } from "../views-track.js";
import { recentlyViewed } from "../discover.js";
import { hasAiNote } from "../ai-images.js";
import { navigate, requireAuth } from "../router.js";
import { offerSheet } from "./siparislerim.js";
import { starsText } from "./magaza.js";
import { sellerStats, productReviews, setFollow, sellerResponseMinutes, firstOrderOffer } from "../api.js";
import { COMMISSION_RATE } from "../config.js";
import { shareCard } from "../share-card.js";

const CIRCLE = "inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/95 text-ink shadow-md hover:text-wine active:scale-90 transition-all [&.is-fav]:text-wine [&.is-fav_svg]:fill-wine [&_.icon]:w-5 [&_.icon]:h-5";
const SECTION = "group border-t border-line first:border-t-0";
const SUMMARY = "flex items-center justify-between gap-3 min-h-[52px] px-4 md:px-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-base font-semibold text-ink";

export default async function render(root, { params: [id] }) {
  root.append(loading());
  let failed = false;
  const p = await getProduct(id).catch((e) => { console.error("[Ürün]", e); failed = !!(e && !/not found|no rows|PGRST116/i.test(`${e.code || ""} ${e.message || ""}`)); return null; });
  root.replaceChildren();
  if (!p) {
    root.append(h("div", { class: "tw-scope max-w-3xl mx-auto px-4 py-10" }, failed
      ? emptyBlock("alert", "Ürün açılamadı", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: PILL_PRIMARY, onclick: () => { root.replaceChildren(); render(root, { params: [id] }); } }, "Yeniden dene"))
      : emptyBlock("bag", "Bu ürünü bulamadık", "Satılmış ya da satıcısı kaldırmış olabilir.", h("a", { class: PILL_PRIMARY, href: "#/urunler" }, "Ürünlere göz atın"))));
    return;
  }

  rememberProduct(p.id);
  trackView(p.id);
  liftAssistant();
  document.title = `${p.title} — Femoria`;
  const mine = state.user?.id === p.seller_id;
  const cat = categoryOf(p.category);
  const photos = p.photos.map(photoUrl).filter(Boolean);
  const seller = p.seller || {};
  const review = mine && (p.status === "incelemede" || p.status === "reddedildi"); // satıcı kendi ürününü incelemede / reddedilmiş görür
  const sold = !review && (p.status !== "satista" || (p.stock != null && Number(p.stock) <= 0));
  const aiNote = photos.length && hasAiNote(p.description);
  const placeText = [p.neighborhood, p.district, p.city].filter(Boolean).join(", ");

  // ----- Galeri: parmakla yatay kaydırma, sayaç, dokununca büyütme -----
  let cur = 0;
  const goTo = (i) => { cur = i; rail.scrollTo({ left: i * rail.clientWidth, behavior: "smooth" }); paintGallery(); };
  const slides = photos.length
    ? photos.map((u, i) => h("button", {
      type: "button", class: "w-full h-full shrink-0 snap-center bg-surface cursor-zoom-in", "aria-label": `Fotoğrafı büyüt (${i + 1}/${photos.length})`,
      onclick: () => openLightbox(photos, i, p.title, (n) => { cur = n; rail.scrollLeft = n * rail.clientWidth; paintGallery(); }),
    }, softImage(h("img", { src: u, alt: i === 0 ? p.title : "", class: `w-full h-full object-cover ${sold ? "opacity-70" : ""}`, loading: i === 0 ? "eager" : "lazy", decoding: "async" }))))
    : [h("div", { class: "w-full h-full shrink-0 snap-center flex items-center justify-center bg-surface" }, categoryBadge(p.category, { size: 190 }))];
  const rail = h("div", { class: "flex w-full h-full overflow-x-auto snap-x snap-mandatory no-scrollbar overscroll-x-contain" }, ...slides);
  const counter = photos.length > 1 ? h("span", { class: "absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-ink/75 text-white text-xs font-semibold tabular-nums pointer-events-none" }, `1/${photos.length}`) : null;
  const dots = photos.length > 1 ? photos.map(() => h("span", { class: "h-1.5 rounded-full transition-all" })) : [];
  const thumbs = photos.length > 1 ? photos.map((u, i) => h("button", {
    type: "button", "aria-label": `Fotoğraf ${i + 1}`, onclick: () => goTo(i),
    class: "w-20 h-20 rounded-xl overflow-hidden border-2 bg-surface transition-all shrink-0",
  }, softImage(h("img", { src: u, alt: "", class: "w-full h-full object-cover" })))) : [];
  function paintGallery() {
    if (counter) counter.textContent = `${cur + 1}/${photos.length}`;
    dots.forEach((d, i) => { d.classList.toggle("bg-wine", i === cur); d.classList.toggle("w-4", i === cur); d.classList.toggle("bg-[#D9CDD2]", i !== cur); d.classList.toggle("w-1.5", i !== cur); });
    thumbs.forEach((t, i) => { t.classList.toggle("border-wine", i === cur); t.classList.toggle("border-line", i !== cur); t.classList.toggle("opacity-75", i !== cur); });
  }
  rail.addEventListener("scroll", () => {
    const i = Math.round(rail.scrollLeft / (rail.clientWidth || 1));
    if (i !== cur && i >= 0 && i < photos.length) { cur = i; paintGallery(); }
  }, { passive: true });
  paintGallery();

  const gallery = h("div", { class: "min-w-0 md:space-y-4" },
    h("div", { class: "relative aspect-square md:aspect-[4/5] max-h-[78vh] w-[calc(100%-2rem)] md:w-full mx-4 md:mx-0 mt-3 md:mt-0 rounded-none overflow-hidden bg-surface border border-line" },
      rail,
      sold ? h("span", { class: "absolute top-3 left-3 px-3.5 py-1.5 rounded-lg bg-ink/90 text-white text-sm font-semibold pointer-events-none" }, "Satıldı") : null,
      h("div", { class: "absolute top-3 right-3 flex flex-col gap-2" },
        favButton(p.id, { cls: CIRCLE }),
        h("button", { type: "button", class: CIRCLE, "aria-label": "Paylaş", title: "Paylaş", onclick: () => shareProduct(p) }, icon("share"))),
      aiNote ? h("span", { class: "absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 text-wine text-[11px] font-semibold shadow-sm pointer-events-none" }, icon("sparkles", 13), "Yapay zeka ile düzenlendi") : null,
      counter),
    dots.length ? h("div", { class: "flex md:hidden justify-center items-center gap-1.5 pt-2.5", "aria-hidden": "true" }, ...dots) : null,
    thumbs.length ? h("div", { class: "hidden md:flex items-center gap-3 overflow-x-auto no-scrollbar pb-1" }, ...thumbs) : null);

  // ----- Fiyat, başlık, kısa bilgiler -----
  const drop = sold ? null : priceDrop(p);
  // Satıcının herkese açık "ilk sipariş" indirimi varsa küçük rozet (KOD gösterilmez; sepette otomatik uygulanır)
  const firstOffer = h("div", { hidden: true, "data-first-order": "" });
  if (!sold && state.user?.id !== p.seller_id) {
    firstOrderOffer(p.seller_id).then((o) => {
      if (!o) return;
      const what = o.type === "yuzde" ? `%${Number(o.value)}` : formatPrice(o.value);
      const min = o.min_basket ? ` · en az ${formatPrice(o.min_basket)}` : "";
      firstOffer.replaceChildren(h("span", { class: "inline-flex items-center gap-1 rounded-full bg-[#EFF5F0] px-2.5 py-0.5 text-xs font-semibold text-[#275633]" }, icon("tag", 13), `İlk siparişe ${what} indirim${min}`));
      firstOffer.hidden = false;
    }).catch(() => {});
  }
  const header = h("div", { class: "px-4 md:px-0 space-y-2.5" },
    h("div", { class: "flex items-end justify-between gap-3" },
      Number(p.price) > 0
        ? h("div", { class: "min-w-0 space-y-1" },
            drop ? h("div", { class: "flex flex-wrap items-center gap-x-2 gap-y-1" },
              h("span", { class: "inline-flex items-center gap-1 rounded-full bg-[#F8E4EA] px-2.5 py-0.5 text-xs font-semibold text-[#9A2E4F]" }, icon("tag", 13), "Fiyatı düştü"),
              h("span", { class: "text-base tabular-nums text-[#6F6267] line-through", "aria-label": `Eski fiyat ${formatPrice(drop.old)}` }, formatPrice(drop.old))) : null,
            h("span", { class: `block text-[1.75rem] leading-none sm:text-4xl font-bold tabular-nums ${drop ? "text-[#9A2E4F]" : "text-wine"}` }, formatPrice(p.price)),
            drop ? h("div", { class: "text-sm font-semibold text-[#9A2E4F]" }, `${formatPrice(drop.diff)} daha ucuz · %${drop.pct} indirim`) : null)
        : h("span", { class: "text-lg font-semibold text-muted" }, "Fiyat için satıcıya yazın"),
      p.status === "satista" && p.stock != null ? h("span", { class: `text-sm font-semibold pb-0.5 ${p.stock <= 3 ? "text-[#9A5B00]" : "text-muted"}` },
        p.stock === 1 ? "Son 1 adet" : p.stock <= 3 ? `Son ${p.stock} adet` : `Stokta ${p.stock} adet`) : null,
      sold ? h("span", { class: "text-sm font-semibold text-[#9A2E2E] pb-0.5" }, "Satıldı") : null),
    firstOffer,
    h("h1", { class: "font-display text-xl sm:text-3xl font-semibold text-ink leading-snug break-words" }, p.title),
    h("a", { href: `#/magaza/${p.seller_id}`, class: "flex items-center gap-2 min-h-[32px] text-sm text-muted hover:text-wine", "aria-label": "Satıcının puanı ve yorumları" },
      h("span", { class: "font-semibold text-ink truncate max-w-[10rem]" }, seller.full_name || "Komşu"), topRating(p.seller_id)),
    h("div", { class: "flex flex-wrap gap-2 pt-0.5" },
      chip("truck", DELIVERY_LABEL[p.delivery]),
      placeText ? chip("map-pin", placeText) : null,
      chip(null, cat.name)));

  const online = !!seller.payout_ready;
  const elden = p.delivery === "elden";
  const stripItem = (ic, title, text, attrs = {}) => h(attrs.href || attrs.onclick ? (attrs.href ? "a" : "button") : "div", { class: "flex items-start gap-2.5 min-w-0 bg-white p-3 text-left", ...attrs },
    h("span", { class: "text-wine shrink-0 mt-0.5" }, icon(ic, 18)),
    h("span", { class: "min-w-0 block" }, h("span", { class: "block text-[13px] font-semibold text-ink leading-tight" }, title), h("span", { class: "block text-xs text-muted leading-snug mt-0.5" }, text)));
  const trust = h("section", { class: "mx-4 md:mx-0 rounded-none border border-line bg-line grid grid-cols-2 gap-px overflow-hidden", "aria-label": "Güvenli alışveriş" },
    online ? stripItem("lock", "Güvenli ödeme", "iyzico ile; para onayınıza dek bekler")
      : stripItem("lock", elden ? "Ödeme elden" : "Ödeme teslimde", elden ? "Ürünü görerek teslim alırken" : "Satıcıyla sohbette anlaşırsınız"),
    stripItem("message", "Satıcıya mesaj", "Almadan önce sorun", mine ? {} : { type: "button", onclick: () => writeSeller(p) }),
    stripItem("shield-check", "Cayma ve iade", "Koşulları okuyun", { href: "#/yasal/iade-politikasi" }),
    stripItem("truck", "Tahmini teslimat", elden ? "Buluşma yerini satıcıyla belirlersiniz" : p.delivery === "ikisi" ? "Elden ya da genelde 2-5 iş günü içinde kargoda" : "Genelde 2-5 iş günü içinde kargoya verilir"));

  const sections = h("div", { class: "mx-4 md:mx-0 rounded-none border border-line bg-white overflow-hidden" },
    p.description ? h("details", { class: SECTION, open: true },
      h("summary", { class: SUMMARY }, "Açıklama", chevron()),
      h("p", { class: "px-4 md:px-5 pb-4 text-[15px] text-ink/90 leading-relaxed whitespace-pre-line break-words m-0" }, p.description)) : null,
    h("details", { class: SECTION },
      h("summary", { class: SUMMARY }, "Teslimat ve iade", chevron()),
      h("div", { class: "px-4 md:px-5 pb-4 text-[15px] text-ink/90 leading-relaxed space-y-2" },
        h("p", { class: "m-0" }, h("strong", {}, "Teslimat: "), DELIVERY_LABEL[p.delivery] || "Satıcıyla konuşarak"),
        placeText ? h("p", { class: "m-0" }, h("strong", {}, "Konum: "), placeText) : null,
        h("p", { class: "m-0" }, h("strong", {}, "İade: "), "Ürünü teslim alırken kontrol edin. Anlatılandan farklıysa onaylamadan önce satıcıya yazın; çözülmezse Femoria ekibine şikâyet edebilirsiniz."))),
    reviewsSection(p.id));

  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto md:px-6 lg:px-8 md:py-8 w-full pb-28 md:pb-8" },
    h("div", { class: "hidden md:block mb-6" }, breadcrumb(["Ana sayfa", "#/"], ...categoryPath(p.category).map((c) => [c.name, `#/urunler?kategori=${c.slug}`]), [p.title])),
    h("div", { class: "grid grid-cols-1 md:grid-cols-12 md:grid-rows-[auto_1fr] gap-5 md:gap-x-8 lg:gap-x-12 md:gap-y-6 items-start" },
      h("div", { class: "md:col-span-5 lg:col-span-6 md:col-start-1 md:row-start-1 min-w-0" }, gallery),
      h("div", { class: "md:col-span-7 lg:col-span-6 md:col-start-6 lg:col-start-7 md:row-start-1 md:row-span-2 md:sticky md:top-48 xl:top-36 space-y-5 min-w-0" },
        review ? moderationBand(p) : null,
        header,
        h("div", { class: "px-4 md:px-0 space-y-4" }, mine ? ownerActions(p) : buyerActions(p),
          mine && p.status === "satista" ? shareCard({ kind: "product", id: p.id, name: p.title, productTitle: p.title, photoUrl: p.photos?.length ? photoUrl(p.photos[0]) : null }) : null),
        trust, sellerCard(p, seller)),
      h("div", { class: "md:col-span-5 lg:col-span-6 md:col-start-1 md:row-start-2 space-y-5 min-w-0" },
        sections,
        h("div", { class: "px-4 md:px-0 flex justify-center" }, reportLink({ reportedId: p.seller_id, productId: p.id, label: "Bu ilanı şikâyet et", next: `/urun/${p.id}` })))),
    h("div", { class: "similar mt-8 px-4 md:px-0" }),
    h("div", { class: "recent-seen mt-8 px-4 md:px-0" }),
    mine ? ownerBar(p) : buyBar(p, sold)));

  similarProducts(p).then((items) => {
    if (!items.length) return;
    const row = productRow(items, "Benzer ürünler");
    root.querySelector(".similar")?.append(h("section", {},
      h("div", { class: "flex items-end justify-between gap-4 mb-3" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Benzer ürünler"), h("div", { class: "flex gap-2" }, row.arrows)), row.rail));
  }).catch(() => {});

  // Son baktıklarım: bu cihazda gezilen son ürünler (bu ürün hariç)
  recentlyViewed([p.id], 12).then((items) => {
    if (!items.length) return;
    const row = productRow(items, "Son baktıklarım");
    root.querySelector(".recent-seen")?.append(h("section", { "aria-label": "Son baktıklarım" },
      h("div", { class: "flex items-end justify-between gap-4 mb-3" }, h("h2", { class: "font-display text-xl sm:text-3xl font-semibold text-ink" }, "Son baktıklarım"), h("div", { class: "flex gap-2" }, row.arrows)), row.rail));
  }).catch(() => {});
}

// Yapışık çubukla çakışmasın: Ayşe Abla düğmesini çubuğun üstüne al, sayfadan çıkınca eski yerine döndür
function liftAssistant() {
  if (!window.matchMedia("(max-width: 767px)").matches) return;
  const fab = document.querySelector(".assistant-fab");
  if (!fab) return;
  fab.style.bottom = "calc(9.5rem + env(safe-area-inset-bottom))";
  window.addEventListener("hashchange", () => { fab.style.bottom = ""; }, { once: true });
}

const chevron = () => h("span", { class: "text-muted transition-transform group-open:rotate-90 shrink-0" }, icon("chevron-right", 20));
const chip = (ic, text) => h("span", { class: "inline-flex items-center gap-1.5 px-3 min-h-[32px] rounded-full bg-surface border border-line text-[13px] text-ink max-w-full" }, ic ? h("span", { class: "text-wine shrink-0" }, icon(ic, 15)) : null, h("span", { class: "truncate" }, text));
// Dokununca büyütme: tam ekran, yatay kaydırmalı fotoğraf görüntüleyici
function openLightbox(photos, start, title, onClose) {
  let cur = start;
  const close = () => {
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("hashchange", close);
    document.body.classList.remove("overflow-hidden");
    box.remove();
    onClose?.(cur);
  };
  const onKey = (e) => e.key === "Escape" && close();
  const count = h("span", { class: "text-white/90 text-sm font-semibold tabular-nums" }, `${cur + 1}/${photos.length}`);
  const rail = h("div", { class: "flex w-full flex-1 min-h-0 overflow-x-auto snap-x snap-mandatory no-scrollbar" },
    ...photos.map((u) => h("div", { class: "w-full h-full shrink-0 snap-center flex items-center justify-center p-2" }, h("img", { src: u, alt: title, class: "max-w-full max-h-full object-contain" }))));
  rail.addEventListener("scroll", () => { cur = Math.round(rail.scrollLeft / (rail.clientWidth || 1)); count.textContent = `${cur + 1}/${photos.length}`; }, { passive: true });
  const box = h("div", { class: "tw-scope fixed inset-0 z-[70] bg-black flex flex-col", role: "dialog", "aria-modal": "true", "aria-label": "Fotoğraf görüntüleyici" },
    h("div", { class: "flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2" }, count,
      h("button", { type: "button", class: "inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/15 text-white", "aria-label": "Kapat", onclick: close }, icon("x", 22))),
    rail);
  document.body.append(box);
  document.body.classList.add("overflow-hidden");
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", close);
  requestAnimationFrame(() => { rail.scrollLeft = start * rail.clientWidth; });
}

// Paylaş: telefonda paylaşım menüsü, olmazsa bağlantıyı panoya kopyalar
async function shareProduct(p) {
  const url = `${location.origin}${location.pathname}#/urun/${p.id}`;
  const data = { title: p.title, text: `${p.title} — ${formatPrice(p.price)} · Femoria`, url };
  try {
    if (navigator.share) { await navigator.share(data); track("product_shared", { how: "native" }); return; }
    await navigator.clipboard.writeText(url);
    toast("Bağlantı kopyalandı.");
    track("product_shared", { how: "copy" });
  } catch (e) { if (e?.name !== "AbortError") toast("Paylaşılamadı. Adres çubuğundaki bağlantıyı kopyalayabilirsiniz."); }
}

const OUTLINE = "inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full border text-sm font-semibold transition-colors";

async function writeSeller(p) {
  if (!requireAuth(`/urun/${p.id}`)) return;
  try {
    const convId = await startConversation(p.id);
    track("chat_started", { product_id: p.id });
    navigate(`/sohbet/${convId}`);
  } catch (e) {
    toast(e.message || "Mesaj şu an açılamadı. Birazdan yeniden deneyin.");
  }
}

// Sayfa içi eylemler: telefonda yalnız "Teklif ver" (sepet ve yazma alttaki çubukta), geniş ekranda hepsi
function buyerActions(p) {
  if (p.status !== "satista") return h("p", { class: "rounded-xl bg-surface border border-line px-4 py-3 text-sm text-muted flex items-center gap-2" }, icon("alert", 18), "Bu ürün satıldı. Satıcının diğer ürünlerine mağazasından bakabilirsiniz.");
  return h("div", { class: "space-y-3" },
    h("div", { class: "hidden md:block" }, cartButton(p)),
    h("div", { class: "grid grid-cols-1 md:grid-cols-2 gap-2.5" },
      h("button", { type: "button", class: `${OUTLINE} border-wine text-wine hover:bg-wine-soft`, "data-highlight": "teklif-ver", onclick: () => offerSheet(p) }, icon("tag", 16), "Teklif ver"),
      h("div", { class: "hidden md:block" }, h("button", { type: "button", class: `${OUTLINE} w-full border-line text-ink hover:bg-surface`, onclick: () => writeSeller(p) }, icon("message", 16), "Satıcıya yaz"))),
    h("p", { class: "text-[13px] leading-snug text-muted m-0" }, "Farklı renk ya da ölçü mü istiyorsunuz? ",
      h("button", { type: "button", class: "font-semibold text-wine underline underline-offset-2", onclick: () => writeSeller(p) }, "Özel sipariş için satıcıya yazın"), "; size özel teklif hazırlayabilir."));
}

// Ekranın altına yapışık satın alma çubuğu (yalnız telefon); alt gezinmenin hemen üstünde
const BAR = "tw-scope buybar md:hidden fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 bg-white border-t border-line shadow-[0_-4px_16px_rgba(35,25,29,0.08)] px-4 py-2.5 flex items-center gap-2.5";

function buyBar(p, sold) {
  const price = h("div", { class: "min-w-0 shrink-0" },
    h("div", { class: "text-base font-bold text-wine tabular-nums leading-tight" }, formatPrice(p.price)),
    h("div", { class: "text-[11px] text-muted leading-tight" }, DELIVERY_LABEL[p.delivery]));
  if (sold) return h("div", { class: BAR }, price, h("span", { class: "ml-auto text-sm font-semibold text-[#9A2E2E]" }, "Bu ürün satıldı"));
  const add = h("button", { type: "button", class: "flex-1 min-w-0 min-h-[48px] px-3 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.97]", "data-highlight": "sepete-ekle-bar" });
  const paint = () => {
    const it = inCart(p.id);
    add.replaceChildren(icon("cart", 18), h("span", { class: "truncate" }, it ? "Sepete git" : "Sepete ekle"));
    add.className = `flex-1 min-w-0 min-h-[48px] px-3 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${it ? "bg-white text-wine border border-wine" : "bg-wine text-white hover:bg-wine-hover"}`;
  };
  add.onclick = () => { if (inCart(p.id)) { location.hash = "#/sepet"; return; } if (addProductToCart(p)) paint(); };
  const onCart = () => add.isConnected ? paint() : window.removeEventListener("femoria:cart", onCart);
  window.addEventListener("femoria:cart", onCart);
  paint();
  const write = h("button", { type: "button", "aria-label": "Satıcıya yaz", class: "shrink-0 min-w-[48px] min-h-[48px] px-3 min-[400px]:px-4 rounded-full border border-wine text-wine text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-wine-soft transition-all active:scale-[0.97]", onclick: () => writeSeller(p) },
    icon("message", 18), h("span", { class: "hidden min-[400px]:inline" }, "Satıcıya yaz"));
  return h("div", { class: BAR }, price, h("div", { class: "flex flex-1 min-w-0 items-center gap-2" }, write, add));
}

function ownerBar(p) {
  return h("div", { class: BAR },
    h("div", { class: "min-w-0" },
      h("div", { class: "text-lg font-bold text-wine tabular-nums leading-tight" }, formatPrice(p.price)),
      h("div", { class: "text-[11px] text-muted leading-tight" }, "Sizin ilanınız")),
    h("a", { class: "ml-auto flex-1 max-w-[220px] min-h-[48px] rounded-full bg-wine text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-wine-hover", href: `#/sat?duzenle=${p.id}` }, icon("pencil", 16), "Düzenle"));
}

// Satıcı kartı: avatar, ad, şehir, kıdem, puan, tamamlanan sipariş, yanıt süresi, mesaj yaz, takip
function sellerCard(p, seller) {
  const verified = seller.email_verified || seller.phone_verified;
  const mine = state.user?.id === p.seller_id;
  const tenure = (() => {
    if (!seller.created_at) return "";
    const m = monthsSince(seller.created_at);
    if (m >= 12) return `${Math.floor(m / 12)} yıldır üretiyor`;
    return m >= 1 ? `${m} aydır Femoria'da` : "Femoria'ya yeni katıldı";
  })();
  const sub = [p.city, tenure].filter(Boolean).join(" · ");
  const stats = h("div", { class: "grid grid-cols-3 gap-px bg-line border border-line" },
    ...[0, 1, 2].map(() => h("div", { class: "skeleton min-h-[52px] rounded-none" })));
  let following = false, followers = 0, lastStats = null, respMin = null;
  const follow = h("button", { type: "button", class: "inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-full border border-wine text-sm font-semibold transition-colors", hidden: mine });
  const paintFollow = () => {
    follow.replaceChildren(icon(following ? "check" : "plus", 16), following ? "Takiptesin" : "Takip et");
    follow.className = `inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-full border border-wine text-sm font-semibold transition-colors ${following ? "bg-wine-soft text-wine" : "bg-wine text-white"}`;
    follow.setAttribute("aria-pressed", String(following));
  };
  paintFollow();
  follow.onclick = async () => {
    if (!requireAuth(`/urun/${p.id}`)) return;
    follow.disabled = true;
    try {
      await setFollow(p.seller_id, !following);
      following = !following; followers += following ? 1 : -1;
      toast(following ? "Takiptesiniz. Yeni ürünlerini ana sayfanızda ve bildirimlerinizde görürsünüz." : "Takipten çıktınız.");
      paintFollow(); drawStats();
    } catch (e) { toast(e.message || "Şu an yapılamadı. Birazdan yeniden deneyin."); }
    follow.disabled = false;
  };
  const cell = (value, label) => h("div", { class: "bg-white px-2 py-2.5 text-center min-w-0" },
    h("div", { class: "text-[15px] font-bold text-ink tabular-nums leading-tight truncate" }, value),
    h("div", { class: "text-[11px] text-muted leading-tight mt-0.5" }, label));
  const respText = (m) => m < 60 ? `~${Math.max(1, m)} dk` : m < 1440 ? `~${Math.round(m / 60)} saat` : `~${Math.round(m / 1440)} gün`;
  function drawStats() {
    const st = lastStats || {};
    const cells = [];
    if (followers > 0) cells.push(cell(String(followers), "takipçi"));
    if (st.rating && Number(st.review_count) > 0) cells.push(cell(`★ ${String(st.rating).replace(".", ",")}`, `${st.review_count} yorum`));
    if (Number(st.sold) > 0) cells.push(cell(String(st.sold), "tamamlanan sipariş"));
    if (respMin != null) cells.push(cell(respText(respMin), "yanıt süresi"));
    if (!cells.length) { stats.hidden = true; return; }
    stats.hidden = false;
    stats.className = `grid gap-px bg-line border border-line ${cells.length === 1 ? "grid-cols-1" : cells.length === 2 || cells.length === 4 ? "grid-cols-2" : "grid-cols-3"}`;
    stats.replaceChildren(...cells);
  }
  sellerStats(p.seller_id).then((s) => {
    lastStats = s && typeof s === "object" && !Array.isArray(s) ? s : {};
    following = !!lastStats.following; followers = Number(lastStats.followers) || 0; paintFollow(); drawStats();
  }).catch(() => { lastStats = {}; drawStats(); });
  sellerResponseMinutes(p.seller_id).then((m) => { respMin = m; if (lastStats) drawStats(); });

  return h("section", { class: "mx-4 md:mx-0 rounded-none border border-line bg-white p-4 space-y-3", "aria-label": "Satıcı" },
    h("div", { class: "text-xs font-semibold uppercase tracking-wide text-muted" }, "Satıcı"),
    h("a", { href: `#/magaza/${p.seller_id}`, class: "flex items-center gap-3 min-h-[56px]" },
      h("span", { class: "w-14 h-14 rounded-full bg-wine-soft border border-[#E2C2CD] text-wine text-lg font-bold flex items-center justify-center overflow-hidden shrink-0 [&_img]:w-full [&_img]:h-full [&_img]:object-cover" },
        safeImageUrl(seller.avatar_url) ? h("img", { src: safeImageUrl(seller.avatar_url), alt: "" }) : (seller.full_name || "?")[0].toLocaleUpperCase("tr-TR")),
      h("div", { class: "min-w-0 flex-1" },
        h("div", { class: "flex items-center gap-1.5" },
          h("span", { class: "text-base font-semibold text-ink truncate" }, seller.full_name || "Komşu"),
          verified ? h("span", { class: "text-[#275633] shrink-0", title: "Doğrulanmış satıcı" }, icon("shield-check", 16)) : null),
        sub ? h("div", { class: "text-xs text-muted truncate" }, sub) : null),
      h("span", { class: "text-muted shrink-0" }, icon("chevron-right", 20))),
    stats,
    badgeChips(p.sellerBadges),
    h("div", { class: "grid gap-2.5 grid-cols-1 min-[400px]:grid-cols-2" },
      mine ? null : h("button", { type: "button", class: "inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-full bg-wine text-white text-sm font-semibold hover:bg-wine-hover transition-colors min-[400px]:col-span-2", onclick: () => writeSeller(p) }, icon("message", 16), "Satıcıya mesaj yaz"),
      h("a", { class: "inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-full border border-line text-sm font-semibold text-ink hover:border-wine hover:text-wine transition-colors", href: `#/magaza/${p.seller_id}` }, icon("bag", 16), "Mağazaya git"),
      follow));
}

// Ürün yorumları: ortalama, yıldız dağılımı, liste
function reviewsSection(productId) {
  const sec = h("details", { class: SECTION, hidden: true });
  productReviews(productId).then((rows) => {
    if (!rows.length) return;
    const avg = rows.reduce((t, r) => t + r.rating, 0) / rows.length;
    const dist = h("div", { class: "flex-1 min-w-0 space-y-1" }, [5, 4, 3, 2, 1].map((n) => {
      const c = rows.filter((r) => r.rating === n).length;
      const bar = h("span", { class: "block h-full rounded-full bg-[#E2A100]" });
      bar.style.width = `${Math.round((c / rows.length) * 100)}%`;
      return h("div", { class: "flex items-center gap-2 text-xs text-muted" }, h("span", { class: "w-3 tabular-nums" }, n), h("span", { class: "flex-1 h-1.5 rounded-full bg-line overflow-hidden" }, bar), h("span", { class: "w-5 text-right tabular-nums" }, c));
    }));
    sec.hidden = false;
    sec.replaceChildren(
      h("summary", { class: SUMMARY }, h("span", { class: "flex items-center gap-2 min-w-0" }, `Ürün yorumları (${rows.length})`), chevron()),
      h("div", { class: "px-4 md:px-5 pb-4 space-y-4" },
        h("div", { class: "flex items-center gap-4" },
          h("div", { class: "text-center shrink-0" }, h("div", { class: "text-3xl font-bold text-ink tabular-nums leading-none" }, avg.toFixed(1).replace(".", ",")), h("div", { class: "mt-1" }, sellerStars(avg, rows.length))),
          dist),
        h("div", { class: "divide-y divide-line" }, rows.map((r) => h("article", { class: "py-3 first:pt-0 last:pb-0 space-y-1" },
          h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-0.5" },
            h("span", { class: "text-sm tracking-tight leading-none text-[#E2A100]", "aria-label": `${r.rating} yıldız` }, "★".repeat(r.rating), h("span", { class: "text-[#D9CDD2]" }, "★".repeat(5 - r.rating))),
            h("strong", { class: "text-sm text-ink" }, r.reviewer_name),
            h("span", { class: "text-xs text-muted" }, new Date(r.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }))),
          r.comment ? h("p", { class: "text-sm text-ink/90 leading-relaxed whitespace-pre-line break-words m-0" }, r.comment) : null)))));
    sec.className = `${SECTION} group`;
  }).catch(() => {});
  return sec;
}

// Başlığın altında küçük puan etiketi (yıldızlar yüklenince dolar)
function topRating(sellerId) {
  const el = h("span", { class: "inline-flex" });
  sellerStats(sellerId).then((s) => el.replaceChildren(sellerStars(s?.rating, s?.review_count))).catch(() => el.remove());
  return el;
}

// Satıcıya: ürün incelemede ya da reddedilmiş (yalnız kendisi görür; başkaları RLS ile erişemez)
function moderationBand(p) {
  const rejected = p.status === "reddedildi";
  const reason = h("p", { class: "m-0 text-sm leading-relaxed text-ink/90" }, rejected ? (p.moderation_reason || "Ürün, Femoria'nın el emeği ürün kurallarına uygun görünmüyor.") : "Her ürün vitrine çıkmadan önce kısa bir kontrolden geçer. Genelde birkaç dakika sürer; sonucu bildirimle haber veririz. Bu sırada ürün yalnız sizin tarafınızdan görünür.");
  const band = h("section", {
    class: `mx-4 md:mx-0 rounded-none border p-4 space-y-2 ${rejected ? "border-[#E9C3C3] bg-[#FDF0F0]" : "border-[#EBD3DB] bg-wine-soft"}`,
    role: "status", "data-moderation-band": rejected ? "reddedildi" : "incelemede",
  },
    h("div", { class: `flex items-center gap-2 text-[15px] font-bold ${rejected ? "text-[#9A2E2E]" : "text-wine"}` }, icon(rejected ? "alert" : "shield-check", 18), rejected ? "Ürününüz yayına alınamadı" : "Ürününüz incelemede"),
    reason,
    rejected ? h("p", { class: "m-0 text-sm text-muted" }, "Düzenleyip yeniden gönderebilirsiniz.") : null);
  if (rejected && !p.moderation_reason) moderationNotes([p.id]).then((n) => { if (n[p.id]?.moderation_reason) reason.textContent = n[p.id].moderation_reason; });
  return band;
}

function ownerActions(p) {
  const btn = "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full text-sm font-semibold transition-colors";
  return h("div", { class: "rounded-2xl bg-surface border border-line p-4 space-y-4" },
    h("div", { class: "space-y-1" },
      h("span", { class: "inline-flex items-center gap-1.5 text-sm font-semibold text-wine" }, icon("user", 16), "Bu sizin ilanınız"),
      h("div", { class: "text-sm font-semibold text-[#275633]" }, `Kartla satışta kazancınız ${formatPrice(Math.round(p.price * (1 - COMMISSION_RATE) * 100) / 100)} (%${Math.round(COMMISSION_RATE * 100)} komisyon düşülür)`)),
    h("div", { class: "flex flex-wrap gap-2.5" },
      h("a", { class: `${btn} bg-wine text-white hover:bg-wine-hover`, href: `#/sat?duzenle=${p.id}`, "data-highlight": "urunu-duzenle" }, icon("pencil", 16), "Ürünü düzenle"),
      p.status === "satista" ? h("button", { type: "button", class: `${btn} border border-wine bg-white text-wine hover:bg-wine-soft`, onclick: async () => {
        try { await setProductStatus(p.id, "satildi"); } catch (e) { toast(e.message || "Güncellenemedi. Yeniden deneyin."); return; }
        toast("Satıldı olarak işaretlendi. Hayırlı olsun."); navigate("/profil");
      } }, icon("check", 16), "Satıldı olarak işaretle") : null,
      p.status === "satildi" ? h("button", { type: "button", class: `${btn} border border-line bg-white text-ink hover:bg-surface`, onclick: async () => {
        try { await setProductStatus(p.id, "satista"); } catch (e) { toast(e.message || "Güncellenemedi. Yeniden deneyin."); return; }
        toast("Ürün yeniden satışta."); navigate(`/urun/${p.id}`, { replace: true });
      } }, "Yeniden satışa çıkar") : null,
      h("button", { type: "button", class: `${btn} border border-line bg-white text-[#9A2E2E] hover:bg-[#FDF0F0]`, onclick: async () => {
        if (!(await ask("Ürünü vitrinden kaldıralım mı?",
          "Ürün ve fotoğrafları hemen ve kalıcı olarak silinir; geri alınamaz. Bu ürünle ilgili sohbetleriniz silinmez, sohbette yalnızca ürünün adı ve fiyatı görünmeye devam eder.",
          "Evet, sil"))) return;
        try {
          await removeProduct(p.id);
          track("product_removed", { deleted: true });
          toast("Ürün ve fotoğrafları silindi.");
          navigate("/profil");
        } catch (e) { toast(e.message || "Kaldırılamadı, tekrar deneyin."); }
      } }, icon("trash", 16), "Vitrinden kaldır")));
}
