// Mağaza — satıcının herkese açık sayfası: tanıtım, puan, takipçi, satış sayısı, ürünleri ve yorumları.
import { h, loading, emptyState, toast, icon, withIcon, monthsSince, safeImageUrl } from "../ui.js";
import { state } from "../store.js";
import { sellerStore, sellerReviews, setFollow } from "../api.js";
import { productGrid, breadcrumb } from "../components.js";
import { requireAuth } from "../router.js";
import { reportLink } from "../report.js";

export const starsText = (rating) => {
  const r = Math.min(5, Math.floor((Number(rating) || 0) + 0.25)); // 4,5 → 4 yıldız (abartma), 4,8 → 5
  return h("span", { class: "stars", "aria-label": `5 üzerinden ${rating}` }, "★".repeat(r), h("span", { class: "off" }, "★".repeat(5 - r)));
};

export default async function render(root, { params: [id] }) {
  root.append(loading());
  const store = await sellerStore(id).catch((e) => { console.error("[Mağaza]", e); return null; });
  root.replaceChildren();
  if (!store) {
    root.append(h("div", { class: "card" }, emptyState("user", "Mağaza bulunamadı", "Bu satıcı hesabını kapatmış olabilir.", h("a", { class: "btn btn-primary", href: "#/urunler" }, "Ürünlere bak"))));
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
    followBtn.className = `inline-flex w-full items-center justify-center gap-1.5 min-h-[44px] rounded-full border border-wine text-sm font-semibold transition-colors ${following ? "bg-wine-soft text-wine" : "bg-wine text-white"}`;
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
      toast(following ? `${name} takip ediliyor. Yeni ürünleri ana sayfanızda öne çıkar.` : "Takip bırakıldı.");
      paintFollow();
    } catch (e) { toast(e.message || "Yapılamadı."); }
    followBtn.disabled = false;
  };
  paintFollow();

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

  async function drawBody() {
    if (tab === "urunler") {
      body.replaceChildren(store.products.length ? productGrid(store.products) : h("div", { class: "card" },
        emptyState("bag", "Şu an satışta ürün yok", mine ? "İlk ürününüzü ekleyin." : "Takip ederseniz yeni ürünleri kaçırmazsınız.",
          mine ? h("a", { class: "btn btn-primary", href: "#/sat" }, "Ürün ekle") : null)));
      return;
    }
    body.replaceChildren(loading());
    const reviews = await sellerReviews(id).catch(() => []);
    body.replaceChildren(reviews.length ? h("div", { class: "rounded-2xl border border-line bg-white divide-y divide-line" }, reviews.map((r) => h("article", { class: "p-4 space-y-1" },
      h("div", { class: "flex flex-wrap items-center gap-x-3 gap-y-0.5" }, starsText(r.rating), h("strong", { class: "text-sm text-ink" }, r.reviewer_name),
        h("span", { class: "text-xs text-muted" }, new Date(r.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }))),
      r.product_title ? h("div", { class: "text-xs text-muted" }, r.product_title) : null,
      r.comment ? h("p", { class: "text-sm text-ink/90 leading-relaxed m-0 break-words" }, r.comment) : null)))
      : h("div", { class: "card" }, emptyState("award", "Henüz yorum yok", "Teslim alınan siparişlerden sonra alıcılar puan verebilir.")));
  }

  const initial = name[0].toLocaleUpperCase("tr-TR");
  root.append(h("div", { class: "tw-scope max-w-5xl mx-auto w-full pb-6" },
    h("div", { class: "hidden md:block px-6 pt-6" }, breadcrumb(["Ana sayfa", "#/"], ["Mağazalar", "#/urunler"], [name])),
    h("section", { class: "md:mt-4 md:mx-6 md:rounded-2xl overflow-hidden border-b md:border border-line bg-white" },
      h("div", { class: "h-20 md:h-28 bg-gradient-to-br from-wine to-[#A34B67]" }),
      h("div", { class: "px-4 pb-4" },
        h("div", { class: "flex items-end justify-between gap-3 -mt-10" },
          h("span", { class: "w-20 h-20 rounded-full border-4 border-white bg-wine-soft text-wine text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-sm [&_img]:w-full [&_img]:h-full [&_img]:object-cover" },
            safeImageUrl(p.avatar_url) ? h("img", { src: safeImageUrl(p.avatar_url), alt: "" }) : initial),
          h("div", { class: "pb-1 w-40" }, mine ? h("a", { class: "inline-flex w-full items-center justify-center min-h-[44px] rounded-full border border-wine text-wine text-sm font-semibold", href: "#/profil" }, "Profilime git") : followBtn)),
        h("h1", { class: "mt-2 font-display text-2xl font-semibold text-ink break-words" }, name),
        h("div", { class: "mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted" },
          s.rating ? h("span", { class: "inline-flex items-center gap-1" }, starsText(s.rating), ` ${String(s.rating).replace(".", ",")} (${s.review_count} yorum)`) : h("span", {}, "Henüz puan yok"),
          h("span", {}, months > 0 ? `${months} aydır Femoria'da` : "Femoria'ya yeni katıldı"),
          p.email_verified || p.phone_verified ? h("span", { class: "inline-flex items-center gap-1 text-[#275633] font-medium" }, icon("shield-check", 14), "Doğrulanmış") : null,
          p.payout_ready ? h("span", { class: "inline-flex items-center gap-1 text-wine font-medium" }, icon("lock", 14), "Güvenli ödeme") : null),
        p.bio ? h("p", { class: "mt-3 text-[15px] text-ink/90 leading-relaxed break-words m-0" }, p.bio)
          : mine ? h("a", { class: "mt-3 inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-wine", href: "#/ayarlar?bolum=magaza" }, ...withIcon("pencil", "Mağaza tanıtımı ekleyin (Ayşe Abla yardım eder)")) : null,
        h("div", { class: "mt-3 flex divide-x divide-line rounded-xl bg-surface border border-line" },
          stat(followersEl, "takipçi"), stat(h("span", {}, s.sold || 0), "satış"), stat(h("span", {}, s.active || 0), "ürün")),
        mine ? null : h("div", { class: "mt-2 flex justify-center" }, reportLink({ reportedId: id, label: "Mağazayı şikâyet et", next: `/magaza/${id}` })))),
    h("div", { class: "px-4 md:px-6 mt-1" }, tabs, body)));
  drawTabs();
  drawBody();
}
