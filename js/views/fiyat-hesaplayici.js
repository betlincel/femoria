// Fiyat hesaplayıcı — #/fiyat-hesaplayici. Giriş gerekmez.
// Maliyet = malzeme + (saat x saatlik ücret) + ambalaj/kargo. Hedef = maliyet x (1 + kâr %).
// Kartla (online) satışta Femoria komisyonu satış fiyatından düşer; bu yüzden satış fiyatı = hedef / (1 - komisyon).
// KDV ve vergi bu hesapta YOK (kişiye göre değişir). Komisyon oranı js/config.js'ten gelir.
import { h, icon, formatPrice } from "../ui.js";
import { COMMISSION_RATE } from "../config.js";

const PCT = Math.round(COMMISSION_RATE * 100);
const STORE = "femoria_fiyat_hesap";
const INPUT = "w-full min-h-[52px] rounded-xl border border-line bg-white px-4 text-base text-ink outline-none focus:border-wine focus:ring-2 focus:ring-wine/20";

// Girişleri sayıya çevirir: "1.250,50" "1250.5" "12,5" hepsi anlaşılır; geçersiz ya da eksi → 0
export function num(v) {
  let s = String(v ?? "").trim().replace(/\s/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Saf hesap: test edilebilsin diye ekrandan ayrı. */
export function calculate({ material = 0, hours = 0, rate = 0, pack = 0, margin = 0, card = true }) {
  const labor = hours * rate;
  const cost = material + labor + pack;
  if (cost <= 0) return null;
  const target = cost * (1 + margin / 100);
  const c = card ? COMMISSION_RATE : 0;
  const price = Math.ceil(target / (1 - c)); // yukarı yuvarla: eline geçen hedefin altına düşmesin
  const fee = Math.round(price * c * 100) / 100;
  const net = Math.round((price - fee) * 100) / 100;
  return { labor, cost, price, fee, net, profit: Math.round((net - cost) * 100) / 100 };
}

const SEG = [
  ["material", "Malzeme", "bg-[#C4503A]"],
  ["labor", "Emek", "bg-[#D9A21B]"],
  ["pack", "Ambalaj ve kargo", "bg-[#6E8F5E]"],
  ["fee", "Femoria komisyonu", "bg-muted"],
  ["profit", "Kâr", "bg-wine"],
];

function field({ id, label, help, suffix, ...attrs }) {
  return h("div", {},
    h("label", { for: id, class: "mb-1.5 block text-[15px] font-semibold text-ink" }, label),
    h("div", { class: "relative" },
      h("input", { id, class: `${INPUT} ${suffix ? "pr-14" : ""}`, ...attrs }),
      suffix ? h("span", { class: "pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted" }, suffix) : null),
    help ? h("p", { class: "mt-1 text-[13px] leading-snug text-muted" }, help) : null);
}

export default async function render(root) {
  root.className = "app app-wide";
  root.style.animation = "none"; // alttaki sabit özet çubuğu için kalıcı yığın bağlamı açılmasın

  const prevTitle = document.title;
  document.title = "Fiyat hesaplayıcı — Femoria";
  let meta = document.querySelector('meta[name="description"]');
  const createdMeta = !meta;
  if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.append(meta); }
  const prevDesc = meta.getAttribute("content");
  meta.setAttribute("content", "El işi ürününüzün satış fiyatını malzeme, emek, kargo, komisyon ve kâr payıyla hesaplayın.");

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch { saved = {}; }

  const f = {
    name: field({ id: "h-name", label: "Ürünün adı ya da türü", help: "İsteğe bağlı; yalnız sonuçta görünür.", type: "text", maxlength: 60, placeholder: "Ör. amigurumi tavşan", autocomplete: "off", value: saved.name || "" }),
    material: field({ id: "h-material", label: "Malzeme maliyeti", help: "Ürüne giren her şey: ip, boncuk, kumaş, mum, esans…", suffix: "TL", type: "text", inputmode: "decimal", placeholder: "80", autocomplete: "off", value: saved.material || "" }),
    hours: field({ id: "h-hours", label: "Harcanan süre", suffix: "saat", type: "text", inputmode: "decimal", placeholder: "3", autocomplete: "off", value: saved.hours || "" }),
    rate: field({ id: "h-rate", label: "Saatlik ücret", suffix: "TL", type: "text", inputmode: "decimal", placeholder: "100", autocomplete: "off", value: saved.rate || "" }),
    pack: field({ id: "h-pack", label: "Ambalaj ve kargo", help: "Kutu, bant, etiket ve kargo ücreti. Kargo bedeli aksi belirtilmedikçe fiyata dahildir.", suffix: "TL", type: "text", inputmode: "decimal", placeholder: "30", autocomplete: "off", value: saved.pack || "" }),
    margin: field({ id: "h-margin", label: "İstediğiniz kâr", help: "Maliyetin üstüne eklenecek yüzde. İşinizi büyütmek ve riski karşılamak içindir.", suffix: "%", type: "text", inputmode: "decimal", placeholder: "20", autocomplete: "off", value: saved.margin ?? "20" }),
  };
  const inp = (k) => f[k].querySelector("input");
  const card = h("input", { type: "checkbox", id: "h-card", class: "mt-0.5 h-5 w-5 shrink-0 accent-[#6E1E39]", checked: saved.card !== false });

  // ---------- Sonuç ----------
  const priceEl = h("div", { class: "font-display text-4xl font-semibold leading-none text-wine sm:text-5xl", "aria-live": "polite" });
  const netEl = h("div", { class: "font-display text-2xl font-semibold text-ink" });
  const profitEl = h("p", { class: "mt-1 text-[13px] text-muted" });
  const bar = h("div", { class: "flex h-4 w-full overflow-hidden rounded-full bg-line", role: "img" });
  const legend = h("ul", { class: "mt-3 space-y-2" });
  const titleEl = h("p", { class: "text-sm font-semibold text-muted" });
  const addBtn = h("a", { href: "#/sat", class: "mt-5 flex min-h-12 items-center justify-center gap-2 rounded-full bg-wine px-6 text-base font-bold text-white hover:bg-wine-hover" }, "Bu fiyatla ürün ekle", icon("arrow-right", 18));
  const addNote = h("p", { class: "mt-2 text-center text-[13px] text-muted" });
  const filled = h("div", { hidden: true });
  const hint = h("div", { class: "rounded-2xl border border-dashed border-line bg-white p-6 text-center" },
    h("p", { class: "font-display text-lg text-ink" }, "Rakamları yazınca sonuç burada görünür"),
    h("p", { class: "mt-1 text-sm text-muted" }, "Önce malzeme maliyetini ya da harcadığınız süreyi girin."));

  filled.append(
    h("div", { class: "rounded-2xl border border-line bg-white p-5 sm:p-6", id: "h-result" },
      titleEl,
      h("p", { class: "mt-2 text-sm text-muted" }, "Önerilen satış fiyatı"), priceEl,
      h("div", { class: "mt-5 border-t border-line pt-4" }, h("p", { class: "text-sm text-muted" }, "Eline geçecek net"), netEl, profitEl),
      h("div", { class: "mt-5 border-t border-line pt-4" }, h("p", { class: "mb-2.5 text-sm font-semibold text-ink" }, "Fiyatın nelerden oluştuğu"), bar, legend),
      addBtn, addNote,
      h("p", { class: "mt-4 rounded-xl bg-wine-soft p-3 text-[13px] leading-relaxed text-ink" }, h("b", {}, "Bu bir tahmindir. "), "Fiyatınızı belirlerken benzer ürünlerin satış fiyatlarına da bakın. KDV ve vergi bu hesaba dahil değildir; vergi durumunuz kişiye göre değişir.")));

  // Telefonda sonuç ekranın altındayken, fiyat sabit bir çubukta görünsün
  const stripPrice = h("b", { class: "font-display text-lg text-wine" });
  const strip = h("a", { href: "#h-result", hidden: true, class: "fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 flex min-h-12 items-center justify-between gap-3 rounded-full border border-wine/30 bg-white px-5 shadow-lg lg:hidden",
    onclick: (e) => { e.preventDefault(); document.getElementById("h-result")?.scrollIntoView({ behavior: "smooth", block: "start" }); } },
    h("span", { class: "text-sm font-semibold text-ink" }, "Önerilen fiyat"), h("span", { class: "flex items-center gap-1" }, stripPrice, icon("chevron-down", 18)));

  let last = null;
  function update() {
    const values = { material: num(inp("material").value), hours: num(inp("hours").value), rate: num(inp("rate").value), pack: num(inp("pack").value), margin: num(inp("margin").value), card: card.checked };
    try { localStorage.setItem(STORE, JSON.stringify({ name: inp("name").value, material: inp("material").value, hours: inp("hours").value, rate: inp("rate").value, pack: inp("pack").value, margin: inp("margin").value, card: card.checked })); } catch { /* yoksay */ }
    const r = calculate(values);
    last = r;
    filled.hidden = !r; hint.hidden = !!r;
    if (!r) return;
    const name = inp("name").value.trim();
    titleEl.textContent = name ? `Hesap: ${name}` : "Hesabınız";
    priceEl.textContent = formatPrice(r.price);
    stripPrice.textContent = formatPrice(r.price);
    netEl.textContent = formatPrice(r.net);
    profitEl.textContent = r.profit >= 0
      ? `Maliyetiniz ${formatPrice(r.cost)}; bunun üstünde ${formatPrice(r.profit)} kalır.`
      : `Maliyetiniz ${formatPrice(r.cost)}; bu fiyatta ${formatPrice(-r.profit)} açık kalır.`;
    const parts = { material: values.material, labor: r.labor, pack: values.pack, fee: r.fee, profit: Math.max(0, r.profit) };
    const total = Object.values(parts).reduce((a, b) => a + b, 0) || 1;
    bar.setAttribute("aria-label", "Fiyat dağılımı: " + SEG.map(([k, l]) => `${l} ${formatPrice(parts[k])}`).join(", "));
    bar.replaceChildren(...SEG.filter(([k]) => parts[k] > 0).map(([k, , bg]) => { const s = h("div", { class: `${bg} h-full` }); s.style.width = `${(parts[k] / total) * 100}%`; return s; }));
    legend.replaceChildren(...SEG.filter(([k]) => k !== "fee" || values.card).map(([k, label, bg]) => h("li", { class: "flex items-center gap-2.5 text-sm" },
      h("span", { class: `h-3 w-3 shrink-0 rounded-sm ${bg}`, "aria-hidden": "true" }),
      h("span", { class: "flex-1 text-ink" }, k === "fee" ? `${label} (%${PCT})` : label),
      h("span", { class: "tabular-nums font-semibold text-ink" }, k === "labor" ? formatPrice(r.labor) : formatPrice(parts[k])),
      h("span", { class: "w-10 text-right text-xs tabular-nums text-muted" }, `%${Math.round((parts[k] / total) * 100)}`))));
    addNote.textContent = `Ürün eklerken Fiyat adımına ${formatPrice(r.price)} yazabilirsiniz.`;
  }
  root.addEventListener("input", update);
  card.addEventListener("change", update);

  const form = h("form", { class: "space-y-5 rounded-2xl border border-line bg-white p-4 sm:p-6", novalidate: true, onsubmit: (e) => e.preventDefault() },
    f.name, f.material,
    h("div", {}, h("div", { class: "grid grid-cols-2 gap-3" }, f.hours, f.rate),
      h("p", { class: "mt-1 text-[13px] leading-snug text-muted" }, "Bir ürün için toplam saat (yarım saat: 0,5) ve bu işin bir saatine kaç lira istediğiniz. Boş bırakırsanız emek hesaba girmez.")),
    f.pack, f.margin,
    h("label", { for: "h-card", class: "flex cursor-pointer items-start gap-3 rounded-xl bg-surface p-3.5" }, card,
      h("span", { class: "text-[15px] leading-snug text-ink" }, h("b", {}, `Kartla (online) satacağım: komisyon %${PCT} düşsün`),
        h("span", { class: "mt-0.5 block text-[13px] text-muted" }, "Elden teslim edip parayı elden alırsanız komisyon yoktur; kutuyu kaldırın."))));

  root.append(h("div", { class: "tw-scope mx-auto w-full max-w-5xl pb-4" },
    h("header", { class: "mb-5 max-w-2xl" },
      h("h1", { class: "font-display text-[1.75rem] font-semibold leading-tight text-wine sm:text-4xl" }, "Fiyat hesaplayıcı"),
      h("p", { class: "mt-2 text-base leading-relaxed text-muted" }, "Ürününüzün gerçek maliyetini ve emeğinizi hesaba katan bir satış fiyatı bulun. Rakamlar telefonunuzda kalır, kimseyle paylaşılmaz."),
      h("a", { href: "#/yazilar/el-isi-urun-fiyati-nasil-hesaplanir", class: "mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-wine" }, "Hesap nasıl yapılıyor?", icon("chevron-right", 16))),
    h("div", { class: "space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8 lg:space-y-0" },
      form,
      h("div", { class: "lg:sticky lg:top-36" }, hint, filled)),
    strip));

  // Sonuç kartı ekranda değilken çubuğu göster
  const syncStrip = () => {
    if (!last) { strip.hidden = true; return; }
    const r = filled.getBoundingClientRect();
    strip.hidden = r.top < innerHeight * 0.85 && r.bottom > 80;
  };
  addEventListener("scroll", syncStrip, { passive: true });
  addEventListener("resize", syncStrip);
  root.addEventListener("input", () => requestAnimationFrame(syncStrip));
  update(); syncStrip();
  return () => {
    removeEventListener("scroll", syncStrip); removeEventListener("resize", syncStrip);
    document.title = prevTitle;
    if (createdMeta) meta.remove(); else if (prevDesc != null) meta.setAttribute("content", prevDesc);
  };
}
