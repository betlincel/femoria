// Bildirimler — sipariş, mesaj, teklif ve fiyat haberlerinin sitedeki kutusu (e-posta kapalı olsa da burada görünür).
// Okundu işareti sunucuda tutulur (mark_notifications_read); rozet app.js'de yenilenir.
import { h, loading, emptyState, icon, toast, timeAgo, errorState } from "../ui.js";
import { state } from "../store.js";
import { listNotifications, markNotificationsRead } from "../api.js";
import { requireAuth, navigate } from "../router.js";

const PAGE = 30;
// Tür → simge (kategori adları ayarlar ekranıyla aynı)
const KIND_ICON = {
  yeni_siparis: "package", kargoda: "truck", odeme_onaylandi: "wallet", iptal: "alert", sorun: "flag", yonetici_sorun: "flag",
  kargo_hatirlatma: "truck", onay_hatirlatma: "check", teklif: "tag", ozel_teklif: "tag", mesaj: "message", fiyat_dustu: "heart",
  hos_geldin: "sparkles", odeme_hesabi: "shield-check", odeme_hatirlatma: "wallet", ilan: "megaphone", oneri: "sparkles", takip_urun: "users", degerlendirme_istegi: "star", yorum_yaniti: "message", davet_katildi: "users",
};
// Süzgeç çipleri: tür listesi (null = hepsi). Listede olmayan yeni türler yalnız "Hepsi"nde görünür.
const FILTERS = [
  ["hepsi", "Hepsi", null],
  ["siparis", "Siparişler", ["yeni_siparis", "kargoda", "odeme_onaylandi", "iptal", "sorun", "yonetici_sorun", "kargo_hatirlatma", "onay_hatirlatma", "odeme_hatirlatma", "odeme_hesabi", "ilan", "degerlendirme_istegi", "yorum_yaniti"]],
  ["mesaj", "Mesajlar", ["mesaj"]],
  ["firsat", "Fırsatlar", ["teklif", "ozel_teklif", "fiyat_dustu", "oneri", "takip_urun"]],
];
const EMPTY_TEXT = {
  siparis: ["Sipariş bildiriminiz yok", "Yeni sipariş, ödeme ve kargo haberleri burada görünür."],
  mesaj: ["Mesaj bildiriminiz yok", "Yeni mesajlarınız burada görünür."],
  firsat: ["Fırsat bildiriminiz yok", "Teklifler ve favorilerinizdeki fiyat düşüşleri burada görünür."],
};
const CAT_LABEL = { siparis: "sipariş, ödeme ve kargo", mesaj: "yeni mesaj", teklif: "teklif", fiyat: "fiyat düşüşü", oneri: "öneri ve bülten" };

// Yalnız site içi yol: "/urun/ID" gibi; "//", şema ve satır sonu içeren değerler reddedilir
const safeLink = (l) => (typeof l === "string" && /^\/[\w\-/?=&%.]*$/.test(l) && !l.startsWith("//") ? l : null);

function prefNote(query) {
  const ok = query.tercih === "kapandi";
  const what = CAT_LABEL[query.k];
  return h("div", { class: `mb-4 rounded-2xl border px-4 py-3 text-[15px] leading-snug ${ok ? "border-[#CFE5D4] bg-[#EFF5F0] text-[#275633]" : "border-line bg-white text-ink"}`, role: "status" },
    ok ? `Tamam, ${what ? `${what} ` : ""}e-postalarını kapattık.` : "Bu bağlantı geçerli değil ya da süresi dolmuş.",
    " ", h("a", { class: "font-semibold text-wine underline", href: "#/ayarlar?bolum=bildirim" }, "Bildirim tercihleri"));
}

export default async function render(root, { query = {} } = {}) {
  const note = query.tercih ? prefNote(query) : null;
  if (!state.user && note) { // e-postadaki "kapat" bağlantısından oturumsuz gelindi: önce sonucu göster
    root.append(h("div", { class: "tw-scope mx-auto w-full max-w-2xl px-4 pt-6 pb-[120px] md:pt-8" }, note,
      h("a", { class: "inline-flex min-h-12 items-center justify-center rounded-full bg-wine px-6 font-semibold text-white", href: "#/giris?next=%2Fbildirimler" }, "Giriş yap")));
    return;
  }
  if (!requireAuth("/bildirimler")) return;

  let items = [];
  let more = false;
  let filter = "hepsi";
  let loadSeq = 0;
  const kindsOf = () => FILTERS.find((f) => f[0] === filter)?.[2] || null;
  const list = h("ul", { class: "m-0 list-none divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white p-0" });
  const body = h("div", {}, loading());
  const readAll = h("button", { type: "button", class: "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-sm font-semibold text-wine hover:bg-wine-soft disabled:opacity-40", onclick: async () => {
    readAll.disabled = true;
    try { await markNotificationsRead(); items.forEach((n) => (n.read_at ||= new Date().toISOString())); draw(); window.dispatchEvent(new Event("femoria:notifs")); }
    catch (e) { toast(e?.message?.includes("sık") ? "Biraz sonra tekrar deneyin." : "İşaretlenemedi, tekrar deneyin."); }
    draw();
  } }, "Hepsini okundu yap");

  const chips = h("div", { class: "mb-4 grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2", role: "group", "aria-label": "Bildirim türü" });
  const drawChips = () => chips.replaceChildren(...FILTERS.map(([id, label]) =>
    h("button", { type: "button", "aria-pressed": String(filter === id),
      class: `inline-flex min-h-11 items-center justify-center rounded-full border px-1 text-[14px] font-semibold transition-colors sm:px-4 sm:text-[15px] ${filter === id ? "border-wine bg-wine text-white" : "border-line bg-white text-ink hover:border-wine hover:text-wine"}`,
      onclick: () => { if (filter !== id) { filter = id; drawChips(); load(); } } }, label)));
  drawChips();
  // Ekran okuyucu için: yeni bildirim gelince kısa duyuru (liste kendiliğinden güncellenir)
  const live = h("p", { class: "sr-only", role: "status", "aria-live": "polite" });

  root.append(h("div", { class: "tw-scope mx-auto w-full max-w-2xl px-4 pt-6 pb-[120px] md:pt-8 md:pb-10" },
    note,
    h("div", { class: "mb-3 flex min-h-11 items-center justify-between gap-2" },
      h("h1", { class: "font-display text-2xl font-semibold text-ink sm:text-3xl" }, "Bildirimler"), readAll),
    chips, live,
    body));

  function item(n) {
    const unread = !n.read_at;
    const link = safeLink(n.link);
    const inner = [
      h("span", { class: `grid h-10 w-10 shrink-0 place-items-center rounded-full ${unread ? "bg-wine text-white" : "bg-wine-soft text-wine"}` }, icon(KIND_ICON[n.kind] || "bell", 20)),
      h("span", { class: "min-w-0 flex-1" },
        h("span", { class: `block break-words text-[15px] leading-snug text-ink ${unread ? "font-bold" : "font-semibold"}` }, n.subject),
        h("span", { class: "mt-0.5 line-clamp-2 block break-words text-[13px] leading-snug text-muted" }, n.body),
        h("span", { class: "mt-1 block text-xs text-muted" }, timeAgo(n.created_at))),
      unread ? h("span", { class: "mt-1 h-2.5 w-2.5 shrink-0 self-start rounded-full bg-wine", role: "img", "aria-label": "Okunmadı" }) : null,
    ];
    const cls = "flex min-h-[64px] w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-wine-soft/60 active:bg-wine-soft";
    const open = async () => {
      if (unread) {
        n.read_at = new Date().toISOString();
        markNotificationsRead([n.id]).then(() => window.dispatchEvent(new Event("femoria:notifs"))).catch(() => {});
      }
      if (link) navigate(link);
      else draw();
    };
    return h("li", {}, h("button", { type: "button", class: cls, onclick: open }, ...inner));
  }

  function draw() {
    const unreadN = items.filter((n) => !n.read_at).length;
    readAll.hidden = !unreadN;
    readAll.disabled = false;
    if (!items.length) {
      const [t, d] = EMPTY_TEXT[filter] || ["Henüz bildiriminiz yok", "Siparişleriniz, mesajlarınız ve favorilerinizdeki fiyat değişiklikleri burada görünür."];
      body.replaceChildren(emptyState("bell", t, d));
      body.firstChild?.querySelector("h3")?.classList.add("font-display", "text-xl", "text-ink", "mb-1");
      body.firstChild?.querySelector("p")?.classList.add("text-sm", "text-muted", "mx-auto", "max-w-[34ch]");
      return;
    }
    list.replaceChildren(...items.map(item));
    const moreBtn = more ? h("button", { type: "button", class: "mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-line bg-white px-5 text-sm font-semibold text-ink hover:border-wine hover:text-wine", onclick: async (e) => {
      e.currentTarget.disabled = true;
      try {
        const mine = loadSeq;
        const next = await listNotifications({ limit: PAGE, before: items.at(-1).created_at, kinds: kindsOf() });
        if (mine !== loadSeq) return;
        const have = new Set(items.map((n) => n.id));
        items = items.concat(next.filter((n) => !have.has(n.id))); more = next.length === PAGE;
      } catch { toast("Eski bildirimler yüklenemedi."); }
      draw();
    } }, "Daha fazla") : null;
    body.replaceChildren(list, moreBtn || "");
  }

  async function load() {
    const mine = ++loadSeq;
    body.replaceChildren(loading());
    try {
      const got = await listNotifications({ limit: PAGE, kinds: kindsOf() });
      if (mine !== loadSeq) return; // aradaki süzgeç değişti: eski yanıt yok sayılır
      items = got; more = got.length === PAGE; draw();
    } catch { if (mine === loadSeq) body.replaceChildren(errorState("Bildirimleriniz şu an yüklenemedi.", load)); }
  }
  await load();

  // Canlı: yeni bildirim gelince liste (süzgece uyuyorsa) en üste eklenir; sayfadan çıkınca dinleme bırakılır
  const onNew = (e) => {
    const n = e.detail;
    if (!n?.id || items.some((x) => x.id === n.id)) return;
    const kinds = kindsOf();
    if (kinds && !kinds.includes(n.kind)) return;
    items = [{ read_at: null, ...n }, ...items];
    draw();
    live.textContent = `Yeni bildirim: ${n.subject}`;
  };
  window.addEventListener("femoria:notif-new", onNew);
  return () => window.removeEventListener("femoria:notif-new", onNew);
}
