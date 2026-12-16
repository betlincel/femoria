// Sat — tam ekran adımlar: 1 Fotoğraf → 2 Ürün bilgisi → 3 Fiyat ve stok → 4 Teslimat ve konum → 5 Özet.
// Üstte geri oku ve ilerleme çubuğu, altta yapışık "Devam" düğmesi; her adım kendi alanlarını denetler.
// Ayşe Abla'ya sesle anlatılırsa ad / açıklama / tür kendiliğinden dolar.
// Üyelik ürün yüklemenin önüne konmaz: giriş/üyelik yalnızca "Satışa çıkar" anında istenir.
// Yarım iş her değişiklikte otomatik saklanır (localStorage).
// Düzenleme: #/sat?duzenle=<ürün kimliği> aynı formu ürünün bilgileriyle açar ("Değişiklikleri kaydet").
import { h, toast, micButton, prepareImage, formatPrice, canListen, ask, sheet, icon, speak, tidyTitle, tidyText, recompressImage, urlToDataUrl, imageFileProblem } from "../ui.js";
import { state, LS } from "../store.js";
import { payoutCard } from "../payout-nudge.js";
import { COMMISSION_RATE, paymentsEnabled } from "../config.js";
import { matchCategory, groupSlugOf } from "../categories-data.js";
import { getCategories, categoryTree, priceSuggestion, publishProduct, updateProduct, getProduct, hasStock, photoUrl, askAssistant, track, editPhotoWithAI, requestProductReview } from "../api.js";
import { AI_NOTE, BG_STYLES, hasAiNote, stripAiNote, withAiNote } from "../ai-images.js";
import { askLocation, pickLocation } from "../components.js";
import { categoryIconName } from "../icons.js";
import { navigate, requireAuth } from "../router.js";
import { assistantEvent } from "../assistant.js";

const MAX_PHOTOS = 4;
const TITLE_MAX = 120;
const DESC_MAX = 2000;

const newDraft = () => ({
  photos: [], ai: [], transcript: "", title: "", description: "", category: null,
  price: null, stock: 1, delivery: null, suggestion: null, location: null, startedAt: Date.now(), updatedAt: Date.now(),
});
const MAX_STOCK = 999;
const DRAFT_TTL = 14 * 864e5; // taslak (fotoğraf, konum, metin) cihazda en çok 14 gün saklanır

/** Cihazdaki taslağı okur; süresi dolmuşsa siler. */
function loadDraft() {
  const d = LS.get("draft");
  if (!d || typeof d !== "object") return null;
  if (Date.now() - (Number(d.updatedAt) || 0) > DRAFT_TTL) { LS.set("draft", null); return null; }
  return d;
}

const DELIVERY = [
  ["elden", "users", "Elden teslim", "Alıcıyla buluşup teslim edersiniz."],
  ["kargo", "package", "Kargo", "Siz kargoya verirsiniz, ödeme güvenle size aktarılır."],
  ["ikisi", "repeat", "İkisi de", "Alıcı hangisini isterse onu yaparsınız."],
];

// Ortak Tailwind sınıfları
const INPUT = "w-full min-h-[52px] rounded-xl border border-line bg-white px-4 text-base text-ink outline-none focus:border-wine focus:ring-2 focus:ring-wine/20 group-[.has-error]:border-red-600";
const CARD = "rounded-2xl border border-line bg-white";
const PILL = "inline-flex items-center justify-center gap-1.5 rounded-full font-bold";
const HEAD = "font-display text-[26px] leading-tight text-wine";

export default async function render(root, { query = {} } = {}) {
  // #app'in açılış animasyonu (opacity, fill both) kalıcı bir yığın bağlamı açar: tam ekran form üst çubuk ve alt menünün ALTINDA kalırdı.
  root.style.animation = "none";
  // ---------- Düzenleme modu ----------
  const editId = query.duzenle || null;
  let original = null;
  if (editId) {
    if (!requireAuth(`/sat?duzenle=${editId}`)) return;
    original = await getProduct(editId).catch(() => null);
    if (!original || original.seller_id !== state.user.id) {
      root.append(h("div", { class: "tw-scope py-10 text-center" },
        h("p", { class: "mb-4 text-ink" }, "Bu ürünü düzenleyemezsiniz."),
        h("a", { class: `${PILL} min-h-12 bg-wine px-6 text-white`, href: "#/profil" }, "Ürünlerime dön")));
      return;
    }
  }
  const stockOn = await hasStock();
  let draft = editId ? {
    ...newDraft(), title: original.title, description: stripAiNote(original.description), category: original.category,
    ai: (original.photos || []).map(() => hasAiNote(original.description)),
    price: Number(original.price), stock: original.stock ?? 1, delivery: original.delivery, photos: [...(original.photos || [])],
    location: { lat: original.approx_lat, lng: original.approx_lng, city: original.city, district: original.district, neighborhood: original.neighborhood },
  } : { ...newDraft(), ...(loadDraft() || {}) };
  delete draft.step; // eski taslaklardan kalan alan
  const syncAi = () => { draft.ai = draft.photos.map((_, i) => !!draft.ai?.[i]); };
  syncAi();
  const originals = new Map(); // düzenlenmiş fotoğraf → { src, ai }: düzenlemeden önceki hâli (yalnız bu sayfa açıkken, hafızada)
  const aiUsed = () => draft.ai.some(Boolean);
  // 0 Fotoğraf · 1 Ürün bilgisi · 2 Fiyat ve stok · 3 Teslimat ve konum · 4 Özet
  const STEPS = [["Fotoğraf", ["photos"]], ["Ürün bilgisi", ["f-title", "category"]], ["Fiyat ve stok", ["f-price"]], ["Teslimat ve konum", ["delivery", "location"]], ["Özet", []]];
  const LAST = STEPS.length - 1;
  let step = editId ? 0 : Math.min(LAST, Math.max(0, Number(draft.wizStep) || 0));
  const categories = await getCategories();
  // Tam ekran: üst çubuk + ilerleme + kaydırılan içerik + yapışık alt çubuk (üstteki başlık ve alt menünün üstünü kaplar)
  const form = h("form", { class: "tw-scope fixed inset-x-0 top-0 z-[45] flex h-dvh flex-col bg-surface text-ink", novalidate: true, onsubmit: (e) => { e.preventDefault(); step < LAST ? next() : publish(); } });
  const refs = {};

  if (!editId && !loadDraft()) track("listing_started");

  const save = () => {
    if (editId) return; // düzenleme taslağı saklanmaz
    draft.updatedAt = Date.now();
    try { LS.set("draft", draft); } catch { toast("Telefonun hafızası doldu; taslak saklanamadı."); }
  };

  root.append(form);

  const leave = () => {
    if (editId) return navigate(`/urun/${editId}`);
    save(); toast("Sakladım. Kaldığınız yerden devam edersiniz."); navigate("/");
  };
  const goBack = () => (step > 0 ? show(step - 1) : leave());

  // ---------- Yardımcılar ----------
  const errBox = () => h("p", { class: "field-error mt-1.5 flex items-start gap-1.5 text-sm font-semibold text-red-700", hidden: true, role: "alert" });
  // Etiketli alan: etiket üstte, yardım metni altta, hata en altta
  function field({ id, label, required, control, help, counter, optional }) {
    return h("div", { class: "group", "data-field": id },
      h("label", { for: id, class: "mb-1.5 flex items-baseline justify-between gap-3 text-[15px] font-semibold text-ink" },
        h("span", {}, label, required ? h("span", { class: "text-wine" }, " *") : null),
        optional ? h("span", { class: "text-xs font-medium text-muted" }, "isteğe bağlı") : null),
      control,
      help || counter ? h("div", { class: "mt-1.5 flex justify-between gap-3 text-[13px] leading-snug text-muted" }, h("span", {}, help || ""), counter || null) : null,
      errBox());
  }
  // Etiketi olmayan grup (fotoğraf, tür, teslimat, konum)
  const group = (id, title, ...kids) => h("div", { class: "group", "data-field": id },
    title ? h("div", { class: "mb-2 text-[15px] font-semibold text-ink" }, title, h("span", { class: "text-wine" }, " *")) : null, ...kids, errBox());
  const counterFor = (el, max) => {
    const c = h("span", { class: "shrink-0 tabular-nums" }, `${el.value.length}/${max}`);
    el.addEventListener("input", () => (c.textContent = `${el.value.length}/${max}`));
    return c;
  };
  function setError(id, msg) {
    const box = form.querySelector(`[data-field="${id}"]`);
    if (!box) return;
    box.classList.toggle("has-error", !!msg);
    const err = box.querySelector(".field-error");
    err.hidden = !msg;
    err.replaceChildren(...(msg ? [icon("alert", 16), h("span", {}, msg)] : []));
  }

  // ---------- Fotoğraflar ----------
  const photoGrid = h("div", { class: "grid grid-cols-2 gap-3" });
  const aiNote = h("p", { class: "mt-3 flex items-start gap-2 rounded-xl bg-wine-soft p-3 text-sm text-ink", hidden: true });
  const photoCount = h("span", { class: "ml-1 text-sm font-medium text-muted" });
  const fileInput = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    const room = MAX_PHOTOS - draft.photos.length;
    if (files.length > room) toast(`En çok ${MAX_PHOTOS} fotoğraf ekleyebilirsiniz.`);
    for (const f of files.slice(0, room)) {
      const bad = imageFileProblem(f);
      if (bad) { toast(bad); continue; }
      try { draft.photos = [...draft.photos, await prepareImage(f)]; } catch { toast("Bu fotoğraf açılamadı."); }
    }
    syncAi();
    save();
    setError("photos", null);
    drawPhotos();
  } });

  const movePhoto = (from, to) => {
    if (from === to || from < 0 || to < 0 || from >= draft.photos.length || to >= draft.photos.length) return;
    for (const key of ["photos", "ai"]) { const a = [...draft[key]]; const [x] = a.splice(from, 1); a.splice(to, 0, x); draft[key] = a; }
    save(); drawPhotos();
  };
  let dragFrom = -1;
  const tilePill = "absolute inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-bold shadow";

  function drawPhotos() {
    photoCount.textContent = `${draft.photos.length}/${MAX_PHOTOS}`;
    const full = draft.photos.length >= MAX_PHOTOS;
    const tiles = draft.photos.map((src, i) => h("div", {
      class: "relative aspect-square overflow-hidden rounded-2xl border border-line bg-wine-soft", draggable: true,
      ondragstart: () => { dragFrom = i; }, ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); movePhoto(dragFrom, i); dragFrom = -1; } },
      h("img", { src: String(src).startsWith("data:") ? src : photoUrl(src), alt: `Fotoğraf ${i + 1}`, class: "h-full w-full object-cover" }),
      i === 0
        ? h("span", { class: `${tilePill} left-1.5 top-1.5 bg-wine text-white` }, icon("star", 13), "Kapak")
        : h("button", { type: "button", class: `${tilePill} left-1.5 top-1.5 bg-white/95 !px-2.5 text-wine`, "aria-label": `${i + 1}. fotoğrafı kapak yap`, onclick: () => movePhoto(i, 0) }, "Kapak yap"), // dar ekranda (360) kaldır düğmesiyle çakışmasın diye yıldızsız
      h("button", { type: "button", class: "absolute right-0.5 top-0.5 grid h-11 w-11 place-items-center", "aria-label": `${i + 1}. fotoğrafı kaldır`, onclick: () => {
        draft.photos = draft.photos.filter((_, j) => j !== i); draft.ai = draft.ai.filter((_, j) => j !== i); save(); drawPhotos();
      } }, h("span", { class: "grid h-8 w-8 place-items-center rounded-full bg-white/95 text-ink shadow" }, icon("x", 16))),
      h("button", { type: "button", class: `${tilePill} bottom-1.5 left-1.5 bg-wine text-white`, "aria-label": `${i + 1}. fotoğrafı yapay zeka ile düzenle`, onclick: () => aiSheet(i) },
        icon("sparkles", 13), draft.ai[i] ? "Tekrar düzenle" : "Arka plan"),
    ));
    const add = !draft.photos.length
      ? h("button", { type: "button", "data-highlight": "fotograf-yukle", class: "col-span-2 flex aspect-[4/3] sm:aspect-[2/1] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-wine/40 bg-wine-soft px-6 text-center text-wine active:bg-wine-soft/60 group-[.has-error]:border-red-600", onclick: () => fileInput.click() },
          h("span", { class: "grid h-16 w-16 place-items-center rounded-full bg-white shadow-sm" }, icon("camera", 30)),
          h("span", { class: "text-lg font-bold" }, "Fotoğraf ekle"),
          h("span", { class: "text-sm text-muted" }, "Galeriden seçin ya da şimdi çekin"))
      : full ? null
      : h("button", { type: "button", "data-highlight": "fotograf-yukle", class: "flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-wine/40 bg-wine-soft text-wine active:bg-wine-soft/60", onclick: () => fileInput.click() },
          icon("plus", 28), h("span", { class: "text-sm font-bold" }, "Bir tane daha"));
    photoGrid.replaceChildren(...tiles, add);
    aiNote.replaceChildren(...(aiUsed() ? [h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("sparkles", 18)), h("span", {}, `Yapay zeka ile düzenlediğiniz görseller için ilan açıklamasının sonuna otomatik olarak “${AI_NOTE}” notu eklenecek.`)] : []));
    aiNote.hidden = !aiUsed();
  }

  // ---------- Yapay zeka ile arka plan (alt sayfa, eski biçim korunur) ----------
  async function aiSheet(index) {
    let src = draft.photos[index];
    if (!src) return;
    let mode = "remove_bg", style = "beyaz", busy = false, result = null;
    const custom = h("input", { class: "input", maxlength: 80, placeholder: "İsterseniz kısaca yazın: ör. bahçede ahşap bir masa", "aria-label": "Arka planı kendiniz tarif edin" });
    const preview = h("div", { class: "ai-compare" });
    const msg = h("p", { class: "field-error", hidden: true, role: "alert" });
    const modeBox = h("div", { class: "seg", role: "radiogroup", "aria-label": "Ne yapılsın?" });
    const styleBox = h("div", { class: "chips-row", role: "radiogroup", "aria-label": "Yeni arka plan" });
    const actions = h("div", { class: "stack" });
    const imgOf = (s) => (String(s).startsWith("data:") ? s : photoUrl(s));
    let close = () => {};
    const withIcon = (name, label) => [icon(name), label];

    const draw = () => {
      modeBox.replaceChildren(...[["remove_bg", "Arka planı kaldır", "Beyaz zemin"], ["replace_bg", "Arka planı değiştir", "Hazır ya da kendi tarifiniz"]].map(([v, t, d]) =>
        h("button", { type: "button", role: "radio", "aria-checked": String(mode === v), disabled: busy, onclick: () => { mode = v; result = null; draw(); } }, h("strong", {}, t), h("small", {}, d))));
      styleBox.hidden = custom.hidden = mode !== "replace_bg";
      styleBox.replaceChildren(...BG_STYLES.map(([k, label]) => h("button", { type: "button", class: "chip", role: "radio", "aria-checked": String(style === k && !custom.value.trim()), disabled: busy, onclick: () => { style = k; custom.value = ""; result = null; draw(); } }, label)));
      preview.replaceChildren(
        h("figure", {}, h("img", { src: imgOf(src), alt: "Şimdiki fotoğraf" }), h("figcaption", {}, "Şimdiki")),
        result ? h("figure", {}, h("img", { src: result, alt: "Yapay zeka sonucu" }), h("figcaption", {}, "Yapay zeka sonucu")) : null,
      );
      const hasOriginal = originals.has(src);
      actions.replaceChildren(
        busy ? h("p", { class: "ai-busy" }, h("span", { class: "spinner", "aria-hidden": "true" }), " Ayşe Abla fotoğrafınızı hazırlıyor… 10-20 saniye sürebilir.")
          : result ? h("div", { class: "stack" },
              h("button", { type: "button", class: "btn btn-primary", onclick: use }, ...withIcon("check", "Bunu kullan")),
              h("button", { type: "button", class: "btn btn-secondary", onclick: run }, "Tekrar dene"))
          : h("button", { type: "button", class: "btn btn-primary", onclick: run }, ...withIcon("sparkles", "Yapay zeka ile düzenle")),
        hasOriginal && !busy ? h("button", { type: "button", class: "btn btn-ghost", onclick: revert }, "Orijinal fotoğrafa dön") : null,
        h("button", { type: "button", class: "btn btn-ghost", disabled: busy, onclick: () => close() }, "Vazgeç"),
      );
    };
    custom.addEventListener("input", () => { result = null; if (custom.value.trim()) { mode = "replace_bg"; } draw(); });

    async function run() {
      msg.hidden = true; busy = true; draw();
      try {
        const data = String(src).startsWith("data:") ? src : await urlToDataUrl(photoUrl(src));
        const out = await editPhotoWithAI({ image: data, action: mode, style: mode === "replace_bg" ? style : null, custom: mode === "replace_bg" ? custom.value.trim() : "" });
        result = await recompressImage(out);
        track("ai_photo_edit", { action: mode, style: custom.value.trim() ? "custom" : style });
      } catch (e) { msg.textContent = e.message || "Düzenlenemedi."; msg.hidden = false; }
      busy = false; draw();
    }
    function use() {
      originals.set(result, originals.get(src) || { src, ai: !!draft.ai[index] }); // zincirde en baştaki hâl saklanır
      draft.photos = draft.photos.map((p, j) => (j === index ? result : p));
      draft.ai = draft.ai.map((v, j) => (j === index ? true : v));
      save(); drawPhotos(); close();
      toast("Fotoğraf güncellendi. İlan açıklamasına yapay zeka notu eklenecek.", 5000);
    }
    function revert() {
      const orig = originals.get(src);
      draft.photos = draft.photos.map((p, j) => (j === index ? orig.src : p));
      draft.ai = draft.ai.map((v, j) => (j === index ? orig.ai : v));
      save(); drawPhotos(); close();
      toast("Orijinal fotoğrafa dönüldü.");
    }

    draw();
    close = sheet("Yapay zeka ile arka plan", h("div", { class: "stack ai-sheet" },
      h("p", { class: "muted", style: { margin: 0 } }, "Çanta, kavanoz, takı gibi ürünlerin arka planını kaldırın ya da değiştirin. Ürünün kendisi değişmemelidir."),
      preview, modeBox, styleBox, custom, msg,
      h("div", { class: "notice" }, icon("alert", 20), h("span", {}, "Yapay zeka ürününüzün rengini ya da şeklini değiştirirse sonucu kullanmayın; alıcıya ürünün gerçek hâlini göstermelisiniz. Düzenlenen görseller için ilan açıklamasına “yapay zeka ile düzenlenmiştir” notu otomatik eklenir.")),
      actions,
    ));
  }

  function photoTips() {
    sheet("Güzel fotoğraf için", h("div", { class: "stack" },
      h("ul", { class: "tips-list" },
        h("li", {}, "Pencere kenarında, gün ışığında çekin; flaş kullanmayın."),
        h("li", {}, "Ürünü sade bir zemine (beyaz örtü, tahta masa) koyun."),
        h("li", {}, "Ürün kareyi doldursun; bir de yakından çekin."),
        h("li", {}, "İlk fotoğraf vitrinde görünür; en güzelini ilk ekleyin."),
      ),
      h("p", { class: "small muted" }, "Işığı ve rengi biz biraz düzeltiyoruz."),
    ));
  }

  // ---------- Form ----------
  function draw() {
    const title = h("input", { class: INPUT, id: "f-title", maxlength: TITLE_MAX, value: draft.title, placeholder: "Ör. Ev yapımı vişne reçeli – 400 g",
      autocapitalize: "words", spellcheck: "true", lang: "tr", autocorrect: "on", enterkeyhint: "next",
      oninput: (e) => { draft.title = e.target.value; save(); setError("f-title", null); },
      // Alandan çıkınca otomatik düzelt: "doğal taş kolye" → "Doğal Taş Kolye"
      onblur: (e) => { const t = tidyTitle(e.target.value); if (t !== e.target.value) { e.target.value = t; draft.title = t; save(); } },
      onchange: () => refreshSuggestion() });
    const desc = h("textarea", { class: `${INPUT} py-3 leading-relaxed`, id: "f-desc", maxlength: DESC_MAX, rows: 5, placeholder: "Neyden, nasıl yapıldığını anlatın…",
      autocapitalize: "sentences", spellcheck: "true", lang: "tr", autocorrect: "on",
      oninput: (e) => { draft.description = e.target.value; save(); },
      onblur: (e) => { const t = tidyText(e.target.value); if (t !== e.target.value) { e.target.value = t; draft.description = t; save(); } } }, draft.description || "");
    const price = h("input", { class: `${INPUT} pr-14 text-xl font-bold`, id: "f-price", placeholder: "0", inputmode: "decimal", autocomplete: "off", enterkeyhint: "done",
      value: draft.price ?? "",
      oninput: (e) => {
        const v = e.target.value.replace(/[^\d,.]/g, "");
        if (v !== e.target.value) e.target.value = v;
        const n = Number(v.replace(",", "."));
        draft.price = v === "" || Number.isNaN(n) ? null : Math.min(9999999, Math.round(n * 100) / 100); // "1.2.3" gibi geçersiz yazı ücretsiz sayılmaz; kuruş korunur
        save(); setError("f-price", null); paintEarn(); paintDropTip();
      } });

    // Satıcının eline geçecek tutar: online (kartla) satışta komisyon düşer, elden teslimde düşmez
    const earn = h("div", { class: "space-y-1.5 rounded-2xl bg-wine-soft p-4 text-sm", "aria-live": "polite" });
    const paintEarn = () => {
      const p = Number(draft.price) || 0;
      if (p <= 0) { earn.hidden = true; return; }
      const fee = Math.round(p * COMMISSION_RATE * 100) / 100, net = Math.round((p - fee) * 100) / 100;
      const row = (a, b, cls = "") => h("div", { class: `flex items-baseline justify-between gap-3 ${cls}` }, h("span", {}, a), h("span", { class: "tabular-nums" }, b));
      earn.hidden = false;
      earn.replaceChildren(
        row("Satış fiyatı", formatPrice(p), "font-semibold"),
        row(`Femoria komisyonu (%${Math.round(COMMISSION_RATE * 100)})`, `− ${formatPrice(fee)}`, "text-muted"),
        h("div", { class: "flex items-baseline justify-between gap-3 border-t border-wine/15 pt-2 text-base font-bold text-wine" }, h("span", {}, "Kazancınız"), h("span", { class: "tabular-nums" }, formatPrice(net))),
        h("p", { class: "pt-1 text-[13px] leading-snug text-muted" }, "Kartla (online) satışta komisyon kesilir. Elden teslim edip parayı elden alırsanız komisyon yoktur."),
      );
    };

    // Düzenleme: fiyat düşürülürse ürün "Fiyatı düşenler" bandında görünür
    const dropTip = h("div", { class: "mt-1.5 text-[13px] leading-snug font-semibold text-[#9A2E4F]", "aria-live": "polite", hidden: true });
    const paintDropTip = () => {
      const lower = !!editId && original && Number(draft.price) > 0 && Number(draft.price) < Number(original.price);
      dropTip.hidden = !lower;
      dropTip.textContent = lower ? "Fiyatı düşürünce ürün 'Fiyatı düşenler' bandında görünür." : "";
    };
    paintDropTip();
    const priceHelp = h("span", { id: "price-help" }, "Doğru fiyat daha hızlı satmanıza yardımcı olur.");
    const priceField = field({ id: "f-price", label: "Fiyat (TL)", required: true, control: h("div", { class: "relative" }, price, h("span", { class: "pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-base font-bold text-muted" }, "TL")) });
    priceField.querySelector(".field-error").before(h("div", { class: "mt-1.5 text-[13px] leading-snug text-muted" }, priceHelp));
    priceField.querySelector(".field-error").before(dropTip);

    // Tür: büyük satırlar + arama. Ana kategori seçilince (varsa) alt türler altında açılır.
    const tilesWrap = h("div", { class: "space-y-2" });
    let q = "";
    const groupOfDraft = () => { const c = categories.find((x) => x.slug === draft.category); return c ? (c.parent || c.slug) : null; };
    const trLower = (s) => String(s).toLocaleLowerCase("tr-TR");
    const catRow = (c, { selected, sub, parentName }) => h("button", {
      type: "button", "aria-pressed": String(selected),
      class: `flex w-full items-center gap-3 border-t border-line text-left first:border-t-0 active:bg-wine-soft ${sub ? "min-h-12 pl-[68px] pr-4" : "min-h-14 px-4"} ${selected ? "bg-wine-soft" : "bg-white"}`,
      onclick: () => chosen(c),
    },
      sub ? null : h("span", { class: `grid h-9 w-9 shrink-0 place-items-center rounded-[2px] ${selected ? "bg-wine text-white" : "bg-wine-soft text-wine"}` }, icon(categoryIconName(c.slug), 20)),
      h("span", { class: "min-w-0 flex-1" },
        h("span", { class: `block truncate ${sub ? "text-[15px]" : "text-base"} ${selected ? "font-bold text-wine" : "font-semibold text-ink"}` }, c.name),
        parentName ? h("span", { class: "block truncate text-xs text-muted" }, parentName) : null),
      selected ? h("span", { class: "text-wine" }, icon("check", 20)) : h("span", { class: "text-muted/60" }, icon("chevron-right", 18)));
    function chosen(c) {
      const g = groupOfDraft();
      if (!c.parent && c.slug === g && !q) return; // aynı ana kategoriye tekrar dokunmak alt seçimi bozmasın
      draft.category = c.slug; draft.suggestion = null; save(); setError("category", null);
      if (q) { q = ""; refs.catSearch.value = ""; }
      drawTiles(); refreshSuggestion();
    }
    const drawTiles = () => {
      const tree = categoryTree(categories);
      const gSlug = groupOfDraft();
      let rows;
      if (q.trim()) {
        const t = trLower(q.trim());
        const hit = categories.filter((c) => trLower(c.name).includes(t));
        const nameOf = (slug) => categories.find((x) => x.slug === slug)?.name;
        rows = hit.length
          ? hit.map((c) => catRow(c, { selected: draft.category === c.slug, parentName: c.parent ? nameOf(c.parent) : null }))
          : [h("p", { class: "px-4 py-6 text-center text-sm text-muted" }, "Bulamadık. Başka bir sözcük deneyin ya da “Diğer”i seçin.")];
      } else {
        rows = tree.flatMap((g) => {
          const open = g.slug === gSlug;
          const out = [catRow(g, { selected: open && (draft.category === g.slug || !g.children.length) })];
          if (open && g.children.length) {
            out.push(h("p", { class: "bg-surface px-4 py-2 text-[13px] text-muted" }, `${g.name} içinde tam olarak ne? (isteğe bağlı)`));
            [{ slug: g.slug, name: "Genel / diğer" }, ...g.children].forEach((c) => out.push(catRow(c, { sub: true, selected: draft.category === c.slug })));
          }
          return out;
        });
      }
      tilesWrap.replaceChildren(h("div", { class: `${CARD} overflow-hidden` }, ...rows));
    };
    refs.catSearch = h("input", { type: "search", class: `${INPUT} pl-11`, placeholder: "Tür ara (ör. reçel, örgü, sabun)", "aria-label": "Tür ara", enterkeyhint: "search", autocomplete: "off",
      oninput: (e) => { q = e.target.value; drawTiles(); } });
    drawTiles();

    // Teslim
    const delivery = h("div", { class: "space-y-2.5", role: "radiogroup", "aria-label": "Teslim şekli" });
    const drawDelivery = () => delivery.replaceChildren(...DELIVERY.map(([v, ico, label, text]) => {
      const on = draft.delivery === v;
      return h("button", { type: "button", role: "radio", "aria-checked": String(on),
        class: `flex w-full items-center gap-3.5 rounded-2xl border-2 p-4 text-left active:bg-wine-soft ${on ? "border-wine bg-wine-soft" : "border-line bg-white"}`,
        onclick: () => { draft.delivery = v; save(); setError("delivery", null); drawDelivery(); } },
        h("span", { class: `grid h-11 w-11 shrink-0 place-items-center rounded-full ${on ? "bg-wine text-white" : "bg-wine-soft text-wine"}` }, icon(ico, 22)),
        h("span", { class: "min-w-0 flex-1" }, h("span", { class: "block text-base font-bold text-ink" }, label), h("span", { class: "block text-sm leading-snug text-muted" }, text)),
        h("span", { class: `grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-wine bg-wine text-white" : "border-line"}` }, on ? icon("check", 14) : null));
    }));
    drawDelivery();

    // Konum
    const locBox = h("div", { class: "space-y-2.5" });
    const setLoc = (loc) => { if (loc) { draft.location = { ...loc, suggested: false }; save(); setError("location", null); drawLoc(); } };
    const drawLoc = () => {
      const l = draft.location;
      const label = l ? [l.neighborhood, l.district, l.city].filter(Boolean).join(", ") || "Konum alındı" : "";
      locBox.replaceChildren(
        h("button", { type: "button", class: `flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-white px-4 text-left active:bg-wine-soft group-[.has-error]:border-red-600 ${l ? "border-wine" : "border-line"}`, onclick: async () => setLoc(await pickLocation({ title: "Ürün nerede?" })) },
          h("span", { class: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-wine-soft text-wine" }, icon("map-pin", 22)),
          h("span", { class: "min-w-0 flex-1" },
            h("span", { class: "block text-xs font-medium text-muted" }, "Ürünün konumu"),
            h("span", { class: `block break-words text-base leading-snug ${l ? "font-bold text-ink" : "text-muted"}` }, l ? label : "İl ve mahalle seçin")),
          h("span", { class: "text-muted" }, icon("chevron-right", 20))),
        h("button", { type: "button", class: `${PILL} min-h-11 bg-wine-soft px-4 text-sm text-wine`, onclick: async () => setLoc(await askLocation()) }, icon("map-pin", 16), "Şu anki konumumu kullan"),
        h("p", { class: "text-[13px] leading-snug text-muted" }, l?.precision === "il" ? `Mahalle bulunamadı; ${l.city} merkezi kullanılacak.` : "Alıcılar yalnız mahalle adını görür; tam adresiniz paylaşılmaz."),
      );
    };
    drawLoc();

    const mic = canListen ? micButton({ size: "sm", label: "Ürününüzü anlatmak için basılı tutun", onEnd: (t) => t && understand(t) }) : null;
    if (mic) mic.className = "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-wine text-white [&.listening]:animate-pulse [&.listening]:ring-4 [&.listening]:ring-wine/30";
    const voice = h("div", { class: "flex items-center gap-3 rounded-2xl bg-wine-soft p-3.5", "data-ai-banner": "1", "aria-live": "polite" },
      h("span", { class: "shrink-0 text-wine" }, icon("sparkles", 22)),
      h("p", { class: "min-w-0 flex-1 text-sm leading-snug text-ink" }, canListen
        ? h("span", {}, h("b", {}, "Ayşe Abla yazsın: "), "mikrofona basılı tutup ürününüzü anlatın; adını, açıklamasını ve türünü ben doldurayım.")
        : h("span", {}, h("b", {}, "Ayşe Abla yazsın: "), "ürününüzü birkaç cümleyle açıklamaya yazın, “Doldur”a basın.")),
      mic || h("button", { type: "button", class: `${PILL} min-h-11 shrink-0 bg-wine px-4 text-sm text-white`, onclick: () => desc.value.trim() ? understand(desc.value.trim()) : toast("Önce açıklamaya birkaç cümle yazın.") }, "Doldur"),
    );

    const intro = (t, p) => h("div", {}, h("h1", { class: HEAD }, t), p ? h("p", { class: "mt-1.5 text-[15px] leading-snug text-muted" }, p) : null);
    const panel = (i, ...kids) => h("div", { class: "space-y-5", "data-step": i, hidden: i !== step }, ...kids);

    refs.stepNo = h("span", { class: "block text-xs font-medium text-muted" });
    refs.stepTitle = h("span", { class: "block font-display text-lg leading-tight text-wine" });
    refs.bar = h("div", { class: "h-full rounded-r-full bg-wine transition-[width] duration-300" });
    refs.body = h("div", { class: "flex-1 overflow-y-auto overscroll-contain" });
    refs.sum = h("div", { class: "space-y-3" });
    refs.next = h("button", { type: "submit", class: `${PILL} min-h-14 w-full bg-wine text-base text-white active:bg-wine-hover` });

    refs.body.append(h("div", { class: "mx-auto w-full max-w-xl px-4 pb-8 pt-5" },
      panel(0,
        intro("Önce bir fotoğraf", `En az 1, en çok ${MAX_PHOTOS} fotoğraf ekleyin. İlk fotoğraf vitrinde görünür.`),
        group("photos", null,
          h("div", { class: "mb-2 flex items-center justify-between" },
            h("span", { class: "text-[15px] font-semibold" }, "Fotoğraflar", h("span", { class: "text-wine" }, " *"), photoCount),
            h("button", { type: "button", class: "min-h-11 px-1 text-sm font-bold text-wine", onclick: photoTips }, "Güzel fotoğraf için")),
          photoGrid, aiNote),
        h("p", { class: "text-[13px] leading-snug text-muted" }, "Fotoğraf eklerken telefon kamera ya da galeri izni isteyebilir; yalnızca seçtikleriniz yüklenir. Kapak yapmak için “Kapak yap”a dokunun."),
        fileInput,
        editId ? null : h("button", { type: "button", class: "min-h-11 text-sm font-semibold text-muted underline", onclick: async () => {
          if (!(await ask("Formu temizleyelim mi?", "Fotoğraflar ve yazdıklarınız silinir.", "Evet, temizle", "Vazgeç"))) return;
          draft = newDraft(); step = 0; save(); draw();
        } }, "Formu temizle")),
      panel(1,
        intro("Ürününüzü tanıtın", "Alıcı önce adı ve türü görür; kısa ve net olsun."),
        voice,
        field({ id: "f-title", label: "Ürünün adı", required: true, control: title, help: "Ne olduğunu ve miktarını yazın.", counter: counterFor(title, TITLE_MAX) }),
        field({ id: "f-desc", label: "Açıklama", optional: true, control: desc, help: "Malzemesi, ölçüsü, nasıl yapıldığı…", counter: counterFor(desc, DESC_MAX) }),
        group("category", "Ne satıyorsunuz?",
          h("div", { class: "relative mb-3" }, h("span", { class: "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" }, icon("search", 20)), refs.catSearch),
          tilesWrap)),
      panel(2,
        intro("Fiyat ve stok", "Alıcılar teklif verebilir; kabul edip etmemek size kalır."),
        priceField, earn, stockOn ? stockField() : null),
      panel(3,
        intro("Teslimat ve konum", "Ürünü nasıl ve nereden vereceğinizi seçin."),
        group("delivery", "Teslim şekli", delivery),
        group("location", "Konum", locBox)),
      panel(4,
        intro(editId ? "Son bir bakış" : "Neredeyse bitti", editId ? "Değişiklikleri kaydetmeden önce kontrol edin." : "Her şey yolunda mı? Yanlış bir yer varsa “Düzenle” ile dönebilirsiniz."),
        refs.sum),
    ));

    form.replaceChildren(
      h("header", { class: "shrink-0 border-b border-line bg-white pt-[env(safe-area-inset-top)]" },
        h("div", { class: "mx-auto flex h-14 max-w-xl items-center gap-1 px-1" },
          h("button", { type: "button", class: "grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-wine-soft", "aria-label": "Geri", onclick: goBack }, icon("chevron-left", 26)),
          h("div", { class: "min-w-0 flex-1 text-center" }, refs.stepNo, refs.stepTitle),
          h("button", { type: "button", class: "grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-wine-soft", "aria-label": editId ? "Vazgeç" : "Kapat, sonra devam ederim", onclick: leave }, icon("x", 22)))),
      h("div", { class: "h-1 shrink-0 bg-line", role: "progressbar", "aria-valuemin": 1, "aria-valuemax": STEPS.length }, refs.bar),
      refs.body,
      h("footer", { class: "shrink-0 border-t border-line bg-white px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]" },
        h("div", { class: "mx-auto max-w-xl" }, refs.next)),
    );
    drawPhotos();
    paintEarn();
    refreshSuggestion();
    show(step, { scroll: false });
  }

  // ---------- Özet ----------
  function drawSummary() {
    const catName = categories.find((c) => c.slug === draft.category)?.name || "—";
    const l = draft.location;
    const place = l ? [l.neighborhood, l.district, l.city].filter(Boolean).join(", ") : "—";
    const dl = DELIVERY.find((d) => d[0] === draft.delivery)?.[2] || "—";
    const src = draft.photos[0];
    const row = (label, value, to) => h("div", { class: "flex min-h-14 items-center gap-3 border-t border-line px-4 py-2.5 first:border-t-0" },
      h("div", { class: "min-w-0 flex-1" }, h("div", { class: "text-xs text-muted" }, label), h("div", { class: "break-words text-[15px] font-semibold text-ink" }, value)),
      h("button", { type: "button", class: "min-h-11 shrink-0 px-2 text-sm font-bold text-wine", "aria-label": `${label} bilgisini düzenle`, onclick: () => show(to) }, "Düzenle"));
    const total = Number(draft.price) || 0;
    refs.sum.replaceChildren(
      h("div", { class: `${CARD} overflow-hidden` },
        h("div", { class: "flex gap-3 p-4" },
          src ? h("img", { src: String(src).startsWith("data:") ? src : photoUrl(src), alt: "", class: "h-24 w-24 shrink-0 rounded-xl object-cover" }) : null,
          h("div", { class: "min-w-0 flex-1" },
            h("div", { class: "line-clamp-2 text-base font-bold leading-snug text-ink" }, draft.title || "—"),
            h("div", { class: "mt-1 font-display text-2xl text-wine" }, total ? formatPrice(total) : "Ücretsiz"),
            h("div", { class: "mt-1 text-xs text-muted" }, `${draft.photos.length} fotoğraf`))),
        row("Fotoğraflar", `${draft.photos.length} adet, ilki kapak`, 0)),
      h("div", { class: `${CARD} overflow-hidden` },
        row("Tür", catName, 1),
        row("Açıklama", draft.description?.trim() ? (draft.description.length > 90 ? `${draft.description.slice(0, 90)}…` : draft.description) : "Yazılmadı", 1),
        stockOn ? row("Adet", String(draft.stock), 2) : null,
        row("Teslim şekli", dl, 3),
        row("Konum", place, 3)),
      aiUsed() ? h("p", { class: "flex items-start gap-2 rounded-xl bg-wine-soft p-3 text-sm" }, h("span", { class: "mt-0.5 text-wine" }, icon("sparkles", 18)), h("span", {}, `Açıklamanın sonuna “${AI_NOTE}” notu eklenecek.`)) : null,
      h("p", { class: "text-[13px] leading-snug text-muted" }, editId ? "Kaydedince ürün sayfanız hemen güncellenir." : "Satışa çıkarınca ürününüz mahalledeki komşularınıza görünür. İstediğiniz zaman düzenleyebilir ya da kaldırabilirsiniz."),
    );
  }

  // ---------- Adımlar ----------
  function show(i, { scroll = true } = {}) {
    step = Math.min(LAST, Math.max(0, i));
    draft.wizStep = step; save();
    form.querySelectorAll("[data-step]").forEach((p) => (p.hidden = Number(p.dataset.step) !== step));
    refs.stepNo.textContent = `Adım ${step + 1} / ${STEPS.length}`;
    refs.stepTitle.textContent = STEPS[step][0];
    refs.bar.style.width = `${((step + 1) / STEPS.length) * 100}%`;
    form.querySelector('[role="progressbar"]')?.setAttribute("aria-valuenow", String(step + 1));
    refs.next.replaceChildren(...(step < LAST ? ["Devam", icon("arrow-right", 20)] : [icon("check", 20), editId ? "Değişiklikleri kaydet" : "Satışa çıkar"]));
    if (step === LAST) drawSummary();
    if (scroll) refs.body.scrollTo({ top: 0, behavior: "smooth" });
  }

  function next() {
    if (!checkFields(STEPS[step][1])) return;
    show(step + 1);
  }

  // Fiyat önerisi (benzer ürünlerin aralığı) — fiyatın altında yazar
  let sugSeq = 0;
  async function refreshSuggestion() {
    const help = form.querySelector("#price-help");
    if (!help || !draft.category) return;
    const seq = ++sugSeq;
    const s = draft.suggestion || (await priceSuggestion(draft.category, draft.title).catch(() => null));
    if (seq !== sugSeq || !help.isConnected) return;
    if (!s) { help.textContent = "Mahallenizde benzer ürün henüz yok. Emeğinize uygun bir fiyat yazın."; return; }
    draft.suggestion = s; save();
    const mid = Math.round((Number(s.low) + Number(s.high)) / 2 / 10) * 10;
    help.replaceChildren(
      h("span", {}, `Benzer ürünler ${formatPrice(s.low)} – ${formatPrice(s.high)} arası satılıyor. `),
      h("button", { type: "button", class: "font-bold text-wine underline", onclick: () => {
        const el = form.querySelector("#f-price"); el.value = mid; el.dispatchEvent(new Event("input"));
      } }, `${formatPrice(mid)} yaz`),
    );
  }

  // Sesle anlatılanı Ayşe Abla yazıya döker → ad, açıklama, tür dolar
  async function understand(transcript) {
    draft.transcript = transcript;
    const banner = form.querySelector("[data-ai-banner] p");
    if (banner) banner.textContent = "Yazıyorum…";
    const ai = await askAssistant({ mode: "describe", transcript });
    const out = ai?.title ? ai : localDescribe(transcript);
    // Veritabanında olmayan tür gelirse (kategori güncellemesi henüz yüklenmediyse) ana kategoriye, o da yoksa "diger"e düş
    const known = new Set(categories.map((c) => c.slug));
    const category = known.has(out.category) ? out.category : known.has(groupSlugOf(out.category)) ? groupSlugOf(out.category) : "diger";
    Object.assign(draft, { title: out.title.slice(0, TITLE_MAX), description: (out.description || "").slice(0, DESC_MAX), category, suggestion: null });
    save();
    draw();
    toast("Doldurdum. Kontrol edip düzeltebilirsiniz.");
    speak(`Şöyle yazdım: ${draft.title}.`);
  }

  // ---------- Yayınla ----------
  const ERRORS = {
    photos: () => !draft.photos.length && "En az 1 fotoğraf ekleyin.",
    "f-title": () => (draft.title || "").trim().length < 2 && "Ürününüze bir ad verin.",
    category: () => !draft.category && "Ne sattığınızı seçin.",
    "f-price": () => draft.price == null && "Fiyat yazın (ücretsizse 0).",
    delivery: () => !draft.delivery && "Teslim şeklini seçin.",
    location: () => !draft.location?.lat && "Ürünün nerede olduğunu seçin.",
  };
  const fieldsOk = (ids) => ids.every((id) => !ERRORS[id]());
  function checkFields(ids) {
    let first = null;
    for (const id of ids) {
      const msg = ERRORS[id]();
      setError(id, msg || null);
      if (msg && !first) first = id;
    }
    if (first) {
      form.querySelector(`[data-field="${first}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      toast("Bu adımda eksik bilgi var.");
    }
    return !first;
  }
  // Satışa çıkarken hepsi: eksik olan ilk adıma götürür
  function validate() {
    for (let k = 0; k < LAST; k++) {
      if (!fieldsOk(STEPS[k][1])) { show(k); setTimeout(() => checkFields(STEPS[k][1]), 50); return false; }
    }
    return true;
  }

  // Stok: kaç adet satılıyor (biterse ürün kendiliğinden "Satıldı" olur)
  function stockField() {
    const out = h("output", { class: "min-w-16 text-center text-2xl font-bold tabular-nums", "aria-live": "polite" }, draft.stock);
    const set = (n) => { draft.stock = Math.min(MAX_STOCK, Math.max(editId ? 0 : 1, n)); out.textContent = draft.stock; save(); };
    const btn = (label, ico, d) => h("button", { type: "button", "aria-label": label, class: "grid h-12 w-12 place-items-center rounded-full bg-wine-soft text-wine active:bg-wine/20", onclick: () => set(draft.stock + d) }, icon(ico, 22));
    return h("div", { "data-field": "stock" },
      h("div", { class: "mb-1.5 text-[15px] font-semibold" }, "Kaç adet var?"),
      h("div", { class: `${CARD} flex items-center justify-between p-2`, role: "group", "aria-label": "Stok adedi" }, btn("Bir azalt", "minus", -1), out, btn("Bir artır", "plus", 1)),
      h("p", { class: "mt-1.5 text-[13px] leading-snug text-muted" }, editId
        ? "Stok 0 olursa ürün “Satıldı” görünür. Online siparişlerde stok kendiliğinden düşer."
        : "Tek ürünse 1 bırakın. Satıldıkça düşer; bitince ürün kendiliğinden “Satıldı” olur."));
  }

  let publishing = false;
  async function publish() {
    if (publishing) return; // çift dokunuşta aynı ürün iki kez yayınlanmasın
    publishing = true;
    try { await doPublish(); } finally { publishing = false; }
  }
  const busyScreen = (text) => h("div", { class: "grid flex-1 place-content-center justify-items-center gap-4 p-8 text-center" },
    h("span", { class: "grid h-16 w-16 place-items-center rounded-full bg-wine-soft text-wine" }, icon("refresh", 30)),
    h("p", { class: "text-lg font-semibold text-ink" }, text));
  async function doPublish() {
    if (!validate()) return;
    if (editId) return saveEdit();
    if (!draft.price && !(await ask("Ücretsiz mi vereceksiniz?", "Fiyatı 0 TL yazdınız.", "Evet, ücretsiz", "Fiyat yazayım"))) return;
    draft.publishAfterLogin = Date.now();
    save();
    if (!requireAuth("/sat")) return; // giriş sonrası buraya dönülür ve otomatik yayınlanır
    // Ürün satışa çıkmadan önce ödeme hesabı (IBAN) zorunlu: alıcı kartla ödeyebilsin, para size ulaşsın.
    // Taslak saklı kalır; hesap bağlanınca bu sayfaya dönülür ve ürün kendiliğinden yayınlanır.
    if (paymentsEnabled() && state.profile && !state.profile.payout_ready) {
      const go = await ask("Önce ödeme hesabınızı bağlayın", PAYOUT_ASK_TEXT, "Ödeme hesabımı bağla", "Şimdi değil");
      if (!go) { draft.publishAfterLogin = null; save(); return; }
      return navigate("/odeme-hesabi?next=%2Fsat");
    }

    form.replaceChildren(busyScreen("Ürününüzü kaydediyorum…"));
    try {
      const product = await publishProduct({ ...draft, title: tidyTitle(draft.title), description: withAiNote(tidyText(draft.description), aiUsed(), DESC_MAX) });
      const seconds = Math.round((Date.now() - draft.startedAt) / 1000);
      track("listing_published", { seconds, photos: draft.photos.length, used_voice: !!draft.transcript });
      LS.set("draft", null);
      // Ürün önce "incelemede" olur; yapay zekâ denetimi genelde birkaç saniye sürer. Sonuç gelmezse zamanlayıcı yakalar.
      let review = null;
      if (product.status === "incelemede") {
        form.replaceChildren(busyScreen("Ürününüzü kontrol ediyorum…"));
        review = await requestProductReview(product.id);
      }
      celebrate(product, review);
    } catch (e) {
      console.error("[Satışa çıkar] başarısız:", e);
      draft.publishAfterLogin = null;
      save();
      draw();
      // Sunucu yedek kontrolü: ödeme hesabı yoksa aynı yönlendirme (istemci kontrolü atlandıysa)
      if (isPayoutRequiredError(e)) {
        if (await ask("Önce ödeme hesabınızı bağlayın", PAYOUT_ASK_TEXT, "Ödeme hesabımı bağla", "Şimdi değil")) navigate("/odeme-hesabi?next=%2Fsat");
        return;
      }
      toast(`${publishErrorText(e)} Ürününüz saklandı.`, 7000);
    }
  }

  function celebrate(product, review = null) {
    // Durum: yayında (eski sistem ya da onay çıktı) | reddedildi (neden gösterilir) | incelemede (sonuç bildirimle gelir)
    const st = review?.status || product.status;
    const live = st === "satista" || st === "satildi";
    const rejected = st === "reddedildi";
    if (live) {
      const first = !LS.get("published_before");
      LS.set("published_before", true);
      form.replaceChildren(
        h("div", { class: "grid flex-1 place-content-center justify-items-center gap-3 p-8 text-center" },
          h("span", { class: "grid h-20 w-20 place-items-center rounded-full bg-wine text-white" }, icon("check", 40)),
          h("h1", { class: HEAD }, first ? "Tebrikler! İlk ürününüz vitrinde." : "Tebrikler! Ürününüz vitrinde."),
          h("p", { class: "text-muted" }, "Kontrolden geçti. Mahallenizdeki komşularınız artık görebilir."),
          payoutCard()),
        h("div", { class: "shrink-0 space-y-2.5 border-t border-line bg-white px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]" },
          h("a", { class: `${PILL} min-h-14 w-full bg-wine text-base text-white`, href: `#/urun/${product.id}` }, "Ürünümü gör"),
          h("button", { type: "button", class: `${PILL} min-h-12 w-full border border-line bg-white text-ink`, onclick: again }, "Bir ürün daha koy")),
      );
      speak(first ? "Tebrikler! İlk ürününüz vitrinde." : "Tebrikler! Ürününüz vitrinde.");
      assistantEvent("product_published", product);
      return;
    }
    LS.set("published_before", true);
    form.replaceChildren(
      h("div", { class: "grid flex-1 place-content-center justify-items-center gap-3 p-8 text-center", "data-moderation": rejected ? "reddedildi" : "incelemede" },
        h("span", { class: `grid h-20 w-20 place-items-center rounded-full ${rejected ? "bg-[#FDF0F0] text-[#9A2E2E]" : "bg-wine-soft text-wine"}` }, icon(rejected ? "alert" : "shield-check", 40)),
        h("h1", { class: HEAD }, rejected ? "Ürününüz yayına alınamadı" : "Ürününüz incelemede"),
        rejected
          ? h("p", { class: "max-w-sm text-ink" }, review?.reason || "Ürün, Femoria'nın el emeği ürün kurallarına uygun görünmüyor.")
          : h("p", { class: "max-w-sm text-muted" }, "Her ürün vitrine çıkmadan önce kısa bir kontrolden geçer. Genelde birkaç dakika sürer; sonucu bildirimle haber veririz."),
        rejected ? h("p", { class: "max-w-sm text-sm text-muted" }, "Ürününüzü düzenleyip yeniden gönderebilirsiniz.") : null),
      h("div", { class: "shrink-0 space-y-2.5 border-t border-line bg-white px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]" },
        rejected
          ? h("a", { class: `${PILL} min-h-14 w-full bg-wine text-base text-white`, href: `#/sat?duzenle=${product.id}` }, "Düzenleyip yeniden gönder")
          : h("a", { class: `${PILL} min-h-14 w-full bg-wine text-base text-white`, href: "#/profil" }, "Ürünlerime git"),
        h("button", { type: "button", class: `${PILL} min-h-12 w-full border border-line bg-white text-ink`, onclick: again }, "Bir ürün daha koy")),
    );
  }
  function again() { draft = newDraft(); step = 0; save(); track("listing_started"); draw(); }

  async function saveEdit() {
    form.replaceChildren(busyScreen("Kaydediyorum…"));
    try {
      const saved = await updateProduct(editId, { ...draft, title: tidyTitle(draft.title), description: withAiNote(tidyText(draft.description), aiUsed(), DESC_MAX) }, original.photos || []);
      track("listing_edited", {});
      if (saved?.status === "incelemede") {
        // Başlık, açıklama, fotoğraf ya da tür değişti: ürün yeniden kısa bir kontrole girer
        form.replaceChildren(busyScreen("Değişiklikleri kontrol ediyorum…"));
        const review = await requestProductReview(editId);
        toast(review?.status === "satista" ? "Değişiklikler kaydedildi, ürününüz yayında."
          : review?.status === "reddedildi" ? "Değişiklikler kaydedildi ama ürün yayına alınamadı."
          : "Değişiklikler kaydedildi. Ürününüz yeniden incelemede; sonucu bildirimle haber veririz.", 6000);
      } else if (saved?.status === "reddedildi") {
        toast("Kaydedildi. Ürünün yeniden incelenmesi için başlık, açıklama ya da fotoğrafı değiştirin.", 6000);
      } else toast("Değişiklikler kaydedildi.");
      navigate(`/urun/${editId}`);
    } catch (e) {
      console.error("[Ürünü düzenle] başarısız:", e);
      toast(`${publishErrorText(e).replace("Satışa çıkarılamadı", "Kaydedilemedi")} Değişiklikleriniz sayfada duruyor.`, 7000);
      draw();
    }
  }

  // Girişten dönüldüyse kaldığı yerden otomatik yayınla.
  // (Yalnızca son 30 dakika içinde "Satışa çıkar"a basıldıysa.)
  draw();
  if (!editId && draft.publishAfterLogin && Date.now() - draft.publishAfterLogin < 30 * 60e3 && state.user) publish();
}

const PAYOUT_ASK_TEXT = "Alıcılar kartla ödeyebilsin ve kazancınız IBAN'ınıza geçebilsin diye ürün yayınlamadan önce ödeme hesabı gerekiyor. Ürününüz saklandı; bağlayınca kaldığınız yerden yayınlanır. Bir iki dakika sürer.";
// Sunucu tetikleyicisi (products_payout_required) ödeme hesabı yoksa SQLSTATE FP001 döner
function isPayoutRequiredError(e) {
  return e?.code === "FP001" || /ödeme hesabınızı bağlamanız gerekiyor/i.test(`${e?.message ?? ""}`);
}

// Satışa çıkarma hatasını sade bir cümleye çevirir (ayrıntı konsolda)
function publishErrorText(e) {
  const msg = `${e?.code ?? ""} ${e?.message ?? ""} ${e?.details ?? ""} ${e?.error ?? ""}`.toLowerCase();
  if (/products_category_fkey|categories/.test(msg)) return "Ürün türleri veritabanında eksik (kategori listesi yüklenmemiş).";
  if (/products_seller_id_fkey|profiles/.test(msg)) return "Profiliniz veritabanında eksik görünüyor.";
  if (/bucket not found/.test(msg)) return "Fotoğraf depolama alanı bulunamadı.";
  if (/payload too large|exceeded the maximum|too large/.test(msg)) return "Fotoğraf çok büyük.";
  if (/row-level security|violates row-level|permission denied|unauthorized|jwt|403/.test(msg)) return "İzin hatası: çıkış yapıp yeniden giriş yapın.";
  if (/konumu gerekli|23502/.test(msg)) return "Ürünün konumu kaydedilemedi.";
  if (/failed to fetch|network|load failed/.test(msg)) return "İnternet bağlantısı kurulamadı.";
  return `Satışa çıkarılamadı (${(e?.message || "bilinmeyen hata").slice(0, 120)}).`;
}

// ---------- Yapay zeka yokken: basit anlama ----------
export function localDescribe(text) {
  const category = matchCategory(text);
  const clean = text.replace(/^(bu|bunlar|şu)\s+/i, "").replace(/\s+/g, " ").trim();
  const first = clean.split(/[.,;!?]/)[0];
  const qty = clean.match(/(\d+[.,]?\d*)\s*(gram|gr|g|kilo|kg|litre|lt|adet|tane)/i);
  const words = first.split(" ").filter((w) => !/^(bir|çok|da|de)$/i.test(w)).slice(0, 5);
  let title = words.map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1)).join(" ");
  if (qty && !title.includes(qty[1])) title += ` – ${qty[1]} ${qty[2].toLowerCase().startsWith("g") ? "g" : qty[2].toLowerCase()}`;
  return { title: title.slice(0, 120) || "El Emeği Ürün", description: clean.charAt(0).toLocaleUpperCase("tr-TR") + clean.slice(1), category };
}
