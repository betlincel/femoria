// Mağaza — satıcının herkese açık sayfası: tanıtım, puan, takipçi, satış sayısı, ürünleri ve yorumları.
import { h, loading, emptyState, toast, icon, withIcon, monthsSince, safeImageUrl } from "../ui.js";
import { state } from "../store.js";
import { sellerStore, sellerReviews, setFollow, track } from "../api.js";
import { productGrid, breadcrumb, emptyBlock, PILL_PRIMARY, PILL_SECONDARY } from "../components.js";
import { requireAuth } from "../router.js";
import { reportLink } from "../report.js";
import { shelf, sellerSoldCounts } from "../discover.js";

export const starsText = (rating) => {
  const r = Math.min(5, Math.floor((Number(rating) || 0) + 0.25)); // 4,5 → 4 yıldız (abartma), 4,8 → 5
  return h("span", { class: "stars", "aria-label": `5 üzerinden ${rating}` }, "★".repeat(r), h("span", { class: "off" }, "★".repeat(5 - r)));
};

export default async function render(root, { params: [id] }) {
  root.append(loading());
  const store = await sellerStore(id).catch((e) => { console.error("[Mağaza]", e); return null; });
  root.replaceChildren();
  if (!store) {
    root.append(h("div", { class: "card" }, emptyBlock("user", "Bu mağazaya ulaşamadık", "Satıcı hesabını kapatmış ya da bağlantınız kopmuş olabilir.", h("div", { class: "flex flex-col gap-2" }, h("button", { class: PILL_PRIMARY, onclick: () => { root.replaceChildren(); render(root, { params: [id] }); } }, "Yeniden dene"), h("a", { class: PILL_SECONDARY, href: "#/urunler" }, "Ürünlere göz atın")))));
    return;
  }
  const { profile: p, stats: s } = store;
  const mine = state.user?.id === id;
  const name = p.full_name || "Komşu";
  const months = monthsSince(p.created_at);
  let following = !!s.following;
  let followers = Number(s.followers) || 0;

  const followBtn = h("button", { type: "button" });
  const followersEl = h("span");
  const paintFollow = () => {
    followBtn.replaceChildren(...withIcon(following ? "check" : "plus", following ? "Takip ediliyor" : "Takip et"));
    followBtn.className = `inline-flex w-full items-center justify-center gap-1.5 min-h-[44px] rounded-full border border-wine text-sm font-semibold transition-all active:scale-[0.97] ${following ? "bg-wine-soft text-wine" : "bg-wine text-white"}`;
    followBtn.setAttribute("aria-pressed", String(following));
    followersEl.textContent = followers;
  };
  followBtn.onclick = async () => {
    if (!requireAuth(`/magaza/${id}`)) return;
    followBtn.disabled = true;
    try {
      await setFollow(id, !following);
      following = !following;
      followers += following ? 1 : -1;
      toast(following ? `${name} takip ediliyor. Yeni ürünleri ana sayfanızda öne çıkar.` : "Takipten çıktınız.");
      paintFollow();
    } catch (e) { toast(e.message || "Şu an yapılamadı. Birazdan yeniden deneyin."); }
    followBtn.disabled = false;
  };
  paintFollow();

  // Paylaş: /m/<id> sunucu sayfası WhatsApp / Facebook önizlemesini (mağaza adı, tanıtım) üretir ve tarayıcıyı #/magaza/<id>'ye yollar
  const shareStore = async () => {
    const url = `${location.origin}/m/${id}`;
    try {
      if (navigator.share) { await navigator.share({ title: `${name} · Femoria`, text: `Femoria'da ${name} mağazasındaki el emeği ürünlere bak`, url }); track("store_shared", { how: "native" }); return; }
      await navigator.clipboard.writeText(url);
      toast("Bağlantı kopyalandı.");
      track("store_shared", { how: "copy" });
    } catch (e) { if (e?.name !== "AbortError") toast("Paylaşılamadı. Adres çubuğundaki bağlantıyı kopyalayabilirsiniz."); }
  };

  const stat = (value, label) => h("div", { class: "flex-1 min-w-0 py-2.5 text-center" }, h("div", { class: "text-lg font-bold text-ink tabular-nums leading-tight" }, value), h("div", { class: "text-xs text-muted" }, label));
  const tabs = h("div", { class: "grid grid-cols-2 border-b border-line", role: "tablist" });
  const body = h("div", { class: "pt-4" });
  let tab = "urunler";
  const drawTabs = () => tabs.replaceChildren(...[["urunler", `Ürünler (${store.products.length})`], ["yorumlar", `Yorumlar (${s.review_count || 0})`]].map(([k, l]) =>
    h("button", {
      type: "button", role: "tab", "aria-selected": String(tab === k),
      class: `min-h-[48px] text-sm font-semibold border-b-2 transition-colors ${tab === k ? "border-wine text-wine" : "border-transparent text-muted"}`,
      onclick: () => { tab = k; drawTabs(); drawBody(); },
    }, l)));

  // Satış adetleri (arka planda gelir; migration yoksa boş kalır, "çok satan" seçeneği görünmez)
  let sold = {}, sortKey = "yeni", stopTop = () => {}, gone = false;
  sellerSoldCounts(id).then((m) => { sold = m; if (!gone && tab === "urunler") drawBody(); });
  const SORTS = [["yeni", "Yeni"], ["ucuz", "En ucuz"], ["satan", "Çok satan"]];
  const sortedProducts = () => {
    const list = [...store.products];
    const t = (p) => new Date(p.published_at || p.created_at || 0).getTime();
    if (sortKey === "ucuz") list.sort((a, b) => Number(a.price) - Number(b.price) || t(b) - t(a));
    else if (sortKey === "satan") list.sort((a, b) => (sold[b.id] || 0) - (sold[a.id] || 0) || t(b) - t(a));
    else list.sort((a, b) => t(b) - t(a));
    return list;
  };

  async function drawBody() {
    stopTop();
    if (tab === "urunler") {
      if (!store.products.length) {
        body.replaceChildren(h("div", { class: "card" },
          emptyBlock("bag", "Tezgâh şu an boş", mine ? "İlk ürününüzü ekleyerek başlayın." : "Takip ederseniz yeni ürünleri kaçırmazsınız.",
            mine ? h("a", { class: PILL_PRIMARY, href: "#/sat" }, "Ürün ekle") : null)));
        return;
      }
      const hasSold = store.products.some((p) => (sold[p.id] || 0) > 0);
      const sorts = SORTS.filter(([k]) => k !== "satan" || hasSold);
      if (!sorts.some(([k]) => k === sortKey)) sortKey = "yeni";
      // Öne çıkanlar: gerçekten satılmış en çok satan 3 ürün (4 ve daha çok ürün varsa; azsa liste zaten kısa)
      const top = store.products.length >= 4 ? [...store.products].filter((p) => (sold[p.id] || 0) > 0).sort((a, b) => sold[b.id] - sold[a.id]).slice(0, 3) : [];
      const topShelf = shelf("Bu mağazadan öne çıkanlar", top, { sub: "En çok satan ürünler" });
      stopTop = topShelf.stop;
      body.replaceChildren(
        ...(topShelf.el ? [h("div", { class: "mb-6" }, topShelf.el)] : []),
        store.products.length > 1 ? h("div", { class: "flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-3", role: "group", "aria-label": "Sıralama" },
          h("span", { class: "shrink-0 text-sm text-muted" }, "Sırala:"),
          sorts.map(([k, l]) => h("button", { type: "button", "aria-pressed": String(sortKey === k),
            class: `shrink-0 px-4 min-h-[44px] rounded-full border text-sm font-medium whitespace-nowrap transition-colors active:scale-95 ${sortKey === k ? "bg-wine border-wine text-white" : "bg-white border-line text-ink hover:border-wine"}`,
            onclick: () => { sortKey = k; drawBody(); } }, l))) : null,
        productGrid(sortedProducts()));
      return;
    }
    body.replaceChildren(loading());
    const reviews = await sellerReviews(id).catch(() => []);
    body.replaceChildren(reviews.length ? h("div", { class: "rounded-2xl border border-line bg-white divide-y divide-line" }, reviews.map((r) => h("article", { class: "p-4 space-y-1" },
      h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-0.5" }, starsText(r.rating), h("strong", { class: "text-sm text-ink" }, r.reviewer_name),
        h("span", { class: "text-xs text-muted" }, new Date(r.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }))),
      r.product_title ? h("div", { class: "text-xs text-muted" }, r.product_title) : null,
      r.comment ? h("p", { class: "text-sm text-ink/90 leading-relaxed m-0 break-words" }, r.comment) : null)))
      : h("div", { class: "card" }, emptyBlock("award", "Henüz yorum yok", "Alıcılar, siparişlerini teslim aldıktan sonra puan verebilir.")));
  }

  const initial = name[0].toLocaleUpperCase("tr-TR");
  root.append(h("div", { class: "tw-scope max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[144px] md:pb-8" },
    h("div", { class: "hidden md:block" }, breadcrumb(["Ana sayfa", "#/"], ["Mağazalar", "#/urunler"], [name])),
    h("section", { class: "mt-2 md:mt-4 rounded-2xl overflow-hidden border border-line bg-white" },
      h("div", { class: "h-20 md:h-28 bg-gradient-to-br from-wine to-[#A34B67]" }),
      h("div", { class: "px-4 pb-4" },
        h("div", { class: "flex items-end justify-between gap-3 -mt-10" },
          h("span", { class: "w-20 h-20 rounded-full border-4 border-white bg-wine-soft text-wine text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-sm [&_img]:w-full [&_img]:h-full [&_img]:object-cover" },
            safeImageUrl(p.avatar_url) ? h("img", { src: safeImageUrl(p.avatar_url), alt: "" }) : initial),
          h("div", { class: "pb-1 flex items-center gap-2" },
            h("button", { type: "button", "aria-label": "Mağazayı paylaş", title: "Paylaş", onclick: shareStore, class: "inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-full border border-line bg-white text-ink hover:border-wine hover:text-wine transition-colors" }, icon("share", 18)),
            h("div", { class: "w-36" }, mine ? h("a", { class: "inline-flex w-full items-center justify-center min-h-[44px] rounded-full border border-wine text-wine text-sm font-semibold", href: "#/profil" }, "Profilime git") : followBtn))),
        h("h1", { class: "mt-2 font-display text-2xl font-semibold text-ink break-words" }, name),
        h("div", { class: "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted" },
          s.rating ? h("span", { class: "inline-flex items-center gap-1" }, starsText(s.rating), ` ${String(s.rating).replace(".", ",")} (${s.review_count} yorum)`) : h("span", {}, "Henüz puanı yok"),
          h("span", {}, months > 0 ? `${months} aydır Femoria'da` : "Femoria'ya yeni katıldı"),
          p.email_verified || p.phone_verified ? h("span", { class: "inline-flex items-center gap-1 text-[#275633] font-medium" }, icon("shield-check", 14), "Doğrulanmış") : null,
          p.payout_ready ? h("span", { class: "inline-flex items-center gap-1 text-wine font-medium" }, icon("lock", 14), "Güvenli ödeme") : null),
        p.bio ? h("p", { class: "mt-3 text-[15px] text-ink/90 leading-relaxed break-words m-0" }, p.bio)
          : mine ? h("a", { class: "mt-3 inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-wine", href: "#/ayarlar?bolum=magaza" }, ...withIcon("pencil", "Mağazanıza kısa bir tanıtım yazın (Ayşe Abla yardımcı olur)")) : null,
        h("div", { class: "mt-3 flex divide-x divide-line rounded-xl bg-surface border border-line" },
          stat(followersEl, "takipçi"), stat(h("span", {}, s.sold || 0), "satış"), stat(h("span", {}, s.active || 0), "ürün")),
        mine ? null : h("div", { class: "mt-2 flex justify-center" }, reportLink({ reportedId: id, label: "Mağazayı şikâyet et", next: `/magaza/${id}` })))),
    h("div", { class: "px-4 md:px-0 mt-1" }, tabs, body)));
  drawTabs();
  drawBody();
  return () => { gone = true; stopTop(); };
}
