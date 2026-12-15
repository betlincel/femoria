// Değerlendirme ekranı (#/degerlendir/:siparisId): büyük yıldız seçici, isteğe bağlı yorum (500), en çok 3 fotoğraf, "Yayınla".
// Yalnız siparişin alıcısı ve yalnız teslim edilmiş sipariş (asıl denetim sunucuda: reviews_fill tetikleyicisi + RLS).
import { reportError } from "../errors.js";
import { h, loading, toast, icon, withIcon, imageFileProblem, recompressImage } from "../ui.js";
import { categoryIconName } from "../icons.js";
import { state } from "../store.js";
import { orderForTracking, photoUrl, uploadReviewPhotos, removeReviewPhotos, writeReviewV2, track } from "../api.js";
import { breadcrumb, emptyBlock, PILL_PRIMARY, PILL_SECONDARY, hideBarOnKeyboard } from "../components.js";
import { requireAuth, navigate } from "../router.js";
import { starPicker, starLine, maskContact, REVIEW_MAX, PHOTO_MAX, dateTr } from "../reviews.js";

export default async function render(root, { params: [id] }) {
  if (!requireAuth(`/degerlendir/${id}`)) return;
  root.append(loading());
  let o = null, failed = false;
  try { o = await orderForTracking(id); } catch (e) { failed = true; console.error("[Değerlendir]", e); reportError(e, { ctx: "degerlendir" }); }
  root.replaceChildren();
  const wrap = (...c) => h("div", { class: "tw-scope max-w-xl mx-auto px-4 sm:px-6 py-4 sm:py-8 pb-40 md:pb-8 w-full space-y-4" },
    h("div", { class: "hidden sm:block" }, breadcrumb(["Ana sayfa", "#/"], ["Siparişlerim", "#/siparislerim"], ["Değerlendir"])), ...c);
  const info = (ic, title, text, action) => root.append(wrap(h("div", { class: "border border-line bg-surface p-6" }, emptyBlock(ic, title, text, action))));

  if (failed) return info("alert", "Sipariş açılamadı", "Bağlantınızı kontrol edip yeniden deneyin.", h("button", { type: "button", class: PILL_PRIMARY, onclick: () => { root.replaceChildren(); render(root, { params: [id] }); } }, "Yeniden dene"));
  if (!o || o.buyer_id !== state.user?.id) return info("bag", "Bu siparişi bulamadık", "Yalnızca kendi siparişinizi değerlendirebilirsiniz.", h("a", { class: PILL_PRIMARY, href: "#/siparislerim" }, "Siparişlerim"));
  const title = o.item_title || o.products?.title || o.conversations?.product_title || "Ürün";
  if (o.review) {
    return root.append(wrap(h("div", { class: "border border-line bg-white p-5 space-y-2" },
      h("h1", { class: "font-display text-xl font-semibold text-ink" }, "Bu siparişi değerlendirdiniz"),
      starLine(o.review.rating, { size: "text-lg" }), o.review.comment ? h("p", { class: "m-0 text-sm text-ink/90 break-words" }, o.review.comment) : null,
      h("p", { class: "m-0 text-xs text-muted" }, dateTr(o.review.created_at)),
      h("a", { class: `${PILL_SECONDARY} w-full`, href: o.product_id ? `#/urun/${o.product_id}` : "#/siparislerim" }, "Yorumu ürün sayfasında gör"))));
  }
  if (o.status !== "teslim_edildi") return info("package", "Henüz değerlendirilemez", "Siparişi teslim aldığınızı onayladıktan sonra puan verebilirsiniz.", h("a", { class: PILL_PRIMARY, href: `#/siparis/${o.id}` }, "Sipariş takibi"));

  // ---------- Form ----------
  let sending = false;
  const photos = []; // { url: önizleme (data URL) }
  const picker = starPicker({});
  const count = h("span", { class: "text-xs tabular-nums text-muted", id: "rv-count" }, `0/${REVIEW_MAX}`);
  const ta = h("textarea", { class: "input", rows: 4, maxlength: REVIEW_MAX, id: "rv-text", "aria-describedby": "rv-count rv-note",
    placeholder: "Ürün nasıldı? Paketleme, lezzet, işçilik… (isteğe bağlı)", oninput: () => { count.textContent = `${ta.value.length}/${REVIEW_MAX}`; } });
  const thumbs = h("div", { class: "flex flex-wrap gap-2" });
  const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, class: "sr-only", tabindex: "-1", "aria-hidden": "true" });
  const addBtn = h("button", { type: "button", class: "inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-wine hover:text-wine disabled:opacity-60", onclick: () => file.click() });
  function paintPhotos() {
    thumbs.replaceChildren(...photos.map((p, i) => h("div", { class: "relative h-20 w-20 border border-line bg-surface" },
      h("img", { src: p.url, alt: `Eklenen fotoğraf ${i + 1}`, class: "h-full w-full object-cover" }),
      h("button", { type: "button", class: "absolute -right-2 -top-2 inline-flex h-11 w-11 items-center justify-center rounded-full", "aria-label": `Fotoğraf ${i + 1} kaldır`, onclick: () => { photos.splice(i, 1); paintPhotos(); } },
        h("span", { class: "inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink text-white" }, icon("x", 14))))));
    addBtn.replaceChildren(...withIcon("camera", `Fotoğraf ekle (${photos.length}/${PHOTO_MAX})`));
    addBtn.disabled = photos.length >= PHOTO_MAX;
  }
  paintPhotos();
  file.onchange = async () => {
    const files = [...file.files].slice(0, PHOTO_MAX - photos.length);
    file.value = "";
    addBtn.disabled = true;
    for (const f of files) {
      const problem = imageFileProblem(f);
      if (problem) { toast(problem); continue; }
      try { photos.push({ url: await recompressImage(f, 1600, 0.82) }); } // ~1600px JPEG
      catch { toast("Bu fotoğraf okunamadı. Başka bir fotoğraf deneyin."); }
    }
    paintPhotos();
  };

  const send = h("button", { type: "button", class: `${PILL_PRIMARY} w-full disabled:opacity-60` }, "Yayınla");
  send.onclick = async () => {
    if (sending) return;
    const rating = picker.get();
    if (!rating) { toast("Lütfen yıldızlara dokunarak puan verin."); return; }
    sending = true; send.disabled = true; send.textContent = "Yayınlanıyor…";
    const raw = ta.value.trim();
    const comment = maskContact(raw);
    let paths = [];
    try {
      if (photos.length) paths = await uploadReviewPhotos(o.id, photos.map((p) => p.url));
      await writeReviewV2(o.id, rating, comment, paths);
      track("review_written", { photos: paths.length });
      toast(comment !== raw ? "Teşekkürler! Telefon, bağlantı ya da uygunsuz sözcükler gizlenerek yayınlandı." : "Teşekkürler, yorumunuz yayınlandı.", comment !== raw ? 6000 : undefined);
      navigate(o.product_id ? `/urun/${o.product_id}` : "/siparislerim", { replace: true });
    } catch (e) {
      if (paths.length) await removeReviewPhotos(paths);
      toast(e.message || "Yorum yayınlanamadı. Birazdan yeniden deneyin.", 6000);
      sending = false; send.disabled = false; send.textContent = "Yayınla";
    }
  };

  const photo = o.products?.photos?.[0];
  const bar = h("div", { class: "fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-white px-4 py-2.5 md:static md:z-auto md:border-0 md:bg-transparent md:p-0" }, send);
  const form = h("div", { class: "space-y-5" },
    h("section", { class: "border border-line bg-white p-4 space-y-3" },
      h("h2", { class: "text-base font-semibold text-ink" }, "Puanınız"), picker.el),
    h("section", { class: "border border-line bg-white p-4 space-y-2" },
      h("label", { for: "rv-text", class: "text-base font-semibold text-ink" }, "Yorumunuz"), ta,
      h("div", { class: "flex items-start justify-between gap-3" },
        h("p", { class: "m-0 text-xs text-muted", id: "rv-note" }, "Telefon, bağlantı ve küfür otomatik gizlenir."), count)),
    h("section", { class: "border border-line bg-white p-4 space-y-3" },
      h("h2", { class: "text-base font-semibold text-ink" }, "Fotoğraf"),
      h("p", { class: "m-0 text-xs text-muted" }, `En çok ${PHOTO_MAX} fotoğraf; otomatik küçültülür. Yalnızca ürünü gösteren fotoğrafları ekleyin.`),
      thumbs, addBtn, file));
  root.append(wrap(
    h("h1", { class: "font-display text-2xl font-semibold text-ink" }, "Siparişinizi değerlendirin"),
    h("div", { class: "flex gap-3 border border-line bg-white p-3" },
      h("span", { class: "flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-line bg-surface text-muted" },
        photo ? h("img", { src: photoUrl(photo), alt: "", class: "h-full w-full object-cover" }) : icon(categoryIconName(o.products?.category || o.conversations?.product_category), 24)),
      h("div", { class: "min-w-0" }, h("div", { class: "line-clamp-2 break-words text-[15px] font-semibold leading-snug text-ink" }, title),
        h("div", { class: "text-sm text-muted" }, `Satıcı: ${o.other_name}`))),
    form, bar));
  hideBarOnKeyboard(bar, root);
}
