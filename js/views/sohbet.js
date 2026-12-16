// Sohbet — tam ekran, WhatsApp kalitesinde: üstte kişi çubuğu ve ürün özeti, ortada baloncuklar,
// altta klavyeye uyumlu yazma alanı. Hazır cümle çipleri, sesli mesaj + yazıya çevirme, sipariş kartı ("Anlaştık"),
// telefon/IBAN kalkanı, güvenli buluşma önerisi, tek dokunuşla şikayet/engelle.
import { h, toast, sheet, ask, micButton, clockTime, formatPrice, shieldCheck, emptyState, loading, icon, withIcon, safeImageUrl } from "../ui.js";
import { paymentsEnabled } from "../config.js";
import { state } from "../store.js";
import {
  getConversation, sendMessage, sendVoiceMessage, voiceUrl, transcribeVoice, markRead, subscribeConversation,
  proposeOrder, agreeOrder, cancelOrder, markDelivered, blockUser, reportUser, photoUrl, track, DELIVERY_LABEL,
  listConversationOffers, subscribeOffers,
} from "../api.js";
import { offerCard, offerSheet } from "../offers.js";
import { navigate, requireAuth } from "../router.js";
import { assistantEvent } from "../assistant.js";
import { pageTitle } from "../components.js";
import { categoryIconName } from "../icons.js";
import { payoutHint } from "../payout-nudge.js";

const QUICK = {
  buyer: ["Hâlâ var mı?", "Elden teslim olur mu?", "Fiyatta pazarlık var mı?", "Kargo ücreti ne kadar?"],
  seller: ["Evet, hazır", "2 günde hazırlarım", "Kargoya verdim", "Elden teslim olur"],
};
const SAFE_SPOTS = "Kalabalık bir yerde buluşun: muhtarlık, market önü ya da cami avlusu gibi. Ev adresi paylaşmayın.";
const dayLabel = (d) => {
  const x = new Date(d), t = new Date(), y = new Date(Date.now() - 864e5);
  if (x.toDateString() === t.toDateString()) return "Bugün";
  if (x.toDateString() === y.toDateString()) return "Dün";
  return x.toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
};

export default async function render(root, { params: [id] }) {
  if (!requireAuth(`/sohbet/${id}`)) return;
  root.style.animation = "none"; // #app açılış animasyonu yığın bağlamı açar; tam ekran sohbet alt menünün altında kalırdı
  root.append(loading());
  const conv = await getConversation(id).catch(() => null);
  root.replaceChildren();
  if (!conv) {
    root.append(pageTitle("Sohbet", { back: () => navigate("/mesajlar") }),
      emptyState("message", "Sohbet bulunamadı", null, h("a", { class: "btn btn-primary", href: "#/mesajlar" }, "Mesajlarıma dön")));
    return;
  }

  const me = state.user.id;
  const role = conv.iAmBuyer ? "buyer" : "seller";
  const messages = conv.messages;
  const orders = new Map(conv.orders.map((o) => [o.id, o]));
  // Özel sipariş teklifleri (satıcının hazırladığı); durum sunucu saatine göre gelir
  let offers = new Map(), offersAt = Date.now();
  // Karşı tarafın en son okuduğu an (okundu işareti için)
  const otherRead = new Date((conv.iAmBuyer ? conv.seller_last_read_at : conv.buyer_last_read_at) || 0).getTime();
  const listEl = h("div", { class: "mx-auto flex w-full max-w-xl flex-col gap-1.5 px-3 py-4", "aria-live": "polite" });
  const scroller = h("div", { class: "flex-1 overflow-y-auto overscroll-contain bg-wine-soft/40" }, listEl);
  // Ürün satıcı tarafından silindiyse sohbete kaydedilmiş adı ve fiyatı kullanılır
  const product = conv.products || {
    id: null, title: conv.product_title || "Kaldırılan ürün", price: conv.product_price,
    category: conv.product_category, photos: [], deleted: true,
  };

  const loadOffers = async () => {
    const rows = await listConversationOffers(id);
    offers = new Map(rows.map((o) => [o.id, o])); offersAt = Date.now();
  };
  await loadOffers();
  const openOffer = () => [...offers.values()].find((o) => o.status === "bekliyor" || o.status === "kabul");

  const other = conv.other || {};
  const name = other.full_name || "Komşu";
  const av = safeImageUrl(other.avatar_url);
  const iconBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-wine-soft";

  // ---------- Üst çubuk + ürün özeti ----------
  const header = h("header", { class: "shrink-0 border-b border-line bg-white pt-[env(safe-area-inset-top)]" },
    h("div", { class: "mx-auto flex h-14 max-w-xl items-center gap-1 px-1" },
      h("button", { type: "button", class: iconBtn, "aria-label": "Geri", onclick: () => navigate("/mesajlar") }, icon("chevron-left", 26)),
      h("span", { class: "grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-wine-soft font-bold text-wine" },
        av ? h("img", { src: av, alt: "", class: "h-full w-full object-cover" }) : name[0].toLocaleUpperCase("tr-TR")),
      h("div", { class: "ml-2 min-w-0 flex-1" },
        h("div", { class: "truncate text-base font-bold leading-tight text-ink" }, name),
        h("div", { class: "text-xs text-muted" }, conv.iAmBuyer ? "Satıcı" : "Alıcı")),
      h("button", { type: "button", class: iconBtn, "aria-label": "Güvenlik: şikayet, engelle", title: "Güvenlik", onclick: shieldMenu }, icon("shield", 22))));

  const thumb = product.photos?.[0]
    ? h("img", { src: photoUrl(product.photos[0]), alt: "", class: "h-11 w-11 shrink-0 rounded-lg object-cover" })
    : h("span", { class: "grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-wine-soft text-wine" }, icon(categoryIconName(product.category), 22));
  const productBar = product.deleted
    ? h("div", { class: "shrink-0 border-b border-line bg-white" }, h("div", { class: "mx-auto flex max-w-xl items-center gap-3 px-3 py-2" }, thumb,
        h("div", { class: "min-w-0 flex-1" }, h("div", { class: "truncate text-sm font-semibold text-ink" }, product.title),
          h("div", { class: "text-xs text-muted" }, "Bu ürün satıcı tarafından kaldırıldı."))))
    : h("a", { class: "block shrink-0 border-b border-line bg-white active:bg-wine-soft", href: `#/urun/${product.id}`, "aria-label": `${product.title}, ürüne git` },
        h("div", { class: "mx-auto flex max-w-xl items-center gap-3 px-3 py-2" }, thumb,
          h("div", { class: "min-w-0 flex-1" },
            h("div", { class: "truncate text-sm font-semibold text-ink" }, product.title),
            h("div", { class: "text-sm font-bold text-wine" }, formatPrice(product.price))),
          h("span", { class: "flex shrink-0 items-center gap-0.5 text-sm font-bold text-wine" }, "Ürüne git", icon("chevron-right", 18))));

  // ---------- Yazma alanı ----------
  const textarea = h("textarea", { class: "max-h-28 min-h-[44px] w-full resize-none rounded-3xl border border-line bg-white px-4 py-[11px] text-base leading-snug outline-none focus:border-wine", rows: 1, placeholder: "Mesaj yazın…", "aria-label": "Mesaj", enterkeyhint: "send", autocapitalize: "sentences", lang: "tr" });
  const fit = () => { textarea.style.height = "auto"; textarea.style.height = `${Math.min(textarea.scrollHeight, 112)}px`; };
  textarea.addEventListener("input", () => { fit(); paintSend(); });
  const sendBtn = h("button", { type: "button", class: "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wine text-white active:bg-wine-hover", "aria-label": "Gönder", onclick: () => send(textarea.value) }, icon("send", 20));
  const sideBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-wine active:bg-wine-soft";
  const recordBtn = h("button", { type: "button", class: `${sideBtn} [&.listening]:bg-wine [&.listening]:text-white`, "aria-label": "Sesli mesaj kaydet", title: "Sesli mesaj", onclick: toggleRecord }, icon("file-audio", 22));
  const dictate = micButton({ size: "sm", label: "Konuşarak yazın", onText: (t) => { textarea.value = t; fit(); paintSend(); } });
  dictate.className = `${sideBtn} [&.listening]:bg-wine [&.listening]:text-white`;
  const paintSend = () => { sendBtn.disabled = !textarea.value.trim(); sendBtn.classList.toggle("opacity-40", sendBtn.disabled); };
  textarea.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(textarea.value); } });

  const chip = "inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-wine/30 bg-white px-3.5 text-sm font-semibold text-wine active:bg-wine-soft";
  const quick = h("div", { class: "no-scrollbar flex shrink-0 gap-2 overflow-x-auto bg-white px-3 md:px-[max(12px,calc(50%_-_288px))] pb-1 pt-2", role: "group", "aria-label": "Hazır mesajlar" },
    role === "seller" && !product.deleted && paymentsEnabled() ? h("button", { type: "button", class: chip.replace("bg-white", "").replace("text-wine", "").replace("active:bg-wine-soft", "") + " border-wine bg-wine text-white active:bg-wine-hover", onclick: offerFlow }, icon("tag", 16), "Teklif hazırla") : null,
    product.deleted ? null : h("button", { type: "button", class: chip.replace("bg-white", "").replace("text-wine", "").replace("active:bg-wine-soft", "") + " border-wine bg-wine text-white active:bg-wine-hover", onclick: orderSheet }, icon("receipt", 16), "Sipariş kartı"),
    QUICK[role].map((q) => h("button", { type: "button", class: chip, onclick: () => send(q, "hazir") }, q)));

  // Platform dışı ödemeyi azaltan nazik uyarı (telefon / IBAN yazılırken; engelleme yok)
  const hint = h("div", { class: "mx-auto hidden max-w-xl items-start gap-2 px-3 pt-2 text-[13px] leading-snug text-ink", role: "status" },
    h("span", { class: "mt-0.5 shrink-0 text-wine" }, icon("shield-check", 16)),
    h("p", { class: "min-w-0 flex-1" }, "Güvenli ödeme için Femoria üzerinden ilerleyin; ",
      role === "seller" ? "teklif hazırlayabilirsiniz." : "satıcı size sohbetten teklif hazırlayabilir."));
  const paintHint = () => {
    const f = shieldCheck(textarea.value);
    const on = f.includes("iban") || f.includes("telefon");
    hint.classList.toggle("hidden", !on); hint.classList.toggle("flex", on);
  };
  textarea.addEventListener("input", paintHint);

  const composer = h("div", { class: "shrink-0 border-t border-line bg-white" },
    hint,
    quick,
    h("div", { class: "mx-auto flex max-w-xl items-end gap-1 px-2 pt-1 pb-[calc(8px+env(safe-area-inset-bottom))]" }, dictate, recordBtn, h("div", { class: "min-w-0 flex-1" }, textarea), sendBtn));

  const page = h("div", { class: "tw-scope fixed inset-x-0 top-0 z-[45] flex h-dvh flex-col bg-surface text-ink" }, header, productBar, scroller, composer);
  root.append(page);
  paintSend();
  // iOS'ta klavye açılınca görünür alan küçülür; sayfa yüksekliği onu izler
  const vv = window.visualViewport;
  const fitView = () => { if (vv) {
    quick.hidden = vv.height < 520; // klavye açıkken hazır cümle şeridi yazma alanına yer bıraksın
    page.style.height = `${vv.height}px`; page.style.top = `${vv.offsetTop}px`; scroller.scrollTop = scroller.scrollHeight; } };
  vv?.addEventListener("resize", fitView);
  vv?.addEventListener("scroll", fitView);

  // ---------- Mesajları çiz ----------
  const ticks = (m) => {
    const read = new Date(m.created_at).getTime() <= otherRead;
    return h("span", { class: `relative inline-block h-3.5 ${read ? "w-5 text-sky-200" : "w-3.5 text-white/70"}`, "aria-label": read ? "Okundu" : "Gönderildi", title: read ? "Okundu" : "Gönderildi" },
      h("span", { class: "absolute left-0 top-0" }, icon("check", 14)),
      read ? h("span", { class: "absolute left-[6px] top-0" }, icon("check", 14)) : null);
  };
  function bubble(m) {
    if (m.kind === "sistem" && m.custom_offer_id) {
      const o = offers.get(m.custom_offer_id);
      return o ? offerCard(o, { role, fetchedAt: offersAt, onChange: refreshOffers })
        : h("div", { class: "mx-auto my-1 max-w-[85%] rounded-full bg-white px-3 py-1.5 text-center text-xs text-muted shadow-sm" }, "Özel sipariş teklifi");
    }
    if (m.kind === "sistem") return h("div", { class: "mx-auto my-1 max-w-[85%] rounded-full bg-white px-3 py-1.5 text-center text-xs text-muted shadow-sm" }, m.body);
    if (m.kind === "siparis") return orderCard(orders.get(m.order_id), m);
    const mine = m.sender_id === me;
    const el = h("div", { class: `max-w-[82%] rounded-2xl px-3 pb-1.5 pt-2 shadow-sm ${mine ? "ml-auto rounded-br-md bg-wine text-white" : "mr-auto rounded-bl-md border border-line bg-white text-ink"} ${mine && m.flags?.length ? "ring-2 ring-amber-400" : ""}` });
    if (m.kind === "ses") el.append(voiceBlock(m, mine));
    else el.append(h("p", { class: "whitespace-pre-wrap break-words text-[15px] leading-snug" }, m.body || ""));
    el.append(h("div", { class: `mt-0.5 flex items-center justify-end gap-1 text-[11px] ${mine ? "text-white/75" : "text-muted"}` }, clockTime(m.created_at), mine ? ticks(m) : null));
    return el;
  }

  function voiceBlock(m, mine) {
    const wrap = h("div", { class: "grid gap-1.5" });
    const audio = h("audio", { controls: true, preload: "none", class: "h-10 w-56 max-w-full" });
    voiceUrl(m.audio_path).then((u) => u && (audio.src = u));
    wrap.append(audio);
    if (m.transcript) wrap.append(h("p", { class: "text-sm italic leading-snug" }, m.transcript));
    else wrap.append(h("button", { type: "button", class: `inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-bold ${mine ? "text-white underline" : "text-wine"}`, onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { m.transcript = await transcribeVoice(m); draw(); } catch { toast("Şu an yazıya çeviremedim."); b.disabled = false; }
    } }, icon("file", 16), "Yazısını oku"));
    return wrap;
  }

  const btnMain = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-wine px-5 text-base font-bold text-white active:bg-wine-hover";
  const btnGhost = "inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 text-sm font-semibold text-muted active:bg-wine-soft";
  function orderCard(o, m) {
    if (!o) return h("div", { class: "mx-auto my-1 rounded-full bg-white px-3 py-1.5 text-xs text-muted shadow-sm" }, "Sipariş kartı");
    const iAgreed = role === "buyer" ? o.buyer_agreed : o.seller_agreed;
    const statusText = { teklif: "Onay bekliyor", anlasildi: "Anlaşıldı", teslim_edildi: "Teslim edildi", iptal: "İptal edildi" }[o.status];
    const tone = { teklif: "bg-amber-100 text-amber-900", anlasildi: "bg-emerald-100 text-emerald-900", teslim_edildi: "bg-emerald-100 text-emerald-900", iptal: "bg-line text-muted" }[o.status] || "bg-line text-muted";
    const actions = h("div", { class: "mt-3 grid gap-2" });
    // Kartla ödeme: satıcı ödeme alabiliyorsa, ödenmemiş ve açık (satıcının onayladığı) sipariş kartında
    const payable = !product.deleted && o.payment_status === "yok" && ["teklif", "anlasildi"].includes(o.status) && o.seller_agreed
      && ["elden", "kargo"].includes(o.delivery) && Number(o.unit_price) * o.quantity >= 1;
    const cardPay = role === "buyer"
      ? (payable && paymentsEnabled() && other.payout_ready ? h("a", { class: btnMain, href: `#/odeme?siparis=${o.id}` }, icon("wallet", 20), "Kartla öde") : null)
      : (o.payment_status === "yok" && ["teklif", "anlasildi"].includes(o.status) && paymentsEnabled() && state.profile?.payout_ready
        ? h("p", { class: "flex gap-2 rounded-xl bg-wine-soft p-3 text-[13px] leading-snug text-ink" }, h("span", { class: "shrink-0 text-wine" }, icon("wallet", 18)), "Alıcı kartla ödeyebilir. Para, teslim onayına kadar güvende bekler.") : null);
    if (o.payment_status === "odendi" || o.payment_status === "iade") {
      // Online ödenmiş sipariş: kargo, teslim onayı ve iade "Siparişlerim"den yönetilir
      actions.append(
        h("p", { class: "flex items-center gap-1.5 text-sm text-muted" }, icon("lock", 16), o.payment_status === "iade" ? "Ödeme iade edildi." : "Online ödendi (iyzico güvencesinde)."),
        h("a", { class: "inline-flex min-h-12 w-full items-center justify-center rounded-full border border-wine px-5 text-base font-bold text-wine active:bg-wine-soft", href: `#/siparislerim${role === "seller" ? "?sekme=satislarim" : ""}` }, "Siparişlerim'de takip et"),
        h("a", { class: "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-line px-5 text-base font-semibold text-ink active:bg-wine-soft", href: `#/siparis/${o.id}` }, icon("truck", 18), "Sipariş takibi"));
    } else if (o.status === "teklif") {
      if (!iAgreed) actions.append(h("button", { type: "button", class: btnMain, onclick: () => act(agreeOrder, o.id, "order_agreed") }, icon("check", 20), "Anlaştık"));
      else actions.append(h("p", { class: "text-center text-sm text-muted" }, "Karşı tarafın “Anlaştık” demesi bekleniyor."));
      if (cardPay) actions.prepend(cardPay);
      actions.append(h("button", { type: "button", class: btnGhost, onclick: async () => (await ask("Siparişi iptal edelim mi?", null, "Evet, iptal")) && act(cancelOrder, o.id) }, "İptal et"));
    } else if (o.status === "anlasildi") {
      if (cardPay) actions.append(cardPay);
      if (o.delivery !== "kargo") actions.append(h("p", { class: "flex gap-2 rounded-xl bg-wine-soft p-3 text-[13px] leading-snug text-ink" }, h("span", { class: "shrink-0 text-wine" }, icon("shield-check", 18)), SAFE_SPOTS));
      actions.append(h("button", { type: "button", class: btnMain, onclick: () => act(markDelivered, o.id, "order_delivered") }, icon("package", 20), role === "buyer" ? "Teslim aldım" : "Teslim ettim"));
    }
    const row = (a, b) => h("div", { class: "flex justify-between gap-4 py-1.5 text-sm" }, h("span", { class: "text-muted" }, a), h("span", { class: "text-right font-semibold text-ink" }, b));
    if (role === "seller" && o.status === "teklif" && o.payment_status !== "odendi") actions.prepend(...[payoutHint()].filter(Boolean));
    return h("div", { class: "my-1.5 w-full rounded-2xl border border-line bg-white p-4 shadow-sm" },
      h("div", { class: "mb-1 flex items-center justify-between gap-3" },
        h("span", { class: "flex items-center gap-2 font-display text-lg text-wine" }, icon("receipt", 20), "Sipariş kartı"),
        h("span", { class: `rounded-full px-2.5 py-1 text-xs font-bold ${tone}` }, statusText)),
      h("div", { class: "divide-y divide-line" },
        row("Ürün", o.item_title || product.title),
        row("Adet", String(o.quantity)),
        row("Tutar", `${formatPrice(o.unit_price)} × ${o.quantity} = ${formatPrice(o.unit_price * o.quantity)}`),
        Number(o.discount_amount) > 0 ? row("Kupon indirimi", `−${formatPrice(o.discount_amount)}`) : null,
        Number(o.discount_amount) > 0 ? row("Ödenen", formatPrice(Math.round((o.unit_price * o.quantity - o.discount_amount) * 100) / 100)) : null,
        row("Teslim", DELIVERY_LABEL[o.delivery]),
        o.promised_date ? row("Tarih", new Date(o.promised_date).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })) : null),
      actions);
  }

  async function act(fn, orderId, event) {
    try {
      const o = await fn(orderId);
      if (o) orders.set(o.id, o);
      if (event) track(event, { order_id: orderId });
      if (event === "order_delivered" && role === "seller") assistantEvent("first_sale", o);
      draw();
    } catch (e) { toast(e.message || "Olmadı, tekrar dener misiniz?"); }
  }

  function draw() {
    const atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    const out = [];
    let lastDay = "";
    for (const m of messages) {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { lastDay = day; out.push(h("div", { class: "mx-auto my-2 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-muted shadow-sm" }, dayLabel(m.created_at))); }
      out.push(bubble(m));
    }
    listEl.replaceChildren(...(messages.length ? out
      : [h("p", { class: "mx-auto my-8 max-w-xs text-center text-[15px] leading-snug text-muted" }, role === "buyer" ? "Ne yazacağınızı düşünmeyin; aşağıdaki hazır cümlelerden birine dokunun." : "Hazır cevaplardan birine dokunabilirsiniz.")]));
    if (atBottom) scroller.scrollTop = scroller.scrollHeight;
  }

  function upsert(m) {
    const i = messages.findIndex((x) => x.id === m.id);
    if (i >= 0) messages[i] = { ...messages[i], ...m };
    else messages.push(m);
    if (m.sender_id !== me) markRead(id);
    draw();
    scroller.scrollTop = scroller.scrollHeight;
    if (m.custom_offer_id && !offers.has(m.custom_offer_id)) refreshOffers(); // yeni teklif kartı geldi
  }

  // ---------- Gönderme ----------
  let sending = false;
  async function send(text, kind = "metin") {
    const body = String(text || "").trim().slice(0, 2000);
    if (!body || sending) return;
    sending = true;
    try { await doSend(body, kind); } finally { sending = false; }
  }
  async function doSend(body, kind) {
    // Telefon ve IBAN kalkanı: yumuşak uyarı, karar kullanıcının.
    if (shieldCheck(body).length) {
      const goOn = await ask("Bilgilerinizi paylaşmadan önce emin olun",
        "Mesajınızda telefon, IBAN, adres ya da ödeme bilgisi var gibi görünüyor. Ödemeyi Femoria üzerinden yapmak sizi korur.",
        "Yine de gönder", "Vazgeç");
      if (!goOn) return;
    }
    textarea.value = ""; fit(); paintSend(); paintHint();
    try { upsert(await sendMessage(id, { body, kind })); }
    catch (e) { textarea.value = body; fit(); paintSend(); paintHint(); toast(e.message?.includes("row-level") ? "Bu kişiye mesaj gönderilemiyor." : "Gönderilemedi, tekrar dener misiniz?"); }
  }

  let recorder = null;
  async function toggleRecord() {
    if (recorder) { recorder.stop(); return; }
    // İzin penceresi çıkmadan önce neden istendiğini söyle (bir kez)
    try {
      if (!localStorage.getItem("femoria:mic-info")) {
        const ok = await ask("Mikrofon izni", "Sesli mesaj kaydetmek için mikrofonunuza erişmemiz gerekiyor. Ses yalnızca siz kayda bastığınızda alınır ve yalnızca bu sohbete gönderilir. Tarayıcı bir sonraki adımda izin isteyecek.", "Devam et", "Vazgeç");
        if (!ok) return;
        localStorage.setItem("femoria:mic-info", "1");
      }
    } catch { /* yoksay */ }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordBtn.classList.remove("listening");
        recordBtn.replaceChildren(icon("file-audio", 22));
        recorder = null;
        const blob = new Blob(chunks, { type: chunks[0]?.type || "audio/webm" });
        if (blob.size < 1500) return toast("Çok kısa oldu. Basıp konuşun, bitince tekrar dokunun.");
        if (blob.size > 10 * 1024 * 1024) return toast("Kayıt çok uzun oldu; daha kısa bir mesaj kaydedin.");
        try { upsert(await sendVoiceMessage(id, blob)); } catch { toast("Sesli mesaj gönderilemedi."); }
      };
      recorder.start();
      setTimeout(() => { if (recorder && recorder.state === "recording") recorder.stop(); }, 3 * 60e3); // en çok 3 dakika
      recordBtn.classList.add("listening");
      recordBtn.replaceChildren(icon("stop", 22));
      toast("Kaydediyorum… Bitince tekrar dokunun.");
    } catch { toast("Mikrofon izni verilmedi."); }
  }

  // ---------- Sipariş kartı oluştur ----------
  function orderSheet() {
    let qty = 1;
    let price = Number(product.price) || 0;
    let delivery = product.delivery === "kargo" ? "kargo" : "elden";
    const d = new Date(Date.now() + 2 * 864e5);
    const date = h("input", { class: "input", type: "date", value: d.toISOString().slice(0, 10), min: new Date().toISOString().slice(0, 10), id: "o-date" });
    const qtyOut = h("output", {}, qty);
    const priceIn = h("input", { class: "input", type: "number", inputmode: "decimal", min: 0, step: "1", value: price, id: "o-price" });
    const delWrap = h("div", { class: "btn-group" });
    const drawDel = () => delWrap.replaceChildren(...[["elden", "users", "Elden"], ["kargo", "package", "Kargo"]].map(([v, ico, l]) =>
      h("button", { class: "btn btn-secondary btn-choice", "aria-pressed": String(delivery === v), onclick: () => { delivery = v; drawDel(); } }, withIcon(ico, l))));
    drawDel();

    sheet("Sipariş kartı", (close) => h("div", { class: "stack" },
      h("p", { class: "muted" }, "Adet, fiyat, teslim şekli ve tarih tek kartta birleşir. İkiniz de \"Anlaştık\" deyince kaydedilir."),
      h("label", {}, "Adet"),
      h("div", { class: "price-picker" },
        h("button", { "aria-label": "Azalt", onclick: () => { qty = Math.max(1, qty - 1); qtyOut.textContent = qty; } }, icon("minus")),
        qtyOut,
        h("button", { "aria-label": "Artır", onclick: () => { qty += 1; qtyOut.textContent = qty; } }, icon("plus")),
      ),
      h("label", { for: "o-price" }, "Tanesi kaç lira?"), priceIn,
      h("label", {}, "Teslim"), delWrap,
      h("label", { for: "o-date" }, "Ne zaman?"), date,
      h("button", { class: "btn btn-primary btn-xl", onclick: async () => {
        price = Number(String(priceIn.value).replace(",", "."));
        if (Number.isNaN(price) || price < 0) return toast("Fiyatı kontrol edin.");
        try {
          await proposeOrder(id, { quantity: qty, unitPrice: price, delivery, promisedDate: date.value });
          track("order_proposed");
          close();
          await refresh();
        } catch (e) { toast(e.message || "Kart oluşturulamadı."); }
      } }, "Kartı gönder"),
    ));
  }

  // ---------- Özel sipariş teklifi ----------
  async function refreshOffers() {
    try { await loadOffers(); } catch { /* eski görünüm kalır */ }
    draw();
  }
  async function offerFlow() {
    if (product.deleted) return;
    if (openOffer()) return toast("Bu sohbette açık bir teklifiniz var. Yenisini hazırlamak için önce onu geri çekin.");
    if (paymentsEnabled() && !state.profile?.payout_ready) {
      if (await ask("Önce ödeme hesabınızı tanımlayın", "Alıcı teklifi kabul edince ödemeyi size aktarabilmemiz için ödeme hesabınız (IBAN) gerekiyor. Birkaç dakikanızı alır.", "Ödeme hesabına git", "Şimdi değil")) navigate("/odeme-hesabi");
      return;
    }
    offerSheet({ conversationId: id, productTitle: product.title, onCreated: async () => { await refresh(); } });
  }

  // ---------- Kalkan menüsü ----------
  function shieldMenu() {
    sheet("Güvenliğiniz için", (close) => h("div", { class: "stack" },
      h("button", { class: "btn btn-secondary", onclick: async () => {
        close();
        await reportUser({ reportedId: conv.otherId, conversationId: id, productId: product.id });
        toast("İlettiniz. Ekibimiz bakacak. Açıklama yapmak zorunda değilsiniz.");
      } }, withIcon("flag", "Rahatsız oldum")),
      h("button", { class: "btn btn-danger", onclick: async () => {
        close();
        if (!(await ask("Engelleyelim mi?", "Bu kişi size bir daha yazamaz.", "Evet, engelle"))) return;
        try { await blockUser(conv.otherId); } catch { /* zaten engelli */ }
        await reportUser({ reportedId: conv.otherId, conversationId: id, reason: "Engellendi" }).catch(() => {});
        toast("Engellendi.");
        navigate("/mesajlar");
      } }, withIcon("ban", "Engelle")),
      h("div", { class: "tip small" }, icon("shield-check"), h("p", {}, "Ev adresinizi, banka bilgilerinizi ya da şifrelerinizi mesajda yazmayın. ", SAFE_SPOTS)),
    ));
  }


  async function refresh() {
    const fresh = await getConversation(id).catch(() => null);
    if (!fresh) return;
    messages.splice(0, messages.length, ...fresh.messages);
    fresh.orders.forEach((o) => orders.set(o.id, o));
    await loadOffers().catch(() => {});
    draw();
    scroller.scrollTop = scroller.scrollHeight;
  }

  draw();
  scroller.scrollTop = scroller.scrollHeight;
  markRead(id);

  const unsub = subscribeConversation(id, {
    onMessage: upsert,
    onOrder: (o) => { orders.set(o.id, o); draw(); },
  });
  const unsubOffers = subscribeOffers(id, refreshOffers);
  return () => {
    if (typeof unsubOffers === "function") unsubOffers();
    vv?.removeEventListener("resize", fitView);
    vv?.removeEventListener("scroll", fitView);
    if (typeof unsub === "function") unsub();
  };
}
