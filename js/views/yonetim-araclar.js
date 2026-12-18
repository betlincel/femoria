// Yönetim araçları: Özet, Uyuşmazlıklar, Kullanıcılar sekmeleri (js/views/yonetim.js içinden kullanılır).
// Veri güvenliği sunucudadır: her RPC içeride admin_guard() ile yönetici denetler; iade / satıcıya ödeme ise "odeme" Edge Function'ında
// mevcut refundOrder / approveOrder yollarını çağırır. Kişisel veri en az: yalnız ad (ve kullanıcı aramada yalnız yöneticiye e-posta).
import { h, formatPrice, toast, ask, sheet, setBusy, loading, emptyState, icon } from "../ui.js";
import { adminDailySummary, adminOverview, adminDisputeList, adminResolveDispute, adminDisputeDecide, adminUsers, adminUserDetail, adminSuspendUser, adminUnsuspendUser, adminShipments, adminSetDropoff, adminSetTracking, orderNo } from "../api.js";
import { CARGO_NAMES as CARGO } from "../shipping.js";

const date = (d) => new Date(d).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const errMsg = (e) => e?.message || "İşlem yapılamadı.";
const SVG = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  kids.forEach((k) => el.append(k));
  return el;
};
const stack = "stack min-w-0";
const sectionTitle = (t) => h("h2", { class: "min-w-0 break-words" }, t);

/** Neden / not alan, onay düğmeli alt sayfa. onSubmit(value) hata fırlatırsa sayfa açık kalır ve hata gösterilir. */
function noteSheet({ title, text, label, placeholder, required = false, confirm, danger = false, onSubmit }) {
  sheet(title, (close) => {
    const area = h("textarea", { class: "input", rows: "3", maxlength: "300", placeholder: placeholder || "", "aria-label": label });
    const err = h("p", { class: "field-error", role: "alert", hidden: true });
    const go = h("button", { type: "submit", class: danger ? "btn btn-danger" : "btn btn-primary" }, confirm);
    return h("form", { class: "stack", novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const v = area.value.trim();
      if (required && v.length < 3) { err.textContent = "Lütfen kısa bir neden yazın."; err.hidden = false; area.focus(); return; }
      err.hidden = true; setBusy(go, true);
      try { await onSubmit(v); close(); } catch (x) { err.textContent = errMsg(x); err.hidden = false; setBusy(go, false); }
    } },
      text ? h("p", { class: "sheet-text" }, text) : null,
      h("label", { class: "field" }, h("span", { class: "field-label" }, label), area),
      err, go,
      h("button", { type: "button", class: "btn btn-secondary", onclick: close }, "Vazgeç"));
  });
}

// =====================================================================
// Özet
// =====================================================================
function barChart(points) {
  const W = 336, H = 168, top = 22, base = 132, gap = 6;
  const max = Math.max(1, ...points.map((p) => p.n));
  const bw = (W - gap * (points.length - 1)) / points.length;
  const last = points.length - 1;
  const total = points.reduce((s, p) => s + p.n, 0);
  const g = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", class: "block h-auto w-full max-w-full",
    "aria-label": `Son ${points.length} günde ${total} sipariş. Bugün ${points[last]?.n ?? 0}.` });
  g.append(svg("line", { x1: 0, y1: base + 0.5, x2: W, y2: base + 0.5, stroke: "currentColor", class: "text-line", "stroke-width": 1 }));
  points.forEach((p, i) => {
    const x = i * (bw + gap), hgt = p.n ? Math.max(3, Math.round((p.n / max) * (base - top))) : 0;
    const dt = new Date(`${p.d}T12:00:00`);
    const tip = svg("title", {}); tip.textContent = `${dt.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}: ${p.n} sipariş`;
    const bar = svg("rect", { x, y: base - hgt, width: bw, height: hgt, fill: "currentColor", class: i === last ? "text-wine" : "text-wine/45" }, tip);
    g.append(bar);
    if (!p.n) g.append(svg("rect", { x, y: base - 2, width: bw, height: 2, fill: "currentColor", class: "text-line" }));
    if (p.n && (i === last || p.n === max)) {
      const t = svg("text", { x: x + bw / 2, y: base - hgt - 5, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "currentColor", class: "text-ink" });
      t.textContent = String(p.n); g.append(t);
    }
    if (i === 0 || i === last || (i % 3 === 0 && last - i >= 2)) {
      const t = svg("text", { x: x + bw / 2, y: base + 16, "text-anchor": i === 0 ? "start" : i === last ? "end" : "middle", "font-size": 10.5, fill: "currentColor", class: "text-muted" });
      if (i === 0) t.setAttribute("x", x); if (i === last) t.setAttribute("x", x + bw);
      t.textContent = i === last ? "bugün" : dt.toLocaleDateString("tr-TR", { day: "numeric", month: i === 0 ? "short" : undefined }); g.append(t);
    }
  });
  return g;
}

export async function ozet({ goTab }) {
  const [s, o, shipWait, shipWay] = await Promise.all([
    adminDailySummary(), adminOverview().catch(() => null),
    adminShipments("bekleyen").catch(() => []), adminShipments("yolda").catch(() => []),
  ]);
  // Aracılı kargo: paketi hazır ama gönderi kodu girilmemiş + kargoya verilmiş ama takip numarası girilmemiş
  const needCode = (shipWait || []).filter((x) => x.pack_ready_at && !x.drop_code).length;
  const needTracking = (shipWay || []).filter((x) => !x.tracking_no).length;
  const tile = (value, label, tab) => {
    const body = [h("div", { class: `num${String(value).length > 7 ? " !text-[1.3rem]" : ""}` }, value), h("div", { class: "lbl" }, label)];
    return tab
      ? h("button", { type: "button", class: "stat w-full min-h-[76px] text-left active:bg-wine-soft", onclick: () => goTab(tab), "aria-label": `${label}: ${value}. Aç` }, ...body)
      : h("div", { class: "stat min-h-[76px]" }, ...body);
  };
  const period = (title, p) => [
    sectionTitle(title),
    h("div", { class: "stats admin-stats md:grid-cols-3 lg:grid-cols-5" },
      tile(p.new_users, "yeni üye", "kullanicilar"), tile(p.new_sellers, "yeni satıcı", "kullanicilar"), tile(p.new_products, "yeni ürün", "urunler"),
      tile(p.orders, "ödenen sipariş", "siparisler"), tile(formatPrice(p.revenue), "ciro (ödenen)", "siparisler")),
  ];
  const rate = s.sellers_total ? Math.round((s.sellers_payout_ready / s.sellers_total) * 100) : 0;
  const waiting = s.pending_moderation + s.open_disputes + needCode + needTracking;
  return [
    h("div", { class: "card" },
      h("strong", {}, waiting ? `Sizi bekleyen ${waiting} iş var` : "Bekleyen iş yok"),
      h("p", { class: "small muted" }, waiting ? "Ürün incelemesi, uyuşmazlık ve gönderim kutucuklarından ilgili sekmeye geçebilirsiniz." : "Moderasyon ve uyuşmazlık kuyrukları boş.")),
    sectionTitle("Dikkat gerekenler"),
    h("div", { class: "stats admin-stats md:grid-cols-3 lg:grid-cols-5" },
      tile(s.pending_moderation, "bekleyen ürün incelemesi", "inceleme"), tile(s.open_disputes, "bekleyen uyuşmazlık", "uyusmazliklar"),
      tile(s.payment_failures_24h, "ödeme hatası (24 saat)", "siparisler"), tile(s.client_errors_24h, "site hatası türü (24 saat)", "hatalar"),
      tile(needCode, "gönderi kodu bekleyen paket", "gonderimler"), tile(needTracking, "takip numarası eklenecek gönderi", "gonderimler"),
      tile(s.suspended_users, "askıdaki hesap", "kullanicilar")),
    ...period("Bugün", s.today),
    ...period("Son 7 gün", s.week),
    sectionTitle("Son 14 günde ödenen sipariş"),
    h("div", { class: "card", "data-chart": "orders-14d" }, barChart(s.chart || []),
      h("p", { class: "small muted" }, "Her çubuk bir gün (Türkiye saati). Koyu çubuk bugündür.")),
    sectionTitle("Satıcılar"),
    h("div", { class: "card stack" },
      h("div", { class: "flex items-baseline justify-between gap-3" }, h("strong", {}, "Ödeme hesabı bağlayan satıcı"), h("strong", { class: "tabular-nums" }, `%${rate}`)),
      h("div", { class: "h-2 w-full overflow-hidden bg-line", role: "img", "aria-label": `Satıcıların yüzde ${rate} oranı ödeme hesabı bağlamış` },
        h("div", { class: "h-full bg-wine", style: { width: `${rate}%` } })),
      h("p", { class: "small muted" }, `${s.sellers_payout_ready} / ${s.sellers_total} satıcı. Ödeme hesabı olmayan satıcı ilan yayınlayamaz.`)),
    o ? [sectionTitle("Genel"), h("div", { class: "stats admin-stats md:grid-cols-2 lg:grid-cols-4" },
      tile(o.users, "toplam üye"), tile(o.products_live, "satışta ürün"), tile(formatPrice(o.gmv), "toplam satış hacmi"), tile(formatPrice(o.pending_payout), "emanette bekleyen"))] : null,
    h("p", { class: "small muted" }, "Sayılar canlı hesaplanır. Ciro, kupon indirimi düşülmüş ödenen tutardır; iade edilen siparişler dahil değildir."),
  ].flat().filter(Boolean);
}

// =====================================================================
// Uyuşmazlıklar
// =====================================================================
const RES = { dispute_refund: ["Alıcıya iade edildi", "chip-ok"], dispute_release: ["Satıcıya ödendi", "chip-ok"], dispute_close: ["Para hareketi olmadan kapatıldı", ""] };

export async function uyusmazliklar(reload) {
  const [open, closed] = await Promise.all([adminDisputeList("acik"), adminDisputeList("kapandi")]);
  const card = (o, isOpen) => {
    const note = h("textarea", { class: "input", rows: "2", maxlength: "300", "aria-label": "Taraflara gidecek not (isteğe bağlı)", placeholder: "Taraflara gidecek kısa not (isteğe bağlı)" });
    const movable = o.payment_status === "odendi" && o.payout_status === "bekliyor";
    const fail = h("div", { class: "small field-error", role: "alert", hidden: true });
    const run = async (btn, fn, okMsg) => {
      setBusy(btn, true); fail.hidden = true;
      try { await fn(); toast(okMsg); reload(); }
      catch (e) {
        setBusy(btn, false);
        fail.textContent = `${errMsg(e)} Sistem iadeyi/ödemeyi yapamadıysa yöneticinin iyzico panelinden manuel işlem yapması gerekir; ardından "Yalnız kapat" ile kaydı kapatın.`;
        fail.hidden = false;
      }
    };
    const refund = h("button", { type: "button", class: "btn btn-danger", disabled: !movable, onclick: async (e) => {
      const btn = e.currentTarget;
      if (!(await ask("Alıcıya iade edilsin mi?", `${formatPrice(o.amount)} alıcının kartına iade edilir, sipariş iptal olur, stok geri eklenir. Bu işlem geri alınamaz.`, "Evet, iade et"))) return;
      run(btn, () => adminDisputeDecide(o.id, "refund", note.value.trim()), "İade başlatıldı, iki tarafa bildirim gitti.");
    } }, "Alıcıya iade et");
    const release = h("button", { type: "button", class: "btn btn-primary", disabled: !movable, onclick: async (e) => {
      const btn = e.currentTarget;
      if (!(await ask("Satıcıya ödensin mi?", `${formatPrice(o.amount)} satıcıya aktarılır ve sorun kapanır. Bu işlem geri alınamaz.`, "Evet, öde"))) return;
      run(btn, () => adminDisputeDecide(o.id, "release", note.value.trim()), "Ödeme satıcıya aktarılıyor, iki tarafa bildirim gitti.");
    } }, "Satıcıya öde");
    const closeOnly = h("button", { type: "button", class: "btn btn-secondary", onclick: async (e) => {
      const btn = e.currentTarget;
      if (!(await ask("Sorun yalnız kapatılsın mı?", "Para hareketi olmaz (iade ya da satıcı ödemesi yapılmaz); yalnız kayıt kapanır ve iki tarafa bildirim gider. Para satıcıya zamanında aktarılır.", "Evet, kapat"))) return;
      run(btn, () => adminResolveDispute(o.id, note.value.trim()), "Sorun kapatıldı, iki tarafa bildirim gitti.");
    } }, "Yalnız kapat");
    const res = RES[o.resolution];
    return h("div", { class: "card stack", "data-dispute": o.id },
      h("div", { class: "flex min-w-0 items-start justify-between gap-3" },
        h("strong", { class: "min-w-0 break-words" }, o.product_title || "Ürün"), h("strong", { class: "shrink-0 tabular-nums" }, formatPrice(o.amount))),
      h("div", { class: "small muted break-words" }, `Alıcı: ${o.buyer_name || "—"} · Satıcı: ${o.seller_name || "—"} · ${date(o.disputed_at)}`),
      h("div", { class: "flex flex-wrap gap-1" },
        h("span", { class: "chip chip-warn" }, o.dispute_reason || "Sorun"),
        Number(o.discount) > 0 ? h("span", { class: "chip" }, `kupon −${formatPrice(o.discount)}`) : null,
        h("span", { class: "chip" }, `ödeme: ${o.payment_status}`), h("span", { class: "chip" }, `aktarım: ${o.payout_status}`)),
      h("div", { class: "small muted" }, "Tutar, kupon indirimi sonrası alıcının ÖDEDİĞİ tutardır."),
      o.dispute_note ? h("p", { class: "m-0 whitespace-pre-line break-words [overflow-wrap:anywhere]" }, o.dispute_note) : h("p", { class: "small muted" }, "Alıcı ek açıklama yazmadı."),
      !isOpen ? h("div", { class: "stack" },
        h("div", {}, h("span", { class: `chip ${res?.[1] || ""}` }, res?.[0] || "Kapatıldı"), o.resolved_at ? ` ${date(o.resolved_at)}` : null),
        o.resolution_note ? h("p", { class: "small m-0 break-words" }, `Not: ${o.resolution_note}`) : null) : null,
      h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary", href: `#/sohbet/${o.conversation_id}` }, "Sohbeti aç")),
      isOpen ? h("div", { class: "stack" },
        note,
        !movable ? h("p", { class: "small muted" }, "Bu siparişin ödemesi şu an işleniyor ya da zaten sonuçlanmış; iade / ödeme düğmeleri kapalı. Gerekirse yalnız kapatın.") : null,
        h("div", { class: "grid gap-2 sm:grid-cols-3" }, refund, release, closeOnly), fail) : null);
  };
  return [
    h("div", { class: "card" },
      h("strong", {}, "İade ve ödeme nasıl çalışır?"),
      h("p", { class: "small muted" }, "Alıcıya iade ve satıcıya ödeme, iyzico üzerinden mevcut sipariş akışıyla (kupon sonrası ödenen tutar) otomatik yapılır. Sistem hata verirse yöneticinin iyzico panelinden manuel iade etmesi gerekir; sonra \"Yalnız kapat\" ile kaydı kapatın. Her karar denetim kaydına yazılır.")),
    sectionTitle(`Bekleyen (${open.length})`),
    ...(open.length ? open.map((o) => card(o, true)) : [h("div", { class: "card" }, emptyState("check", "Bekleyen uyuşmazlık yok"))]),
    sectionTitle(`Çözülen (${closed.length})`),
    ...(closed.length ? closed.slice(0, 30).map((o) => card(o, false)) : [h("div", { class: "card" }, emptyState("clock", "Henüz çözülen yok"))]),
  ];
}

// =====================================================================
// Kullanıcılar
// =====================================================================
const ACTION_LABEL = { user_suspend: "Askıya alındı", user_unsuspend: "Askı kaldırıldı" };
const ORDER_STATUS = { teklif: "teklif", anlasildi: "anlaşıldı", teslim_edildi: "teslim edildi", iptal: "iptal" };

export async function kullanicilar() {
  const list = h("div", { class: "stack xl:grid xl:grid-cols-2 xl:items-stretch" });
  const input = h("input", { class: "input", type: "search", placeholder: "Ad ya da e-posta ile ara…", "aria-label": "Kullanıcı ara", autocomplete: "off" });
  let token = 0;

  const chips = (u) => h("div", { class: "flex flex-wrap gap-1" },
    u.is_seller ? h("span", { class: "chip chip-brand" }, "Satıcı") : null,
    !u.is_seller || Number(u.bought_count) > 0 ? h("span", { class: "chip" }, "Alıcı") : null,
    u.is_admin ? h("span", { class: "chip" }, "Yönetici") : null,
    u.suspended_at ? h("span", { class: "chip chip-warn" }, "Askıda") : null,
    u.is_seller ? h("span", { class: `chip ${u.payout_ready ? "chip-ok" : "chip-warn"}` }, u.payout_ready ? "Ödeme hesabı bağlı" : "Ödeme hesabı yok") : null);

  const draw = async () => {
    const mine = ++token;
    list.replaceChildren(loading());
    try {
      const rows = await adminUsers(input.value.trim(), 40);
      if (mine !== token) return;
      list.replaceChildren(...(rows.length ? rows.map((u) => h("button", { type: "button", class: "card stack min-h-11 w-full text-left active:bg-wine-soft", "data-user": u.id, onclick: () => openDetail(u.id) },
        h("div", { class: "flex min-w-0 items-start justify-between gap-3" },
          h("strong", { class: "min-w-0 break-words" }, u.full_name || "Adsız kullanıcı"), icon("chevron-right", 18)),
        h("div", { class: "small muted break-words [overflow-wrap:anywhere]" }, u.email),
        chips(u),
        h("div", { class: "small muted" }, `Kayıt: ${day(u.created_at)} · ${u.bought_count} alış · ${u.sold_count} satış · ${u.product_count} ürün${u.report_count ? ` · ${u.report_count} şikâyet` : ""}`),
        u.suspended_at ? h("div", { class: "small break-words" }, `Neden: ${u.suspended_reason}`) : null))
        : [h("div", { class: "card" }, emptyState("users", "Kullanıcı bulunamadı"))]));
    } catch (e) { if (mine === token) list.replaceChildren(h("p", { class: "field-error" }, errMsg(e))); }
  };

  async function openDetail(id) {
    let d;
    try { d = await adminUserDetail(id); } catch (e) { toast(errMsg(e)); return; }
    sheet(d.full_name || "Kullanıcı", (close) => {
      const act = h("button", { type: "button", class: d.suspended_at ? "btn btn-secondary" : "btn btn-danger", disabled: d.is_admin,
        onclick: () => {
          if (d.suspended_at) {
            noteSheet({ title: "Askı kaldırılsın mı?", text: "Kullanıcı yeniden ilan, sipariş ve mesaj gönderebilir.", label: "Not (isteğe bağlı)", confirm: "Askıyı kaldır",
              onSubmit: async (v) => { await adminUnsuspendUser(id, v || null); toast("Askı kaldırıldı."); close(); draw(); } });
          } else {
            noteSheet({ title: "Hesap askıya alınsın mı?", required: true, danger: true, label: "Neden (zorunlu, kullanıcı görür)", placeholder: "Örn. Sahte ürün şikâyetleri",
              text: "Kullanıcı giriş yapabilir ama yeni ilan, sipariş, mesaj, yorum ve kupon kullanımı kapanır; ürünleri listelerden gizlenir. Devam eden siparişler tamamlanabilir.", confirm: "Askıya al",
              onSubmit: async (v) => { await adminSuspendUser(id, v); toast("Hesap askıya alındı, kullanıcıya bildirim gitti."); close(); draw(); } });
          }
        } }, d.suspended_at ? "Askıyı kaldır" : "Askıya al");
      const rowCls = "flex min-w-0 items-start justify-between gap-3 border-t border-line py-2 first:border-t-0";
      return h("div", { class: "stack", "data-user-detail": id },
        h("div", { class: "small muted break-words [overflow-wrap:anywhere]" }, `${d.email} · kayıt ${day(d.created_at)}`),
        d.suspended_at ? h("div", { class: "card stack" }, h("span", { class: "chip chip-warn self-start" }, `Askıda · ${day(d.suspended_at)}`), h("div", { class: "small break-words" }, `Neden: ${d.suspended_reason}`)) : null,
        d.is_admin ? h("p", { class: "small muted" }, "Yönetici hesabı askıya alınamaz.") : act,
        h("h3", {}, `Son siparişler (${d.orders.length})`),
        d.orders.length ? h("div", {}, d.orders.map((o) => h("a", { class: rowCls, href: `#/sohbet/${o.conversation_id}`, onclick: close },
          h("div", { class: "min-w-0" }, h("div", { class: "break-words font-semibold" }, o.product_title || "Ürün"),
            h("div", { class: "small muted" }, `${o.role} · ${ORDER_STATUS[o.status] || o.status} · ${date(o.created_at)}${o.dispute_status === "acik" ? " · sorun açık" : ""}`)),
          h("span", { class: "shrink-0 font-semibold tabular-nums" }, formatPrice(o.amount))))) : h("p", { class: "small muted" }, "Sipariş yok."),
        h("h3", {}, `Ürünler (${d.products.length})`),
        d.products.length ? h("div", {}, d.products.map((p) => h("a", { class: rowCls, href: `#/urun/${p.id}`, onclick: close },
          h("div", { class: "min-w-0" }, h("div", { class: "break-words font-semibold" }, p.title), h("div", { class: "small muted" }, `${p.status} · ${date(p.created_at)}`)),
          h("span", { class: "shrink-0 font-semibold tabular-nums" }, formatPrice(p.price))))) : h("p", { class: "small muted" }, "Ürün yok."),
        h("h3", {}, `Şikâyetler (${d.reports.length})`),
        d.reports.length ? h("div", {}, d.reports.map((r) => h("div", { class: rowCls },
          h("div", { class: "min-w-0" }, h("div", { class: "break-words font-semibold" }, r.reason),
            r.note ? h("div", { class: "small break-words" }, r.note) : null, h("div", { class: "small muted" }, `${r.reporter_name || "—"} · ${date(r.created_at)}`))))) : h("p", { class: "small muted" }, "Şikâyet yok."),
        d.audit.length ? h("div", { class: "stack" }, h("h3", {}, "Yönetici kayıtları"), ...d.audit.map((a) => h("div", { class: "small muted break-words" }, `${date(a.created_at)} · ${ACTION_LABEL[a.action] || a.action}${a.note ? ` · ${a.note}` : ""}`))) : null,
        h("button", { type: "button", class: "btn btn-secondary", onclick: close }, "Kapat"));
    });
  }

  let t; input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(draw, 350); });
  draw();
  return [input, list];
}

// =====================================================================
// Gönderimler (aracılı kargo): adres YALNIZ burada görünür. Satıcı adresi görmez.
// =====================================================================
export async function gonderimler(reload) {
  const [wait, way] = await Promise.all([adminShipments("bekleyen"), adminShipments("yolda")]);
  const addrText = (a) => a ? `${a.name || ""} ${a.surname || ""} · ${a.phone || ""}\n${a.line || ""}, ${a.district || ""}/${a.city || ""}${a.zip ? ` ${a.zip}` : ""}` : "Adres kaydı bulunamadı";
  const copyBtn = (text, label) => h("button", { type: "button", class: "btn btn-secondary", onclick: async () => {
    try { await navigator.clipboard.writeText(text); toast("Kopyalandı."); } catch { toast("Kopyalanamadı."); }
  } }, label);
  const head = (o) => [
    h("div", { class: "flex min-w-0 items-start justify-between gap-3" },
      h("strong", { class: "min-w-0 break-words" }, `${orderNo(o.id)} · ${o.product_title}`), h("span", { class: "shrink-0 tabular-nums" }, `${o.quantity} adet`)),
    h("div", { class: "small muted break-words" }, `Satıcı: ${o.seller_name || "—"} · Alıcı: ${o.buyer_name || "—"} · ödeme ${o.paid_at ? date(o.paid_at) : "—"}`),
  ];
  const waitCard = (o) => {
    const company = h("select", { class: "input", "aria-label": "Kargo firması" }, CARGO.map((c) => h("option", { value: c, selected: c === o.drop_company }, c)));
    const code = h("input", { class: "input", maxlength: "60", placeholder: "Gönderi / teslim kodu", "aria-label": "Gönderi kodu", value: o.drop_code || "" });
    const save = h("button", { type: "button", class: "btn btn-primary", onclick: async (e) => {
      const btn = e.currentTarget;
      if (code.value.trim().length < 3) return toast("Gönderi kodunu yazın.");
      setBusy(btn, true);
      try { await adminSetDropoff(o.id, company.value, code.value.trim()); toast("Kod kaydedildi, satıcıya bildirim gitti."); reload(); }
      catch (err) { setBusy(btn, false); toast(errMsg(err)); }
    } }, o.drop_code ? "Kodu güncelle" : "Kodu kaydet ve satıcıya bildir");
    return h("div", { class: "card stack", "data-shipment": o.id },
      ...head(o),
      h("div", { class: "flex flex-wrap gap-1" },
        h("span", { class: `chip ${o.pack_ready_at ? "chip-ok" : "chip-warn"}` }, o.pack_ready_at ? `paket hazır ${date(o.pack_ready_at)}` : "satıcı paketi henüz hazırlamadı"),
        o.drop_code ? h("span", { class: "chip" }, `kod verildi: ${o.drop_company} ${o.drop_code}`) : null),
      h("pre", { class: "m-0 whitespace-pre-wrap break-words border border-line bg-surface p-3 text-[15px]" }, addrText(o.address)),
      h("div", { class: "btn-row" }, copyBtn(addrText(o.address), "Adresi kopyala"), copyBtn(orderNo(o.id), "Sipariş no kopyala")),
      company, code, save);
  };
  const wayCard = (o) => {
    const tr = h("input", { class: "input", maxlength: "60", placeholder: "Takip numarası", "aria-label": "Takip numarası", value: o.tracking_no || "" });
    const save = h("button", { type: "button", class: "btn btn-primary", onclick: async (e) => {
      const btn = e.currentTarget;
      if (tr.value.trim().length < 4) return toast("Takip numarasını yazın.");
      setBusy(btn, true);
      try { await adminSetTracking(o.id, tr.value.trim()); toast("Takip numarası kaydedildi, alıcıya bildirim gitti."); reload(); }
      catch (err) { setBusy(btn, false); toast(errMsg(err)); }
    } }, o.tracking_no ? "Takip numarasını güncelle" : "Takip numarasını kaydet");
    return h("div", { class: "card stack", "data-shipment": o.id },
      ...head(o),
      h("div", { class: "flex flex-wrap gap-1" }, h("span", { class: "chip" }, `${o.cargo_company || "Kargo"} · şubeye bırakıldı ${o.drop_confirmed_at ? date(o.drop_confirmed_at) : ""}`)),
      tr, save);
  };
  return [
    h("div", { class: "card" },
      h("strong", {}, "Aracılı kargo nasıl çalışır?"),
      h("p", { class: "small muted" }, "Satıcı paketi hazırlar. Siz alıcının adresiyle kargo firmasında gönderi oluşturur, gönderi/teslim kodunu buraya girersiniz; satıcı kodla şubeye bırakır. Sonra takip numarasını buradan eklersiniz. Adres yalnız bu sayfada görünür, satıcıya gösterilmez.")),
    sectionTitle(`Bekleyen gönderiler (${wait.length})`),
    ...(wait.length ? wait.map(waitCard) : [h("div", { class: "card" }, emptyState("check", "Bekleyen gönderi yok"))]),
    sectionTitle(`Yolda (${way.length})`),
    ...(way.length ? way.map(wayCard) : [h("div", { class: "card" }, emptyState("truck", "Yolda gönderi yok"))]),
  ];
}
