// Yönetim paneli — yalnız yöneticiler (public.admins tablosundakiler). Veri güvenliği sunucudadır:
// bu sayfayı açabilmek yetki vermez, her işlev yönetici olup olmadığını SQL'de yeniden denetler.
import { h, loading, emptyState, formatPrice, toast, ask, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { requireAuth } from "../router.js";
import { LS } from "../store.js";
import { isAdmin, adminOverview, adminDisputes, adminCloseDispute, adminReports, adminDismissReport, adminProducts, adminRemoveProduct, adminOrders, adminModerationQueue, adminModerationRecent, adminModerateProduct, adminClientErrors, adminClearClientErrors, photoUrl } from "../api.js";

const TABS = [["ozet", "Özet"], ["inceleme", "Ürün incelemesi"], ["sorunlar", "Sorunlar"], ["sikayetler", "Şikayetler"], ["urunler", "Ürünler"], ["siparisler", "Siparişler"], ["hatalar", "Hatalar"]];
const date = (d) => new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const errMsg = (e) => e?.message || "İşlem yapılamadı.";
const REJECT_PRESETS = [
  "Fotoğraflarda ürününüz net görünmüyor. Ürünün kendisini gösteren fotoğraflar ekleyebilirsiniz.",
  "İlanda telefon, IBAN, sosyal medya ya da başka site yönlendirmesi olmamalı.",
  "Bu ürün Femoria'da satılamıyor (silah, tütün, alkol, ilaç ya da canlı hayvan gibi).",
  "Başlık ve açıklama ürünle uyuşmuyor. Ürününüzü adı ve kısa bir açıklamayla anlatabilirsiniz.",
  "İlan, Femoria'nın el emeği ürün kurallarına uygun görünmüyor.",
];
const AI_DECISION = { uygun: "uygun", uygunsuz: "uygunsuz", emin_degil: "emin değil" };
const LOG_LABEL = { onay: "Onaylandı", ret: "Reddedildi", elle: "Elle incelemeye" };

export default async function render(root, { query }) {
  if (!requireAuth("/yonetim")) return;
  if (!(await isAdmin())) {
    root.append(pageTitle("Yönetim", { back: true }), h("div", { class: "card" }, emptyState("shield-check", "Bu sayfa yalnız yöneticiler içindir", "Yönetici yetkisi veritabanında verilir.")));
    return;
  }
  let tab = TABS.some(([k]) => k === query.sekme) ? query.sekme : (LS.get("admin_tab") || "ozet");
  root.className = "app app-wide"; // masaüstünde sol sekme menüsü + geniş içerik
  const body = h("div", { class: "stack min-w-0 xl:grid xl:grid-cols-2 xl:items-start" });
  const tabs = h("div", { class: "tw-scope no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0 lg:sticky lg:top-36 lg:flex-col lg:gap-1 lg:self-start lg:overflow-visible lg:pb-0", role: "tablist" });
  root.append(pageTitle("Yönetim", { back: true }), h("div", { class: "lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start lg:gap-8" }, tabs, body));

  const drawTabs = () => tabs.replaceChildren(...TABS.map(([k, l]) => h("button", {
    type: "button", role: "tab", "aria-selected": String(tab === k),
    class: `min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-[15px] font-bold lg:rounded-xl lg:text-left ${tab === k ? "border-wine bg-wine text-white" : "border-line bg-white text-ink"}`,
    onclick: () => { tab = k; LS.set("admin_tab", k); drawTabs(); load(); },
  }, l)));

  async function load() {
    body.replaceChildren(loading());
    try {
      body.replaceChildren(...(await VIEWS[tab](load)));
      // masaüstünde kartlar iki kolon; başlık, istatistik ve liste gibi geniş öğeler tam satır
      [...body.children].forEach((el) => { if (!el.classList.contains("card") || el.classList.contains("admin-product")) el.classList.add("xl:col-span-full"); });
    }
    catch (e) { body.replaceChildren(h("div", { class: "card" }, emptyState("alert", "Yüklenemedi", errMsg(e)))); }
  }
  drawTabs(); load();
}

const VIEWS = {
  async hatalar(reload) {
    const rows = await adminClientErrors(100);
    const total = rows.reduce((n, r) => n + (r.count || 1), 0);
    const card = (r) => h("div", { class: "card stack", "data-error-item": r.sig },
      h("div", { class: "flex items-start justify-between gap-3" },
        h("strong", { class: "min-w-0 break-words [overflow-wrap:anywhere]" }, r.message),
        h("span", { class: "chip chip-warn shrink-0" }, `${r.count} kez`)),
      h("div", { class: "small muted break-words" }, `Son görülme: ${date(r.last_seen)} · Sayfa: ${r.route || "—"}${r.ctx ? ` · ${r.ctx}` : ""}`),
      r.ua ? h("div", { class: "small muted break-words" }, r.ua) : null,
      r.stack ? h("details", {}, h("summary", { class: "small cursor-pointer" }, "Yığın izi"),
        h("pre", { class: "small mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words border border-line bg-surface p-2" }, r.stack)) : null);
    return [
      h("h2", {}, `Son hatalar (${rows.length} tür, ${total} kez)`),
      rows.length ? h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn btn-danger", onclick: async () => {
        if (!(await ask("Tüm hata kayıtları silinsin mi?", "Bu işlem geri alınamaz."))) return;
        try { await adminClearClientErrors(); toast("Hata kayıtları temizlendi."); reload(); } catch (e) { toast(errMsg(e)); }
      } }, "Temizle")) : null,
      ...(rows.length ? rows.map(card) : [h("div", { class: "card" }, emptyState("check", "Kayıtlı hata yok", "Sitede beklenmedik bir sorun olursa burada görünür. Şu an her şey yolunda."))]),
      h("p", { class: "small muted" }, "Aynı hata tek satırda toplanır. E-posta, telefon, adres ve mesaj içeriği kaydedilmez; 90 günden eski kayıtlar temizlenebilir."),
    ];
  },

  async inceleme(reload) {
    const [queue, recent] = await Promise.all([adminModerationQueue(), adminModerationRecent()]);
    const thumbs = (photos) => h("div", { class: "flex flex-wrap gap-2", "data-photos": "" }, ...(photos?.length
      ? photos.slice(0, 4).map((ph) => h("a", { href: photoUrl(ph), target: "_blank", rel: "noopener", "aria-label": "Fotoğrafı büyük aç" },
        h("img", { src: photoUrl(ph), alt: "", loading: "lazy", class: "h-24 w-24 rounded-lg border border-line object-cover" })))
      : [h("span", { class: "small muted" }, "Fotoğraf yok")]));

    const queueCard = (p) => {
      const select = h("select", { class: "input", "aria-label": "Ret nedeni" }, ...REJECT_PRESETS.map((t) => h("option", { value: t }, t)));
      const custom = h("input", { class: "input", type: "text", maxlength: "300", placeholder: "İsterseniz kendi nedeninizi yazın", "aria-label": "Kendi ret nedeniniz" });
      const done = async (decision, reason) => {
        try { await adminModerateProduct(p.id, decision, reason); toast(decision === "onayla" ? "Ürün yayına alındı, satıcıya bildirim gitti." : "Ürün reddedildi, satıcıya bildirim gitti."); reload(); }
        catch (e) { toast(errMsg(e)); }
      };
      return h("div", { class: "card stack", "data-queue-item": p.id },
        h("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px" } }, h("strong", {}, p.title), h("strong", {}, formatPrice(p.price))),
        h("div", { class: "small muted" }, `${p.seller_name || "—"} · ${p.category} · ${date(p.submitted_at)}`),
        h("div", {}, p.manual ? h("span", { class: "chip chip-warn" }, "Sizin kararınızı bekliyor") : h("span", { class: "chip" }, "Yapay zekâ sırasında"),
          p.ai_decision ? [" ", h("span", { class: "chip" }, `yapay zekâ: ${AI_DECISION[p.ai_decision] || p.ai_decision}`)] : null,
          ...(p.ai_flagged || []).map((f) => [" ", h("span", { class: "chip chip-warn" }, String(f).replace(/_/g, " "))]),
          p.ai_suggested_category ? [" ", h("span", { class: "chip" }, `önerilen tür: ${p.ai_suggested_category}`)] : null),
        thumbs(p.photos),
        p.description ? h("p", { style: { margin: 0, whiteSpace: "pre-line", overflowWrap: "anywhere" } }, p.description) : h("p", { class: "small muted" }, "Açıklama yok"),
        (p.ai_reasons?.length || p.ai_error) ? h("div", { class: "small", "data-ai-note": "" }, h("strong", {}, "Yapay zekâ notu: "),
          (p.ai_reasons || []).join(" · ") || (p.ai_error ? `Hata: ${p.ai_error}` : "")) : null,
        h("div", { class: "stack" }, select, custom),
        h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn btn-primary", onclick: () => done("onayla", null) }, "Onayla"),
          h("button", { type: "button", class: "btn btn-danger", onclick: () => done("reddet", custom.value.trim() || select.value) }, "Reddet")));
    };

    const logCard = (x) => {
      const rejected = x.status === "reddedildi", live = x.status === "satista" || x.status === "satildi";
      return h("div", { class: "card stack", "data-log-item": x.id },
        h("div", { style: { display: "flex", gap: "10px", alignItems: "center" } },
          x.photos?.[0] ? h("img", { src: photoUrl(x.photos[0]), alt: "", loading: "lazy", class: "h-14 w-14 shrink-0 rounded-lg border border-line object-cover" }) : null,
          h("div", { style: { flex: "1", minWidth: 0 } }, h("a", { href: `#/urun/${x.id}` }, h("strong", {}, x.title)),
            h("div", { class: "small muted" }, `${x.seller_name || "—"} · ${date(x.created_at)}`))),
        h("div", {}, h("span", { class: `chip ${x.decision === "ret" ? "chip-warn" : x.decision === "onay" ? "chip-ok" : ""}` }, LOG_LABEL[x.decision] || x.decision),
          x.status && !((x.decision === "onay" && live) || (x.decision === "ret" && rejected)) ? [" ", h("span", { class: "chip" }, `şimdiki durum: ${x.status}`)] : null),
        (x.reason || x.ai_reasons?.length) ? h("p", { class: "small", style: { margin: 0 } }, x.reason || (x.ai_reasons || []).join(" · ")) : null,
        rejected ? h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn btn-secondary", onclick: async () => {
          try { await adminModerateProduct(x.id, "onayla"); toast("Ret geri alındı, ürün yayında."); reload(); } catch (e) { toast(errMsg(e)); }
        } }, "Geri al ve onayla")) : null,
        live ? h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn btn-danger", onclick: async () => {
          const reason = window.prompt("Satıcıya gösterilecek neden:", REJECT_PRESETS[4]);
          if (reason === null) return;
          try { await adminModerateProduct(x.id, "reddet", reason); toast("Ürün yayından alındı."); reload(); } catch (e) { toast(errMsg(e)); }
        } }, "Yayından al (reddet)")) : null);
    };

    const stat = (n, l) => h("div", { class: "stat" }, h("div", { class: "num" }, n), h("div", { class: "lbl" }, l));
    return [
      h("h2", {}, `Bekleyen ürünler (${queue.length})`),
      ...(queue.length ? queue.map(queueCard) : [h("div", { class: "card" }, emptyState("check", "İncelenecek ürün yok", "Yapay zekâ emin olamadığı ürünleri buraya bırakır."))]),
      h("h2", {}, "Son otomatik kararlar"),
      h("div", { class: "stats admin-stats md:grid-cols-3" }, stat(recent.approved, "otomatik onay"), stat(recent.rejected, "otomatik ret"), stat(recent.manual, "elle incelemeye düşen")),
      h("p", { class: "small muted" }, "Son 50 yapay zekâ kararı. Yanlış reddedilen ürünü geri alabilir, yanlış onaylananı yayından alabilirsiniz."),
      ...(recent.items.length ? recent.items.map(logCard) : [h("div", { class: "card" }, emptyState("sparkles", "Henüz otomatik karar yok"))]),
    ];
  },

  async ozet() {
    const o = await adminOverview();
    const s = (n, l) => h("div", { class: "stat" }, h("div", { class: "num" }, n), h("div", { class: "lbl" }, l));
    return [h("div", { class: "stats admin-stats md:grid-cols-2 lg:grid-cols-4" },
      s(o.users, `üye (son 7 günde +${o.users_week})`), s(o.products_live, "satışta ürün"), s(o.orders_paid, "online ödenen sipariş"),
      s(formatPrice(o.gmv), "toplam satış hacmi"), s(formatPrice(o.pending_payout), "emanette bekleyen"),
      s(o.open_disputes, "açık sorun bildirimi"), s(o.reports_week, "şikayet (7 gün)"), s(o.reports_total, "toplam şikayet")),
      h("p", { class: "small muted" }, "İade ve ödeme aktarımı iyzico panelinden yapılır; burada sorun kaydı kapatılır, taraflara bildirim gider.")];
  },

  async sorunlar(reload) {
    const [open, closed] = await Promise.all([adminDisputes("acik"), adminDisputes("kapandi")]);
    const card = (o, isOpen) => h("div", { class: "card stack" },
      h("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px" } }, h("strong", {}, o.product_title || "Ürün"), h("strong", {}, formatPrice(o.amount))),
      h("div", { class: "small muted" }, `Alıcı: ${o.buyer_name || "—"} · Satıcı: ${o.seller_name || "—"} · ${date(o.disputed_at)}`),
      h("div", {}, h("span", { class: "chip chip-warn" }, o.dispute_reason || "Sorun"), " ", h("span", { class: "chip" }, `ödeme: ${o.payment_status}`), " ", h("span", { class: "chip" }, `aktarım: ${o.payout_status}`)),
      o.dispute_note ? h("p", { style: { margin: 0, whiteSpace: "pre-line" } }, o.dispute_note) : null,
      h("div", { class: "btn-row" },
        h("a", { class: "btn btn-secondary", href: `#/sohbet/${o.conversation_id}` }, "Sohbeti aç"),
        isOpen ? h("button", { type: "button", class: "btn btn-primary", onclick: async () => {
          const note = window.prompt("Taraflara gidecek kısa not (isteğe bağlı):", "");
          if (note === null) return;
          try { await adminCloseDispute(o.id, note); toast("Sorun kapatıldı, taraflara bildirim gitti."); reload(); } catch (e) { toast(errMsg(e)); }
        } }, "Sorunu kapat") : null));
    return [
      h("h2", {}, `Açık (${open.length})`),
      ...(open.length ? open.map((o) => card(o, true)) : [h("div", { class: "card" }, emptyState("check", "Açık sorun yok"))]),
      closed.length ? h("h2", {}, "Kapanan") : null, ...closed.slice(0, 20).map((o) => card(o, false)),
    ];
  },

  async sikayetler(reload) {
    const rows = await adminReports();
    if (!rows.length) return [h("div", { class: "card" }, emptyState("check", "Şikayet yok"))];
    return rows.map((r) => h("div", { class: "card stack" },
      h("div", { style: { display: "flex", justifyContent: "space-between", gap: "8px" } },
        h("strong", {}, r.reported_name || "Kullanıcı"),
        h("span", { class: `chip ${r.reported_count >= 3 ? "chip-warn" : ""}` }, `${r.reported_count} şikayet`)),
      h("div", { class: "small muted" }, `Şikayet eden: ${r.reporter_name || "—"} · ${date(r.created_at)}${r.product_title ? ` · ürün: ${r.product_title}` : ""}`),
      h("div", {}, h("span", { class: "chip" }, r.reason)),
      r.note ? h("p", { style: { margin: 0, whiteSpace: "pre-line" } }, r.note) : null,
      h("div", { class: "btn-row" },
        r.product_id ? h("a", { class: "btn btn-secondary", href: `#/urun/${r.product_id}` }, "Ürünü aç") : null,
        h("a", { class: "btn btn-secondary", href: `#/magaza/${r.reported_id}` }, "Mağazayı aç"),
        h("button", { type: "button", class: "btn btn-secondary", onclick: async () => {
          try { await adminDismissReport(r.id); toast("Şikayet kaydı silindi."); reload(); } catch (e) { toast(errMsg(e)); }
        } }, "İşlem gerekmiyor"))));
  },

  async urunler(reload) {
    const list = h("div", { class: "stack xl:grid xl:grid-cols-2 xl:items-stretch" });
    const input = h("input", { class: "input", type: "search", placeholder: "Ürün adı ara…", "aria-label": "Ürün ara" });
    const draw = async () => {
      list.replaceChildren(loading());
      try {
        const rows = await adminProducts(input.value);
        list.replaceChildren(...(rows.length ? rows.map((p) => h("div", { class: "card admin-product" },
          h("span", { class: "cart-img sm", "aria-hidden": "true" }, p.photos?.[0] ? h("img", { src: photoUrl(p.photos[0]), alt: "" }) : icon("bag", 20)),
          h("div", { style: { flex: "1", minWidth: 0 } }, h("a", { href: `#/urun/${p.id}` }, h("strong", {}, p.title)),
            h("div", { class: "small muted" }, `${formatPrice(p.price)} · ${p.seller_name || "—"} · ${p.status} · ${date(p.published_at)}`)),
          h("button", { type: "button", class: "btn btn-danger", onclick: async () => {
            if (!(await ask("Bu ürünü kaldıralım mı?", "Ürün kalıcı olarak silinir ve satıcıya bildirim gider.", "Evet, kaldır"))) return;
            const reason = window.prompt("Satıcıya gösterilecek sebep (isteğe bağlı):", "Topluluk kurallarına aykırı");
            if (reason === null) return;
            try { await adminRemoveProduct(p.id, reason); toast("Ürün kaldırıldı."); draw(); } catch (e) { toast(errMsg(e)); }
          } }, "Kaldır"))) : [h("div", { class: "card" }, emptyState("bag", "Ürün bulunamadı"))]));
      } catch (e) { list.replaceChildren(h("p", { class: "field-error" }, errMsg(e))); }
    };
    let t; input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(draw, 350); });
    draw();
    return [input, list];
  },

  async siparisler() {
    const rows = await adminOrders();
    if (!rows.length) return [h("div", { class: "card" }, emptyState("package", "Sipariş yok"))];
    return [h("div", { class: "list" }, rows.map((o) => h("a", { class: "list-item", href: `#/sohbet/${o.conversation_id}` },
      h("div", { class: "body" }, h("strong", {}, o.product_title || "Ürün"),
        h("div", { class: "small muted" }, `${o.buyer_name || "—"} → ${o.seller_name || "—"} · ${date(o.created_at)}`),
        h("div", {}, h("span", { class: "chip" }, o.status), " ", o.payment_status !== "yok" ? h("span", { class: "chip" }, `ödeme: ${o.payment_status}`) : null, " ",
          o.dispute_status === "acik" ? h("span", { class: "chip chip-warn" }, "sorun") : null)),
      h("strong", {}, formatPrice(o.amount)))))];
  },
};
