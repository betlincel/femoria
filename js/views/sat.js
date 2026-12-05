// Sat — adım adım ürün ekleme: 1 Fotoğraf → 2 Ürün bilgisi → 3 Fiyat → 4 Teslimat (ve konum).
// Her adımda yalnız o adımın alanları görünür; "Devam" o adımı kontrol eder, geri dönülebilir.
// Ayşe Abla'ya sesle anlatılırsa ad / açıklama / tür kendiliğinden dolar.
// Üyelik ürün yüklemenin önüne konmaz: giriş/üyelik yalnızca "Satışa çıkar" anında istenir.
// Yarım iş her değişiklikte otomatik saklanır (localStorage).
// Düzenleme: #/sat?duzenle=<ürün kimliği> aynı formu ürünün bilgileriyle açar ("Değişiklikleri kaydet").
import { h, toast, micButton, prepareImage, formatPrice, canListen, ask, sheet, icon, withIcon, iconCircle, statusScreen, speak, tidyTitle, tidyText, recompressImage, urlToDataUrl, imageFileProblem } from "../ui.js";
import { state, LS } from "../store.js";
import { COMMISSION_RATE } from "../config.js";
import { matchCategory, groupSlugOf } from "../categories-data.js";
import { getCategories, categoryTree, priceSuggestion, publishProduct, updateProduct, getProduct, hasStock, photoUrl, askAssistant, track, editPhotoWithAI } from "../api.js";
import { AI_NOTE, BG_STYLES, hasAiNote, stripAiNote, withAiNote } from "../ai-images.js";
import { pageTitle, categoryTiles, askLocation, pickLocation } from "../components.js";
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

const DELIVERY = [["elden", "users", "Elden teslim"], ["kargo", "package", "Kargo"], ["ikisi", "repeat", "İkisi de"]];

export default async function render(root, { query = {} } = {}) {
  // ---------- Düzenleme modu ----------
  const editId = query.duzenle || null;
  let original = null;
  if (editId) {
    if (!requireAuth(`/sat?duzenle=${editId}`)) return;
    original = await getProduct(editId).catch(() => null);
    if (!original || original.seller_id !== state.user.id) {
      root.append(pageTitle("Ürünü düzenle"), h("div", { class: "card" }, h("p", {}, "Bu ürünü düzenleyemezsiniz."), h("a", { class: "btn btn-primary", href: "#/profil" }, "Ürünlerime dön")));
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
  // Adım adım: 0 Fotoğraf · 1 Ürün bilgisi · 2 Fiyat · 3 Teslimat
  const STEPS = [["Fotoğraf", ["photos"]], ["Ürün bilgisi", ["f-title", "category"]], ["Fiyat", ["f-price"]], ["Teslimat", ["delivery", "location"]]];
  let step = editId ? 0 : Math.min(3, Math.max(0, Number(draft.wizStep) || 0));
  const categories = await getCategories();
  const form = h("form", { class: "sell-form", novalidate: true, onsubmit: (e) => { e.preventDefault(); step < 3 ? next() : publish(); } });

  if (!editId && !loadDraft()) track("listing_started");

  const save = () => {
    if (editId) return; // düzenleme taslağı saklanmaz
    draft.updatedAt = Date.now();
    try { LS.set("draft", draft); } catch { toast("Telefonun hafızası doldu; taslak saklanamadı."); }
  };

  root.append(pageTitle(editId ? "Ürünü düzenle" : "Satışa çıkar", editId ? { back: () => navigate(`/urun/${editId}`) } : {}), form);

  // ---------- Yardımcılar ----------
  // Yüzen etiketli alan (etiket kutunun içinde; yazınca yukarı kayar)
  function floatField({ id, label, required, control, help, counter }) {
    const err = h("div", { class: "field-error", id: `${id}-err`, hidden: true });
    return h("div", { class: "field", "data-field": id },
      h("div", { class: "ffield" }, control, h("label", { for: id }, label, required ? h("span", { class: "req" }, " *") : null)),
      h("div", { class: "field-help" }, h("span", {}, help || ""), counter || null),
      err,
    );
  }
  const counterFor = (el, max) => {
    const c = h("span", { class: "counter" }, `${el.value.length}/${max}`);
    el.addEventListener("input", () => (c.textContent = `${el.value.length}/${max}`));
    return c;
  };
  function setError(id, msg) {
    const box = form.querySelector(`[data-field="${id}"]`);
    if (!box) return;
    box.classList.toggle("has-error", !!msg);
    const err = box.querySelector(".field-error");
    err.hidden = !msg;
    err.textContent = msg || "";
  }

  // ---------- Fotoğraflar ----------
  const photoGrid = h("div", { class: "photo-grid" });
  const aiNote = h("p", { class: "ai-note", hidden: true });
  const photoCount = h("span", { class: "muted" });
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

  function drawPhotos() {
    photoCount.textContent = ` (${draft.photos.length}/${MAX_PHOTOS})`;
    const full = draft.photos.length >= MAX_PHOTOS;
    const uploader = h("div", { class: "photo-upload" + (full ? " is-full" : "") },
      h("button", { type: "button", class: "btn btn-primary btn-inline", disabled: full, "data-highlight": "fotograf-yukle", onclick: () => fileInput.click() },
        ...withIcon("camera", "Fotoğraf yükle")),
      h("p", { class: "small muted" }, full ? "Fotoğraf sınırına ulaştınız." : h("span", {}, h("b", {}, "İpucu: "), "Gün ışığında, pencere kenarında çekin. Fotoğraf eklerken tarayıcı kamera ya da galeri izni isteyebilir; yalnızca seçtiğiniz fotoğraflar yüklenir.")),
    );
    const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => {
      const src = draft.photos[i];
      if (!src) return h("button", { type: "button", class: "photo-slot", "aria-label": "Fotoğraf ekle", disabled: full, onclick: () => fileInput.click() }, icon("plus", 20));
      return h("div", { class: "photo-slot filled" },
        h("img", { src: String(src).startsWith("data:") ? src : photoUrl(src), alt: `Fotoğraf ${i + 1}` }),
        i === 0 ? h("span", { class: "cover" }, "Vitrin") : null,
        h("button", { type: "button", class: "photo-del", "aria-label": `${i + 1}. fotoğrafı kaldır`, onclick: () => {
          draft.photos = draft.photos.filter((_, j) => j !== i); draft.ai = draft.ai.filter((_, j) => j !== i); save(); drawPhotos();
        } }, icon("x", 16)),
        draft.ai[i] ? h("span", { class: "ai-chip", title: "Yapay zeka ile düzenlendi" }, icon("sparkles", 12), "Yapay zeka") : null,
        h("button", { type: "button", class: "photo-ai", "aria-label": `${i + 1}. fotoğrafı yapay zeka ile düzenle`, onclick: () => aiSheet(i) }, icon("sparkles", 14), draft.ai[i] ? "Tekrar düzenle" : "Arka plan"),
      );
    });
    photoGrid.replaceChildren(uploader, ...slots);
    aiNote.replaceChildren(...(aiUsed() ? [icon("sparkles", 18), h("span", {}, `Yapay zeka ile düzenlediğiniz görseller için ilan açıklamasının sonuna otomatik olarak “${AI_NOTE}” notu eklenecek.`)] : []));
    aiNote.hidden = !aiUsed();
  }

  // ---------- Yapay zeka ile arka plan ----------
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
    const title = h("input", { class: "input", id: "f-title", placeholder: " ", maxlength: TITLE_MAX, value: draft.title,
      autocapitalize: "words", spellcheck: "true", lang: "tr", autocorrect: "on",
      oninput: (e) => { draft.title = e.target.value; save(); setError("f-title", null); },
      // Alandan çıkınca otomatik düzelt: "doğal taş kolye" → "Doğal Taş Kolye"
      onblur: (e) => { const t = tidyTitle(e.target.value); if (t !== e.target.value) { e.target.value = t; draft.title = t; save(); } },
      onchange: () => refreshSuggestion() });
    const desc = h("textarea", { class: "input", id: "f-desc", placeholder: " ", maxlength: DESC_MAX, rows: 4,
      autocapitalize: "sentences", spellcheck: "true", lang: "tr", autocorrect: "on",
      oninput: (e) => { draft.description = e.target.value; save(); },
      onblur: (e) => { const t = tidyText(e.target.value); if (t !== e.target.value) { e.target.value = t; draft.description = t; save(); } } }, draft.description || "");
    const price = h("input", { class: "input", id: "f-price", placeholder: " ", inputmode: "decimal", autocomplete: "off",
      value: draft.price ?? "",
      oninput: (e) => {
        const v = e.target.value.replace(/[^\d,.]/g, "");
        if (v !== e.target.value) e.target.value = v;
        draft.price = v === "" ? null : Math.round(Number(v.replace(",", ".")) || 0);
        save(); setError("f-price", null); paintEarn();
      } });

    // Satıcının eline geçecek tutar: online (kartla) satışta komisyon düşer, elden teslimde düşmez
    const earn = h("div", { class: "earn-preview", "aria-live": "polite" });
    const paintEarn = () => {
      const p = Number(draft.price) || 0;
      if (p <= 0) { earn.hidden = true; return; }
      const fee = Math.round(p * COMMISSION_RATE * 100) / 100, net = Math.round((p - fee) * 100) / 100;
      const fmt = (n) => formatPrice(n);
      earn.hidden = false;
      earn.replaceChildren(
        h("div", { class: "earn-row" }, h("span", {}, "Satış fiyatı"), h("strong", {}, fmt(p))),
        h("div", { class: "earn-row muted" }, h("span", {}, `Femoria komisyonu (%${Math.round(COMMISSION_RATE * 100)})`), h("span", {}, `− ${fmt(fee)}`)),
        h("div", { class: "earn-row earn-net" }, h("span", {}, "Kazancınız"), h("strong", {}, fmt(net))),
        h("p", { class: "small muted", style: { margin: "6px 0 0" } }, "Kartla (online) satışta komisyon kesilir. Elden teslim edip parayı elden alırsanız komisyon yoktur."),
      );
    };

    const priceHelp = h("span", { id: "price-help" }, "Doğru fiyat daha hızlı satmanıza yardımcı olur.");
    const priceField = floatField({ id: "f-price", label: "Fiyat (TL)", required: true, control: price });
    priceField.querySelector(".field-help").replaceChildren(priceHelp);

    // Tür: önce ana kategori, sonra (varsa) tam olarak ne olduğu
    const tilesWrap = h("div", { class: "stack" });
    const groupOfDraft = () => { const c = categories.find((x) => x.slug === draft.category); return c ? (c.parent || c.slug) : null; };
    const drawTiles = () => {
      const tree = categoryTree(categories);
      const g = tree.find((x) => x.slug === groupOfDraft());
      const chosen = (slug) => { draft.category = slug; draft.suggestion = null; save(); setError("category", null); drawTiles(); refreshSuggestion(); };
      tilesWrap.replaceChildren(
        categoryTiles(tree, { selected: g?.slug ?? null, onSelect: (c) => chosen(c.slug === g?.slug ? draft.category : c.slug) }),
        g?.children.length ? h("div", { class: "subcat" },
          h("div", { class: "field-label" }, `${g.name} içinde tam olarak ne?`, h("span", { class: "muted small" }, " (isteğe bağlı)")),
          categoryTiles([{ slug: g.slug, name: "Genel / diğer" }, ...g.children], { selected: draft.category, onSelect: (c) => chosen(c.slug) })) : null,
      );
    };
    drawTiles();

    // Teslim
    const delivery = h("div", { class: "seg", role: "radiogroup", "aria-label": "Teslim şekli" });
    const drawDelivery = () => delivery.replaceChildren(...DELIVERY.map(([v, ico, label]) => h("button", {
      type: "button", role: "radio", "aria-checked": String(draft.delivery === v),
      onclick: () => { draft.delivery = v; save(); setError("delivery", null); drawDelivery(); },
    }, icon(ico, 20), h("span", {}, label))));
    drawDelivery();

    // Konum
    const locBox = h("div");
    const setLoc = (loc) => { if (loc) { draft.location = { ...loc, suggested: false }; save(); setError("location", null); drawLoc(); } };
    const drawLoc = () => {
      const l = draft.location;
      const label = l ? [l.neighborhood, l.district, l.city].filter(Boolean).join(", ") || "Konum alındı" : "";
      locBox.replaceChildren(
        h("button", { type: "button", class: "loc-field" + (l ? " has-value" : ""), onclick: async () => setLoc(await pickLocation({ title: "Ürün nerede?" })) },
          h("span", { class: "loc-field-text" },
            h("span", { class: "loc-field-label" }, "Konum", h("span", { class: "req" }, " *")),
            l ? h("b", {}, label) : null),
          icon("chevron-down", 20)),
        h("div", { class: "field-help" },
          h("span", {}, l?.precision === "il" ? `Mahalle bulunamadı; ${l.city} merkezi kullanılacak.` : "Alıcılar yalnız mahalle adını görür; tam adresiniz paylaşılmaz."),
          h("button", { type: "button", class: "link-btn", onclick: async () => setLoc(await askLocation()) }, ...withIcon("map-pin", "Şu anki konumum"))),
      );
    };
    drawLoc();

    const voice = h("div", { class: "ai-banner", "aria-live": "polite" },
      icon("sparkles", 20),
      h("p", {}, canListen
        ? h("span", {}, h("b", {}, "Ayşe Abla yazsın: "), "mikrofona basılı tutup ürününüzü anlatın; adını, açıklamasını ve türünü ben doldurayım.")
        : h("span", {}, h("b", {}, "Ayşe Abla yazsın: "), "ürününüzü birkaç cümleyle açıklamaya yazın, \"Doldur\"a basın.")),
      canListen
        ? micButton({ size: "sm", label: "Ürününüzü anlatmak için basılı tutun", onEnd: (t) => t && understand(t) })
        : h("button", { type: "button", class: "btn btn-secondary btn-inline", onclick: () => desc.value.trim() ? understand(desc.value.trim()) : toast("Önce açıklamaya birkaç cümle yazın.") }, "Doldur"),
    );

    const section = (t, ...kids) => h("section", { class: "sell-section" }, h("h2", {}, t), ...kids);

    const panel = (i, ...kids) => h("div", { class: "wiz-panel", "data-step": i, hidden: i !== step }, ...kids);
    form.replaceChildren(
      h("ol", { class: "wiz-steps", "aria-label": "Adımlar" }),
      h("div", { class: "card sell-card" },
        panel(0,
        h("div", { class: "sell-photo-head" },
          h("h3", {}, "Fotoğraf", h("span", { class: "req" }, " *"), photoCount),
          h("button", { type: "button", class: "chip chip-brand", onclick: photoTips }, "Fotoğraf ipuçları")),
        h("p", { class: "small muted", style: { margin: "0 0 12px" } }, `En az 1, en çok ${MAX_PHOTOS} fotoğraf. İlk fotoğraf vitrinde görünür.`),
        h("div", { class: "field", "data-field": "photos" }, photoGrid, aiNote, h("div", { class: "field-error", hidden: true })),
        fileInput),

        panel(1,
        section("Ürün bilgisi",
          voice,
          floatField({ id: "f-title", label: "Ürünün adı", required: true, control: title,
            help: "Ne olduğunu ve miktarını yazın (ör. Ev yapımı vişne reçeli – 400 g)", counter: counterFor(title, TITLE_MAX) }),
          floatField({ id: "f-desc", label: "Açıklama", control: desc,
            help: "Malzemesi, ölçüsü, nasıl yapıldığı gibi bilgileri ekleyin", counter: counterFor(desc, DESC_MAX) }),
          h("div", { class: "field", "data-field": "category" },
            h("div", { class: "field-label" }, "Ne satıyorsunuz?", h("span", { class: "req" }, " *")),
            tilesWrap, h("div", { class: "field-error", hidden: true })))),
        panel(2, section("Fiyat", priceField, earn, stockOn ? stockField() : null,
          h("p", { class: "small muted", style: { margin: 0 } }, "Alıcılar teklif verebilir; kabul edip etmemek size kalır."))),
        panel(3, section("Teslimat",
          h("div", { class: "field", "data-field": "delivery" },
            h("div", { class: "field-label" }, "Teslim şekli", h("span", { class: "req" }, " *")),
            delivery, h("div", { class: "field-error", hidden: true })),
          h("div", { class: "field", "data-field": "location", id: "urun-konum" }, locBox, h("div", { class: "field-error", hidden: true })),
        )),
      ),
      h("div", { class: "sell-actions" },
        h("div", { class: "wiz-nav" },
          h("button", { type: "button", class: "btn btn-secondary wiz-back", onclick: () => show(step - 1) }, ...withIcon("chevron-left", "Geri")),
          h("button", { type: "submit", class: "btn btn-primary btn-xl wiz-next" })),
        editId
          ? h("button", { type: "button", class: "btn btn-ghost", onclick: () => navigate(`/urun/${editId}`) }, "Vazgeç")
          : h("button", { type: "button", class: "btn btn-ghost", onclick: () => { save(); toast("Sakladım. Kaldığınız yerden devam edersiniz."); navigate("/"); } }, "Sonra devam ederim"),
        editId ? null : h("button", { type: "button", class: "btn btn-ghost btn-inline small", onclick: async () => {
          if (!(await ask("Formu temizleyelim mi?", "Fotoğraflar ve yazdıklarınız silinir.", "Evet, temizle", "Vazgeç"))) return;
          draft = newDraft(); step = 0; save(); drawPhotos(); draw();
        } }, "Formu temizle"),
      ),
    );
    drawPhotos();
    paintEarn();
    refreshSuggestion();
    show(step, { scroll: false });
  }

  // ---------- Adımlar ----------
  function show(i, { scroll = true } = {}) {
    step = Math.min(3, Math.max(0, i));
    draft.wizStep = step; save();
    form.querySelectorAll(".wiz-panel").forEach((p) => (p.hidden = Number(p.dataset.step) !== step));
    const done = (k) => fieldsOk(STEPS[k][1]);
    form.querySelector(".wiz-steps")?.replaceChildren(...STEPS.map(([label], k) => h("li", {
      class: `${k === step ? "current" : ""} ${k < step || (k !== step && done(k)) ? "done" : ""}`, "aria-current": k === step ? "step" : null },
      h("button", { type: "button", disabled: k > step && !STEPS.slice(0, k).every((_, j) => done(j)), onclick: () => show(k) },
        h("span", { class: "n" }, k < step && done(k) ? "✓" : k + 1), h("span", { class: "l" }, label)))));
    const back = form.querySelector(".wiz-back"), nxt = form.querySelector(".wiz-next");
    if (back) back.hidden = step === 0;
    if (nxt) {
      nxt.replaceChildren(...(step < 3 ? withIcon("arrow-right", `Devam: ${STEPS[step + 1][0]}`) : withIcon("check", editId ? "Değişiklikleri kaydet" : "Satışa çıkar")));
      nxt.classList.toggle("btn-success", step === 3);
    }
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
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
      h("button", { type: "button", class: "link-btn", onclick: () => {
        const el = form.querySelector("#f-price"); el.value = mid; el.dispatchEvent(new Event("input"));
      } }, `${formatPrice(mid)} yaz`),
    );
  }

  // Sesle anlatılanı Ayşe Abla yazıya döker → ad, açıklama, tür dolar
  async function understand(transcript) {
    draft.transcript = transcript;
    const banner = form.querySelector(".ai-banner p");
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
    for (let k = 0; k < STEPS.length; k++) {
      if (!fieldsOk(STEPS[k][1])) { show(k); setTimeout(() => checkFields(STEPS[k][1]), 50); return false; }
    }
    return true;
  }

  // Stok: kaç adet satılıyor (biterse ürün kendiliğinden "Satıldı" olur)
  function stockField() {
    const out = h("output", { "aria-live": "polite" }, draft.stock);
    const set = (n) => { draft.stock = Math.min(MAX_STOCK, Math.max(editId ? 0 : 1, n)); out.textContent = draft.stock; save(); };
    return h("div", { class: "field", "data-field": "stock" },
      h("div", { class: "field-label" }, "Kaç adet var?"),
      h("div", { class: "qty qty-lg", role: "group", "aria-label": "Stok adedi" },
        h("button", { type: "button", "aria-label": "Bir azalt", onclick: () => set(draft.stock - 1) }, icon("minus", 18)), out,
        h("button", { type: "button", "aria-label": "Bir artır", onclick: () => set(draft.stock + 1) }, icon("plus", 18))),
      h("div", { class: "field-help" }, h("span", {}, editId
        ? "Stok 0 olursa ürün \"Satıldı\" görünür. Online siparişlerde stok kendiliğinden düşer."
        : "Tek ürünse 1 bırakın. Satıldıkça düşer; bitince ürün kendiliğinden \"Satıldı\" olur.")));
  }

  let publishing = false;
  async function publish() {
    if (publishing) return; // çift dokunuşta aynı ürün iki kez yayınlanmasın
    publishing = true;
    try { await doPublish(); } finally { publishing = false; }
  }
  async function doPublish() {
    if (!validate()) return;
    if (editId) return saveEdit();
    if (!draft.price && !(await ask("Ücretsiz mi vereceksiniz?", "Fiyatı 0 TL yazdınız.", "Evet, ücretsiz", "Fiyat yazayım"))) return;
    draft.publishAfterLogin = Date.now();
    save();
    if (!requireAuth("/sat")) return; // giriş sonrası buraya dönülür ve otomatik yayınlanır

    form.replaceChildren(statusScreen("refresh", "Vitrine koyuyorum…", { spin: true }));
    window.scrollTo(0, 0);
    try {
      const product = await publishProduct({ ...draft, title: tidyTitle(draft.title), description: withAiNote(tidyText(draft.description), aiUsed(), DESC_MAX) });
      const seconds = Math.round((Date.now() - draft.startedAt) / 1000);
      track("listing_published", { seconds, photos: draft.photos.length, used_voice: !!draft.transcript });
      LS.set("draft", null);
      celebrate(product);
    } catch (e) {
      console.error("[Satışa çıkar] başarısız:", e);
      toast(`${publishErrorText(e)} Ürününüz saklandı.`, 7000);
      draft.publishAfterLogin = null;
      save();
      draw();
    }
  }

  function celebrate(product) {
    const first = !LS.get("published_before");
    LS.set("published_before", true);
    form.replaceChildren(
      h("div", { class: "celebrate" },
        iconCircle("check", "ok"),
        h("h1", {}, first ? "Tebrikler! İlk ürününüz vitrinde." : "Tebrikler! Ürününüz vitrinde."),
        h("p", { class: "muted" }, "Mahallenizdeki komşularınız artık görebilir."),
      ),
      h("a", { class: "btn btn-primary btn-xl", href: `#/urun/${product.id}` }, "Ürünümü gör"),
      h("button", { type: "button", class: "btn btn-secondary", onclick: () => { draft = newDraft(); step = 0; save(); track("listing_started"); draw(); window.scrollTo(0, 0); } }, "Bir ürün daha koy"),
    );
    window.scrollTo(0, 0);
    speak(first ? "Tebrikler! İlk ürününüz vitrinde." : "Tebrikler! Ürününüz vitrinde.");
    assistantEvent("product_published", product);
  }

  async function saveEdit() {
    form.replaceChildren(statusScreen("refresh", "Kaydediyorum…", { spin: true }));
    window.scrollTo(0, 0);
    try {
      await updateProduct(editId, { ...draft, title: tidyTitle(draft.title), description: withAiNote(tidyText(draft.description), aiUsed(), DESC_MAX) }, original.photos || []);
      track("listing_edited", {});
      toast("Değişiklikler kaydedildi.");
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
