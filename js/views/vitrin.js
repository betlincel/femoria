// Vitrin (Ana sayfa) — büyük giriş, yuvarlak kategori şeridi, öne çıkanlar, iki afiş, güven şeridi,
// sana özel bölümler, kategori kartları, satıcı bandı ve mahalleden ürün galerisi.
import { h, emptyState, icon } from "../ui.js";
import { state } from "../store.js";
import {
  latestProducts, followedProducts, recentProducts, recommendedProducts, getCategories, categoryTree, listProducts, photoUrl,
} from "../api.js";
import { productRow } from "../components.js";
import { recentIds } from "../recent.js";
import { listFavoriteProducts } from "../favorites.js";
import { categoryBadge, categoryArtSvg, categoryColors, allBadge } from "../category-art.js";
import { groupSlugOf } from "../categories-data.js";

const benefit = (ico, title, text, color) => h("div", { class: "hm-benefit" },
  h("span", { class: "hm-benefit-ico", "aria-hidden": "true", style: { background: color } }, icon(ico, 24)),
  h("div", {}, h("strong", {}, title), h("span", {}, text)));

// Bölüm başlığı: küçük pembe etiket + serif başlık + sağda "Tümünü gör"
function sectionHead({ eyebrow, title, href, linkLabel = "Tümünü gör", actions }) {
  return h("div", { class: "hm-head" },
    h("div", {}, eyebrow ? h("small", { class: "hm-eyebrow" }, eyebrow) : null, h("h2", {}, title)),
    h("div", { class: "hm-head-actions" }, href ? h("a", { class: "hm-all", href }, linkLabel) : null, actions || null));
}

// Fotoğraf yoksa: kategorinin renkli çizimi (büyük)
const bigArt = (slug) => h("span", { class: "hm-bigart", "aria-hidden": "true", html: categoryArtSvg(slug) });
// Giriş görseli fotoğrafsızken: üst üste binen renkli kategori yuvarlakları
const heroCluster = () => h("div", { class: "hm-cluster", "aria-hidden": "true" },
  h("span", { class: "hm-blob hm-blob-1" }), h("span", { class: "hm-blob hm-blob-2" }),
  h("span", { class: "hm-chip hm-chip-1" }, h("i"), "Ev yapımı"), h("span", { class: "hm-chip hm-chip-2" }, h("i"), "Güvenli ödeme"), h("span", { class: "hm-chip hm-chip-3" }, h("i"), "Mahalleden"),
  ...[["yemek", 150], ["orgu", 120], ["hediyelik", 130], ["taki", 100], ["bahce", 96]].map(([s, z], i) => categoryBadge(s, { size: z, cls: `hm-cl-${i + 1}` })));

export default async function render(root) {
  const stops = [];
  const slot = () => h("div");
  const trendingSlot = slot(), personalSlot = slot(), recentSlot = slot(), followedSlot = slot(), newSlot = slot();
  const styleSlot = slot(), gallerySlot = slot(), circlesSlot = slot(), extras = h("div", { class: "stack" });
  const heroArt = h("div", { class: "hm-hero-art" }, heroCluster());
  const bannerArt = h("div", { class: "hm-banner-art" }, bigArt("yemek"));

  const hero = h("section", { class: "hm-hero", "aria-labelledby": "hm-title" },
    h("div", { class: "hm-hero-copy" },
      h("small", { class: "hm-eyebrow" }, "Mahallenin el emeği pazarı"),
      h("h1", { id: "hm-title" }, "Elinden çıkan,", h("br"), "evine ", h("span", { class: "script" }, "yakışan"), h("span", { class: "hm-heart", "aria-hidden": "true" }, " ♡")),
      h("p", {}, "Kadın üreticilerin el emeği ürünlerini mahallenden keşfet. Fotoğrafını çek, sesle anlat; Ayşe Abla ilanı yazsın."),
      h("div", { class: "hm-hero-btns" },
        h("a", { class: "btn hm-cta hm-cta-solid", href: "#/urunler", "data-highlight": "bir-sey-sat" }, "Alışverişe başla", icon("arrow-right", 18)),
        h("button", { type: "button", class: "hm-link", onclick: () => document.getElementById("nasil")?.scrollIntoView({ behavior: "smooth", block: "start" }) }, "Nasıl çalışır?")),
      h("div", { class: "hm-proof" },
        h("span", { class: "hm-proof-dot", "aria-hidden": "true" }),
        h("span", {}, h("strong", {}, "Güvenli ödeme"), h("small", {}, "Para, teslimi onaylayana kadar emanette")))),
    heroArt,
    h("span", { class: "hm-hero-script", "aria-hidden": "true" }, "Emek", h("br"), "Güven", h("br"), "Mahalle ♡"));

  root.append(
    hero,
    circlesSlot,
    extras,
    trendingSlot,

    h("div", { class: "hm-banners" },
      h("a", { class: "hm-banner hm-banner-blush", href: "#/urunler?kategori=yemek" },
        h("div", { class: "hm-banner-copy" },
          h("small", { class: "hm-eyebrow" }, "Ev yapımı lezzetler"),
          h("h3", {}, "Komşunun elinden", h("br"), "sofralara"),
          h("p", {}, "Tarhana, erişte, reçel, salça… Kadın üreticilerden."),
          h("span", { class: "btn hm-cta hm-cta-white hm-cta-sm" }, "Yemeklere bak", icon("arrow-right", 16))),
        bannerArt),
      h("a", { class: "hm-banner hm-banner-taupe", href: "#/sat", "data-highlight": "bir-sey-sat" },
        h("div", { class: "hm-banner-copy" },
          h("p", { class: "hm-banner-lead" }, "Ücretsiz ilan"),
          h("h3", { class: "hm-big" }, "Emeğin", h("br"), "kazandırsın"),
          h("p", {}, "Elinle yaptığını sat; ilanı Ayşe Abla yazsın."),
          h("span", { class: "btn hm-cta hm-cta-solid hm-cta-sm" }, "Ürün sat", icon("arrow-right", 16))),
        h("span", { class: "hm-banner-badge", "aria-hidden": "true" }, icon("camera", 64)))),

    h("div", { class: "hm-benefits" },
      benefit("shield-check", "Güvenli ödeme", "Para, teslim onayına kadar emanette", "linear-gradient(145deg,#41B0FF,#6C5CE7)"),
      benefit("truck", "Kargo veya elden teslim", "Siz seçersiniz", "linear-gradient(145deg,#FFB43C,#FF7A3D)"),
      benefit("repeat", "Kolay iptal ve iade", "Kargodan önce ücretsiz iptal", "linear-gradient(145deg,#34E0C8,#00A8A0)"),
      benefit("message", "Ayşe Abla yanınızda", "Takıldığınız her an yol gösterir", "linear-gradient(145deg,#FF74B4,#E8336D)")),

    personalSlot,
    recentSlot,
    followedSlot,
    newSlot,
    styleSlot,

    h("section", { class: "hm-steps", id: "nasil", "aria-labelledby": "how-t" },
      sectionHead({ eyebrow: "Satıcı olmak kolay", title: "3 adımda satışa çık", href: "#/rehber#satmak", linkLabel: "Rehberi aç" }),
      h("ol", { class: "hm-step-list" }, [
        ["camera", "Fotoğrafını çek", "Pencere kenarında çek; ışığını biz düzeltelim."],
        ["mic", "Sesle anlat", "Konuş, Ayşe Abla yazsın; fiyat önerisini de söylesin."],
        ["bag", "Satışa çıkar", "Alıcılar sana yazar; anlaşınca sipariş kartı oluşur."],
      ].map(([ico, t, d], n) => h("li", { class: "hm-step" }, h("span", { class: "hm-step-num" }, String(n + 1).padStart(2, "0")), h("span", { class: "hm-step-ico", "aria-hidden": "true" }, icon(ico, 26)), h("strong", {}, t), h("span", {}, d))))),

    h("section", { class: "hm-sell" },
      h("div", { class: "hm-sell-copy" },
        h("small", { class: "hm-eyebrow" }, "Satıcı olun"),
        h("h2", {}, "Elinde bir hüner mi var?"),
        h("p", {}, "Fotoğrafını çek, Ayşe Abla ilanı yazsın; alıcılar sana ulaşsın. İlan vermek ücretsiz."),
        h("a", { class: "btn hm-cta", href: "#/sat" }, icon("camera", 18), "Hemen ürün sat")),
      h("span", { class: "hm-sell-script", "aria-hidden": "true" }, "Emeğin", h("br"), "değer görsün ♡")),

    gallerySlot,

    h("a", { class: "hm-guide", href: "#/rehber", "data-highlight": "rehber" },
      h("span", { class: "hm-benefit-ico", "aria-hidden": "true" }, icon("book", 24)),
      h("div", {}, h("strong", {}, "Femoria'yı nasıl kullanırım?"), h("span", {}, "Adım adım rehber: katılma, satma, bulma, mesajlaşma.")),
      icon("chevron-right")),
  );

  // ---------- Kategoriler: yuvarlak şerit + "Kategoriye göre alışveriş" kartları ----------
  let groups = [];
  const photoOf = {};
  const paintCats = () => {
    if (!groups.length) return;
    circlesSlot.replaceChildren(h("div", { class: "hm-circles", role: "list" },
      groups.map((g) => h("a", { class: "hm-circle", role: "listitem", href: `#/urunler?kategori=${g.slug}` },
        categoryBadge(g.slug, { size: 76 }), h("span", {}, g.name))),
      h("a", { class: "hm-circle hm-circle-all", role: "listitem", href: "#/urunler" }, allBadge(76), h("span", {}, "Tümü"))));
    const featured = ["yemek", "orgu", "taki", "ev-susu"].map((s) => groups.find((g) => g.slug === s)).filter(Boolean);
    const cards = (featured.length === 4 ? featured : groups.slice(0, 4));
    styleSlot.replaceChildren(h("section", { class: "hm-section" },
      sectionHead({ eyebrow: "Kategoriye göre alışveriş", title: "Tarzını bul", href: "#/urunler" }),
      h("div", { class: "hm-style-grid", role: "list" }, cards.map((g) => {
        const ph = photoOf[g.slug];
        return h("a", { class: "hm-style", role: "listitem", href: `#/urunler?kategori=${g.slug}` },
          h("span", { class: `hm-style-img ${ph ? "has-photo" : ""}`, style: ph ? { backgroundImage: `url("${ph}")` } : { background: `linear-gradient(150deg, ${categoryColors(g.slug)[0]}, ${categoryColors(g.slug)[1]})` } }, ph ? null : bigArt(g.slug)),
          h("span", { class: "hm-style-cap" }, h("strong", {}, g.name), h("small", {}, "Keşfet →")));
      }))));
  };
  getCategories().then((list) => { groups = categoryTree(list).filter((g) => g.slug !== "diger"); paintCats(); }).catch(() => {});

  // Ürün fotoğraflarından kategori görselleri, giriş görseli ve galeri
  const seenPhotos = new Map(); // ürün kimliği → { url, id, group, title }
  const learnPhotos = (rows) => {
    for (const p of rows || []) {
      const url = photoUrl(p.photos?.[0]);
      if (!url || seenPhotos.has(p.id)) continue;
      seenPhotos.set(p.id, { url, id: p.id, title: p.title, group: groupSlugOf(p.category) });
      const g = groupSlugOf(p.category);
      if (g && !photoOf[g]) photoOf[g] = url;
    }
    paintCats();
    paintHeroAndGallery();
  };
  function paintHeroAndGallery() {
    const list = [...seenPhotos.values()];
    if (!list.length) return;
    heroArt.replaceChildren(h("img", { class: "hm-hero-img", src: list[0].url, alt: "" }));
    hero.classList.add("has-photo");
    const yem = list.find((x) => x.group === "yemek");
    if (yem) bannerArt.replaceChildren(h("img", { class: "hm-banner-img", src: yem.url, alt: "" }));
    if (list.length >= 3) {
      gallerySlot.replaceChildren(h("section", { class: "hm-gallery" },
        h("small", { class: "hm-eyebrow hm-center" }, "Mahalleden"),
        h("h2", { class: "hm-center" }, "Bugün neler yapılmış?"),
        h("p", { class: "hm-center hm-sub" }, "Gerçek üreticiler, gerçek emek."),
        h("div", { class: "hm-gallery-grid" }, list.slice(0, 6).map((x) => h("a", { class: "hm-shot", href: `#/urun/${x.id}`, "aria-label": x.title }, h("img", { src: x.url, alt: "", loading: "lazy" }))))));
    }
  }

  const addRow = (slotEl, items, { eyebrow, title, href, label }) => {
    const row = productRow(items, label || title);
    stops.push(row.stop);
    slotEl.replaceChildren(h("section", { class: "hm-section" }, sectionHead({ eyebrow, title, href, actions: row.arrows }), row.rail));
    return row;
  };

  // ---------- Yeni gelenler + çok sevilenler ----------
  const [latest, topRows] = await Promise.all([
    latestProducts({ limit: 16 }).catch(() => []),
    listProducts({ sort: "satan", limit: 12 }).then((r) => r.rows.filter((p) => p.sold_count > 0)).catch(() => []),
  ]);
  learnPhotos(latest);
  const loved = topRows.length >= 3;
  if (latest.length) {
    if (loved) {
      addRow(trendingSlot, topRows, { eyebrow: "Şu an popüler", title: "En çok sevilenler", href: "#/urunler?sirala=satan", label: "En çok sevilenler" });
      addRow(newSlot, latest, { eyebrow: "Yeni", title: "Yeni gelenler", href: "#/urunler", label: "Yeni gelen ürünler" });
    } else {
      addRow(trendingSlot, latest, { eyebrow: "Yeni", title: "Yeni gelenler", href: "#/urunler", label: "Yeni gelen ürünler" });
    }
  } else {
    trendingSlot.replaceChildren(h("section", { class: "hm-section" },
      h("div", { class: "card" }, emptyState("bag", "Henüz ürün yok", "İlk ürünü siz koyun.", h("a", { class: "btn btn-primary", href: "#/sat" }, "İlk ürünü koy")))));
  }

  // ---------- Sana özel: gezdiklerin + beğendiklerine göre öneriler ----------
  const recentList = await recentProducts(recentIds()).catch(() => []);
  learnPhotos(recentList);
  if (recentList.length) addRow(recentSlot, recentList, { eyebrow: "Kaldığın yerden", title: "Önceden gezdiklerin", label: "Önceden gezdiklerin" });
  const favs = state.user ? await listFavoriteProducts().catch(() => []) : [];
  const forYou = await recommendedProducts({
    categories: [...recentList, ...favs].map((p) => p.category),
    exclude: recentList.map((p) => p.id), limit: 16,
  }).catch(() => []);
  learnPhotos(forYou);
  if (forYou.length) addRow(personalSlot, forYou, { eyebrow: "Senin için", title: "Sana özel ürünler", href: "#/urunler?sirala=onerilen", label: "Sana özel ürünler" });

  // Takip ettiğim satıcılardan yeni ürünler (yalnız takip eden kullanıcıya)
  const followed = await followedProducts().catch(() => []);
  if (followed.length) addRow(followedSlot, followed, { eyebrow: "Mağazalarından", title: "Takip ettiklerinden", label: "Takip ettiklerinden" });

  // Cinsiyet seçmemiş (eski) hesaplara bir kerelik hatırlatma
  if (state.user && state.profile && !state.profile.gender) {
    extras.append(h("a", { class: "hm-guide", href: "#/ayarlar?hitap=1" },
      h("span", { class: "hm-benefit-ico", "aria-hidden": "true" }, icon("user", 24)),
      h("div", {}, h("strong", {}, "Size nasıl hitap edelim?"), h("span", {}, "Cinsiyetinizi seçerseniz size \"Hanım\" ya da \"Bey\" diye hitap ederiz. Başkalarına gösterilmez.")),
      icon("chevron-right")));
  }

  return () => stops.forEach((s) => s && s());
}
