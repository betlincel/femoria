// Ürün sayfası — solda galeri, sağda fiyat ve "Satıcıya yaz" kutusu, altında satıcı ve güven bilgisi.
import { h, formatPrice, formatDistance, monthsSince, toast, loading, emptyState, ask, icon, withIcon, safeImageUrl } from "../ui.js";
import { categoryBadge } from "../category-art.js";
import { state } from "../store.js";
import { getProduct, similarProducts, photoUrl, categoryOf, categoryPath, startConversation, setProductStatus, removeProduct, track, DELIVERY_LABEL } from "../api.js";
import { reportLink } from "../report.js";
import { sellerStars, badgeChips, breadcrumb, favButton, cartButton, productRow } from "../components.js";
import { rememberProduct } from "../recent.js";
import { hasAiNote } from "../ai-images.js";
import { navigate, requireAuth } from "../router.js";
import { offerSheet } from "./siparislerim.js";
import { starsText } from "./magaza.js";
import { sellerStats, productReviews } from "../api.js";
import { COMMISSION_RATE } from "../config.js";

export default async function render(root, { params: [id] }) {
  root.append(loading());
  const p = await getProduct(id).catch(() => null);
  root.replaceChildren();
  if (!p) {
    root.append(h("div", { class: "tw-scope max-w-3xl mx-auto px-4 py-10" }, emptyState("bag", "Bu ürün bulunamadı", "Satılmış ya da kaldırılmış olabilir.", h("a", { class: "btn btn-primary", href: "#/urunler" }, "Ürünlere bak"))));
    return;
  }

  rememberProduct(p.id);
  document.title = `${p.title} — Femoria`;
  const mine = state.user?.id === p.seller_id;
  const cat = categoryOf(p.category);
  const photos = p.photos.map(photoUrl).filter(Boolean);
  const seller = p.seller || {};
  const months = seller.created_at ? monthsSince(seller.created_at) : 0;
  const verified = seller.email_verified || seller.phone_verified;

  const sold = p.status !== "satista" || (p.stock != null && Number(p.stock) <= 0);
  const aiNote = photos.length && hasAiNote(p.description);
  let cur = 0;
  const main = photos.length
    ? h("img", { class: `main-img w-full h-full object-contain ${sold ? "opacity-70" : ""}`, src: photos[0], alt: p.title })
    : h("div", { class: "w-full h-full flex items-center justify-center" }, categoryBadge(p.category, { size: 190 }));
  const thumbs = photos.length > 1 ? photos.map((u, i) => h("button", {
    type: "button", "aria-label": `Fotoğraf ${i + 1}`, onclick: () => { cur = i; main.src = u; paintThumbs(); },
    class: "w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 bg-surface transition-all shrink-0",
  }, h("img", { src: u, alt: "", class: "w-full h-full object-cover" }))) : [];
  const paintThumbs = () => thumbs.forEach((t, i) => { t.classList.toggle("border-wine", i === cur); t.classList.toggle("border-line", i !== cur); t.classList.toggle("opacity-75", i !== cur); });
  paintThumbs();
  const placeText = [p.neighborhood, p.district, p.city].filter(Boolean).join(", ");

  const sellerCard = h("section", { class: "rounded-2xl border border-line bg-white p-5 space-y-4" },
    h("h2", { class: "text-base font-semibold text-ink" }, "Satıcı"),
    h("div", { class: "flex items-center gap-3.5" },
      h("span", { class: "w-14 h-14 rounded-full bg-wine-soft border border-[#E2C2CD] text-wine text-lg font-bold flex items-center justify-center overflow-hidden shrink-0 [&_img]:w-full [&_img]:h-full [&_img]:object-cover" },
        safeImageUrl(seller.avatar_url) ? h("img", { src: safeImageUrl(seller.avatar_url), alt: "" }) : (seller.full_name || "?")[0].toLocaleUpperCase("tr-TR")),
      h("div", { class: "min-w-0" },
        h("a", { href: `#/magaza/${p.seller_id}`, class: "text-base font-semibold text-ink hover:text-wine truncate block" }, seller.full_name || "Komşu"),
        h("div", { class: "text-sm text-muted" }, months ? `Femoria'da ${months} aydır` : "Femoria'ya yeni katıldı"))),
    verified ? h("span", { class: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF5F0] text-[#275633] text-sm font-medium" }, icon("check", 14), "E-postası doğrulanmış") : null,
    badgeChips(p.sellerBadges),
    sellerRating(p.seller_id),
    h("a", { class: "inline-flex items-center justify-center gap-2 w-full min-h-[46px] rounded-full border border-line text-sm font-semibold text-ink hover:border-wine hover:text-wine transition-colors", href: `#/magaza/${p.seller_id}` }, icon("bag", 18), "Mağazayı gör"),
    reportLink({ reportedId: p.seller_id, productId: p.id, label: "Bu ilanı şikâyet et", next: `/urun/${p.id}` }));

  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full space-y-8" },
    h("div", {}, breadcrumb(["Ana sayfa", "#/"], ...categoryPath(p.category).map((c) => [c.name, `#/urunler?kategori=${c.slug}`]), [p.title])),
    h("div", { class: "grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start" },
      // ----- Galeri -----
      h("div", { class: "lg:col-span-6 space-y-4 min-w-0" },
        h("div", { class: "relative aspect-[4/5] sm:aspect-square lg:aspect-[4/5] max-h-[78vh] w-full rounded-2xl overflow-hidden bg-surface border border-line" }, main,
          sold ? h("span", { class: "absolute top-4 left-4 px-3.5 py-1.5 rounded-lg bg-ink/90 text-white text-sm font-semibold" }, "Satıldı") : null,
          aiNote ? h("span", { class: "absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/95 text-wine text-xs font-semibold shadow-sm" }, icon("sparkles", 14), "Görsel yapay zeka ile düzenlenmiştir") : null),
        thumbs.length ? h("div", { class: "flex items-center gap-3 overflow-x-auto no-scrollbar pb-1" }, ...thumbs) : null),

      // ----- Bilgi + satın alma -----
      h("div", { class: "lg:col-span-6 space-y-6 min-w-0" },
        h("div", {},
          h("div", { class: "flex flex-wrap items-center gap-2 text-sm text-muted" },
            h("span", {}, cat.name),
            placeText ? h("span", { "aria-hidden": "true" }, "·") : null,
            placeText ? h("span", { class: "inline-flex items-center gap-1" }, h("span", { class: "text-wine" }, icon("map-pin", 16)), placeText) : null),
          h("a", { href: `#/magaza/${p.seller_id}`, class: "mt-2 inline-flex items-center gap-2 text-sm text-muted hover:text-wine", "aria-label": "Satıcının puanı ve yorumları" },
            h("span", { class: "font-medium text-ink" }, seller.full_name || "Komşu"), topRating(p.seller_id)),
          h("h1", { class: "mt-2 font-display text-3xl sm:text-4xl font-semibold text-ink leading-tight break-words" }, p.title),
          h("div", { class: "mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1" },
            h("span", { class: "text-3xl sm:text-4xl font-bold text-wine tabular-nums" }, formatPrice(p.price)),
            p.status === "satista" && p.stock != null ? h("span", { class: `text-base font-semibold ${p.stock <= 3 ? "text-[#275633]" : "text-muted"}` },
              p.stock === 1 ? "Son 1 adet" : p.stock <= 3 ? `Son ${p.stock} adet` : `Stokta ${p.stock} adet`) : null,
            sold ? h("span", { class: "text-base font-semibold text-[#9A2E2E]" }, "Satıldı") : null),
          h("div", { class: "mt-4 flex flex-wrap gap-2" },
            h("span", { class: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-line text-sm text-ink" }, icon("truck", 16), DELIVERY_LABEL[p.delivery]))),
        mine ? ownerActions(p) : buyerActions(p),
        h("div", { class: "flex items-start gap-2 text-sm text-muted" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("shield-check", 18)),
          h("span", {}, "Ödemeyi teslimde yapın; ev adresi ve banka bilgisi paylaşmayın.")),
        p.description ? h("section", { class: "rounded-2xl border border-line bg-white p-5" },
          h("h2", { class: "text-base font-semibold text-ink mb-2" }, "Ürün açıklaması"),
          h("p", { class: "text-base text-ink/90 leading-relaxed whitespace-pre-line break-words m-0" }, p.description)) : null,
        reviewsSection(p.id),
        sellerCard)),
    h("div", { class: "similar" })));

  similarProducts(p).then((items) => {
    if (!items.length) return;
    const row = productRow(items, "Benzer ürünler");
    root.querySelector(".similar")?.append(h("section", {},
      h("div", { class: "flex items-end justify-between gap-4 mb-5" }, h("h2", { class: "font-display text-2xl sm:text-3xl font-semibold text-ink" }, "Benzer ürünler"), h("div", { class: "flex gap-2" }, row.arrows)), row.rail));
  }).catch(() => {});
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
  } catch (e) { if (e?.name !== "AbortError") toast("Paylaşılamadı; adres çubuğundaki bağlantıyı kopyalayabilirsiniz."); }
}

const OUTLINE = "inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-full border text-sm font-semibold transition-colors";

function buyerActions(p) {
  if (p.status !== "satista") return h("p", { class: "rounded-xl bg-surface border border-line px-4 py-3 text-sm text-muted flex items-center gap-2" }, icon("alert", 18), "Bu ürün satıldı.");
  const online = !!p.seller?.payout_ready;
  return h("div", { class: "space-y-3" },
    cartButton(p),
    online
      ? h("p", { class: "text-sm text-muted flex items-start gap-2" }, h("span", { class: "text-wine shrink-0 mt-0.5" }, icon("lock", 16)), "Kartla güvenli ödeme · para, ürünü teslim aldığınızı onaylayınca satıcıya geçer.")
      : h("p", { class: "text-sm text-muted" }, "Bu satıcı henüz online ödeme almıyor; sepetten sipariş kartı gönderip teslimde ödersiniz."),
    h("div", { class: "grid grid-cols-2 gap-2.5" },
      h("button", { type: "button", class: `${OUTLINE} border-wine text-wine hover:bg-wine-soft`, "data-highlight": "teklif-ver", onclick: () => offerSheet(p) }, icon("tag", 16), "Teklif ver"),
      h("button", { type: "button", class: `${OUTLINE} border-line text-ink hover:bg-surface`, onclick: async () => {
        if (!requireAuth(`/urun/${p.id}`)) return;
        try {
          const convId = await startConversation(p.id);
          track("chat_started", { product_id: p.id });
          navigate(`/sohbet/${convId}`);
        } catch (e) {
          toast(e.message || "Şu an mesaj gönderilemiyor.");
        }
      } }, icon("message", 16), "Satıcıya yaz"),
      favButton(p.id, { cls: `${OUTLINE} border-line text-ink hover:bg-surface hover:border-wine/40`, withText: true, bare: true }),
      h("button", { type: "button", class: `${OUTLINE} border-line text-ink hover:bg-surface`, onclick: () => shareProduct(p) }, icon("share", 16), "Paylaş")));
}

// Bu ürünü teslim alanların yorumları
function reviewsSection(productId) {
  const sec = h("section", { class: "rounded-2xl border border-line bg-white p-5 space-y-4", hidden: true });
  productReviews(productId).then((rows) => {
    if (!rows.length) return;
    const avg = rows.reduce((t, r) => t + r.rating, 0) / rows.length;
    sec.hidden = false;
    sec.replaceChildren(
      h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
        h("h2", { class: "text-base font-semibold text-ink" }, `Ürün yorumları (${rows.length})`),
        sellerStars(avg, rows.length)),
      h("div", { class: "divide-y divide-line" }, rows.map((r) => h("article", { class: "py-3 first:pt-0 last:pb-0 space-y-1" },
        h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-0.5" },
          h("span", { class: "text-sm tracking-tight leading-none text-[#E2A100]", "aria-label": `${r.rating} yıldız` }, "★".repeat(r.rating), h("span", { class: "text-[#D9CDD2]" }, "★".repeat(5 - r.rating))),
          h("strong", { class: "text-sm text-ink" }, r.reviewer_name),
          h("span", { class: "text-xs text-muted" }, new Date(r.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }))),
        r.comment ? h("p", { class: "text-sm text-ink/90 leading-relaxed whitespace-pre-line break-words m-0" }, r.comment) : null))));
  }).catch(() => {});
  return sec;
}

// Başlığın üstünde küçük puan etiketi (yıldızlar yüklenince dolar)
function topRating(sellerId) {
  const el = h("span", { class: "inline-flex" });
  sellerStats(sellerId).then((s) => el.replaceChildren(sellerStars(s?.rating, s?.review_count))).catch(() => el.remove());
  return el;
}

// Satıcının ortalama puanı (mağaza özetinden)
function sellerRating(sellerId) {
  const el = h("div", { class: "text-sm text-muted" });
  sellerStats(sellerId).then((st) => {
    const s = st || {};
    el.replaceChildren(...(s.rating
      ? [starsText(s.rating), ` ${String(s.rating).replace(".", ",")} · ${s.review_count} yorum · ${s.sold || 0} satış · ${s.followers || 0} takipçi`]
      : [`${s.sold || 0} satış · ${s.followers || 0} takipçi`]));
  }).catch(() => el.remove());
  return el;
}


function ownerActions(p) {
  const btn = "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full text-sm font-semibold transition-colors";
  return h("div", { class: "rounded-2xl bg-surface border border-line p-5 space-y-4" },
    h("div", { class: "flex flex-wrap items-center justify-between gap-2" },
      h("span", { class: "inline-flex items-center gap-1.5 text-sm font-semibold text-wine" }, icon("user", 16), "Bu sizin ilanınız"),
      h("span", { class: "text-sm font-semibold text-[#275633] tabular-nums" }, `Kartla satışta kazancınız ${formatPrice(Math.round(p.price * (1 - COMMISSION_RATE) * 100) / 100)} (%${Math.round(COMMISSION_RATE * 100)} komisyon düşülür)`)),
    h("div", { class: "flex flex-wrap gap-2.5" },
      h("a", { class: `${btn} bg-wine text-white hover:bg-wine-hover`, href: `#/sat?duzenle=${p.id}`, "data-highlight": "urunu-duzenle" }, icon("pencil", 16), "Ürünü düzenle"),
      p.status === "satista" ? h("button", { type: "button", class: `${btn} border border-wine bg-white text-wine hover:bg-wine-soft`, onclick: async () => {
        await setProductStatus(p.id, "satildi"); toast("Satıldı olarak işaretlendi. Hayırlı olsun!"); navigate("/profil");
      } }, icon("check", 16), "Satıldı olarak işaretle") : null,
      p.status === "satildi" ? h("button", { type: "button", class: `${btn} border border-line bg-white text-ink hover:bg-surface`, onclick: async () => {
        await setProductStatus(p.id, "satista"); toast("Yeniden satışta."); navigate(`/urun/${p.id}`, { replace: true });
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
