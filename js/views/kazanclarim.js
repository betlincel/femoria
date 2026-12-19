// Kazançlarım / Hakediş — satıcının siparişlerinden net kazanç, bekleyen, hesabına yatan ve elden satış özeti.
// Yalnızca gerçek sipariş kayıtlarından hesaplanır; uydurma sayı yok. Alıcı adresi/telefonu çekilmez.
import { h, loading, emptyState, formatPrice, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { state } from "../store.js";
import { myEarningsOrders, myPayoutAccount } from "../api.js";
import { COMMISSION_RATE } from "../config.js";
import { requireAuth } from "../router.js";
import { needsPayout, payoutCard } from "../payout-nudge.js";

// Kaynak: supabase/functions/zamanlayici — CONFIRM_DAYS (varsayılan 7): kargoya verildikten sonra otomatik onay.
const CONFIRM_DAYS = 7;
const DAY = 864e5;
const pct = Math.round(COMMISSION_RATE * 100);
const r2 = (n) => Math.round(n * 100) / 100;
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const fmtDate = (d) => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const monthKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
const monthLabel = (k) => { const [y, m] = k.split("-"); return `${MONTHS[+m - 1]} ${y}`; };

const BADGE = {
  bekliyor: ["Bekliyor", "bg-[#FFF4DC] text-[#8A5A00]"],
  onaylandi: ["Onaylandı", "bg-[#E8F0FA] text-[#1F4E86]"],
  odendi: ["Ödendi", "bg-[#EFF5F0] text-[#275633]"],
  iade: ["İptal / İade", "bg-surface text-muted border border-line"],
  elden: ["Elden satış", "bg-surface text-ink border border-line"],
};

/** Siparişi hakediş durumuna çevirir; ödenmemiş/teklif siparişler null (listede yok). */
function classify(o) {
  const gross = r2(Number(o.quantity) * Number(o.unit_price) - Number(o.discount_amount || 0)); // kupon indirimi düşülmüş ÖDENEN tutar
  if (o.status === "iptal" || o.payment_status === "iade" || o.payout_status === "iade") return { kind: "iade", gross, commission: 0, net: 0 };
  if (o.payment_status === "odendi") {
    const commission = r2(gross * COMMISSION_RATE);
    const kind = o.payout_status === "onaylandi" ? "odendi" : o.payout_status === "isleniyor" ? "onaylandi" : "bekliyor";
    return { kind, gross, commission, net: r2(gross - commission) };
  }
  if (o.payment_status === "yok" && o.status === "teslim_edildi") return { kind: "elden", gross, commission: 0, net: gross };
  return null;
}

/** Bekleyen siparişin tahmini serbest kalma tarihi: kargoya verildikten CONFIRM_DAYS gün sonra (alıcı daha önce onaylamazsa). */
function releaseNote(o) {
  if (o.dispute_status === "acik") return "Sorun bildirildi; çözülene kadar bekler";
  if (!o.shipped_at) return "Kargoya verince süre başlar";
  return `En geç ${fmtDate(new Date(o.shipped_at).getTime() + CONFIRM_DAYS * DAY)}`;
}

const BOX = "rounded-none border border-line bg-white";

function stat(label, value, sub, tone) {
  const color = tone === "ok" ? "text-[#275633]" : tone === "warn" ? "text-[#8A5A00]" : "text-wine";
  return h("div", { class: `${BOX} flex min-h-[104px] min-w-0 flex-col justify-between gap-1 p-4`, "data-stat": label },
    h("div", { class: "text-base leading-snug text-muted" }, label),
    h("div", { class: `text-2xl font-bold tabular-nums leading-tight ${color}` }, value),
    sub ? h("div", { class: "text-sm leading-snug text-muted" }, sub) : null);
}

function row(o, c) {
  const [label, tone] = BADGE[c.kind];
  const sub = c.kind === "bekliyor" ? releaseNote(o) : c.kind === "iade" ? "Hesabınıza geçmez" : null;
  return h("a", { href: `#/sohbet/${o.conversation_id}`, "data-order": o.id, class: `flex min-h-[72px] items-start gap-3 border-t border-line px-4 py-3 first:border-t-0 hover:bg-wine-soft/60 active:bg-wine-soft` },
    h("div", { class: "min-w-0 flex-1" },
      h("strong", { class: "block break-words text-base leading-snug text-ink" }, o.product_title),
      h("div", { class: "mt-0.5 text-sm text-muted" }, `${fmtDate(o.created_at)} · ${o.quantity} adet`),
      h("span", { class: `mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${tone}` }, label),
      sub ? h("div", { class: "mt-1 text-sm leading-snug text-muted" }, sub) : null),
    h("div", { class: "shrink-0 text-right" },
      h("strong", { class: `block text-lg tabular-nums ${c.kind === "iade" ? "text-muted line-through" : "text-ink"}` }, formatPrice(c.net || c.gross)),
      c.kind !== "elden" && c.kind !== "iade" ? h("div", { class: "text-sm tabular-nums text-muted" }, `brüt ${formatPrice(c.gross)}`) : null,
      c.commission ? h("div", { class: "text-sm tabular-nums text-muted" }, `komisyon −${formatPrice(c.commission)}`) : null),
    h("span", { class: "mt-1 shrink-0 text-wine" }, icon("chevron-right", 20)));
}

function whenBox() {
  const step = (n, t) => h("li", { class: "flex items-start gap-3" },
    h("span", { class: "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-wine text-sm font-bold text-white" }, String(n)),
    h("span", { class: "pt-1 text-base leading-snug text-ink" }, t));
  return h("section", { class: `${BOX} space-y-3 p-4`, "data-when": "" },
    h("h2", { class: "m-0 flex items-center gap-2 font-display text-xl font-semibold text-ink" }, icon("calendar", 22), "Ne zaman yatar?"),
    h("ol", { class: "m-0 list-none space-y-3 p-0" },
      step(1, "Ürünü kargoya verin ve takip numarasını girin."),
      step(2, `Alıcı ürünü teslim aldığını onaylar. Onaylamazsa kargoya verdikten ${CONFIRM_DAYS} gün sonra sipariş kendiliğinden onaylanır.`),
      step(3, "Onaydan sonra ödeme iyzico tarafından serbest bırakılır ve banka hesabınıza (IBAN) aktarılır.")),
    h("p", { class: "m-0 text-sm leading-relaxed text-muted" }, `Kartla satışlarda Femoria payı %${pct}'dir; gösterilen net tutar bu pay düşüldükten sonraki tutardır. Alıcı sorun bildirirse çözülene kadar ödeme bekler. Paranın bankanızda görünme süresi bankanıza göre değişebilir.`));
}

function payoutBox(acct) {
  if (needsPayout()) {
    return payoutCard({ title: "Ödeme hesabınız bağlı değil", text: "Kartla yapılan satışların parası hesabınıza yatsın diye IBAN'ınızı bir kez tanımlayın." });
  }
  if (!acct?.iban_last4) return null;
  return h("div", { class: `${BOX} flex min-h-14 items-center gap-3 px-4 py-3`, "data-iban": "" },
    h("span", { class: "shrink-0 text-wine" }, icon("wallet", 24)),
    h("div", { class: "min-w-0 flex-1" },
      h("div", { class: "text-sm text-muted" }, "Paranız bu hesaba yatar"),
      h("strong", { class: "block text-base text-ink tabular-nums" }, `IBAN •••• ${String(acct.iban_last4).replace(/\D/g, "").slice(-4)}`)),
    h("a", { class: "inline-flex min-h-12 shrink-0 items-center rounded-full border border-wine px-4 text-sm font-semibold text-wine active:bg-wine-soft", href: "#/odeme-hesabi" }, "Değiştir"));
}

export default async function render(root) {
  if (!requireAuth("/kazanclarim")) return;
  root.className = "app app-wide";
  root.append(pageTitle("Kazançlarım", { back: "/satici" }), loading());
  const [orders, acct] = await Promise.all([myEarningsOrders().catch(() => null), myPayoutAccount().catch(() => null)]);
  root.replaceChildren(pageTitle("Kazançlarım", { back: "/satici" }));
  if (!orders) {
    root.append(h("div", { class: "tw-scope border border-line bg-surface p-6" }, emptyState("wallet", "Kazanç bilgisi yüklenemedi", "Bir süre sonra tekrar deneyin.")));
    return;
  }
  const items = orders.map((o) => ({ o, c: classify(o) })).filter((x) => x.c);
  const wrap = h("div", { class: "tw-scope mx-auto flex max-w-5xl flex-col gap-4 pb-6" });
  root.append(wrap);
  const warn = payoutBox(acct);
  if (warn) wrap.append(warn);

  if (!items.length) {
    wrap.append(h("div", { class: `${BOX} p-6 text-center [&_p]:mx-auto [&_p]:text-center`, "data-empty": "" },
      emptyState("package", "Henüz siparişiniz yok", "İlk siparişiniz geldiğinde kazancınız burada görünecek. Ürünlerinizi güzel fotoğraflarla paylaşmak satışı hızlandırır."),
      h("a", { class: "mt-3 inline-flex min-h-12 items-center justify-center rounded-full bg-wine px-6 text-base font-semibold text-white", href: "#/sat" }, "Ürün ekle")),
      whenBox());
    return;
  }

  const sum = (kinds, f) => r2(items.filter((x) => kinds.includes(x.c.kind)).reduce((s, x) => s + f(x.c), 0));
  const cnt = (kinds) => items.filter((x) => kinds.includes(x.c.kind)).length;
  const pend = sum(["bekliyor", "onaylandi"], (c) => c.net);
  const paid = sum(["odendi"], (c) => c.net);
  const cash = sum(["elden"], (c) => c.net);
  const total = r2(pend + paid);
  const nextRel = items.filter((x) => x.c.kind === "bekliyor" && x.o.shipped_at && x.o.dispute_status !== "acik")
    .map((x) => new Date(x.o.shipped_at).getTime() + CONFIRM_DAYS * DAY).sort((a, b) => a - b)[0];

  wrap.append(
    h("div", { class: "grid grid-cols-2 gap-3 xl:grid-cols-4", "data-stats": "" },
      stat("Toplam kazanç (net)", formatPrice(total), `${cnt(["bekliyor", "onaylandi", "odendi"])} online sipariş · %${pct} pay düşülmüş`),
      stat("Bekleyen", formatPrice(pend), cnt(["bekliyor", "onaylandi"]) ? (nextRel ? `ilki en geç ${fmtDate(nextRel)}` : "alıcı onayı / kargo bekleniyor") : "bekleyen yok", "warn"),
      stat("Hesabınıza yatan", formatPrice(paid), `${cnt(["odendi"])} sipariş`, "ok"),
      stat("Elden satış", formatPrice(cash), "komisyonsuz · ayrı hesaplanır")),
    whenBox());

  // Ay filtresi + liste
  const months = [...new Set(items.map((x) => monthKey(x.o.created_at)))];
  const sel = h("select", { class: "min-h-12 w-full rounded-none border border-line bg-white px-3 text-base text-ink sm:w-60", "aria-label": "Ay seçin" },
    h("option", { value: "" }, "Tüm aylar"), ...months.map((k) => h("option", { value: k }, monthLabel(k))));
  const list = h("div", { class: `${BOX} overflow-hidden`, "data-list": "" });
  const draw = () => {
    const f = items.filter((x) => !sel.value || monthKey(x.o.created_at) === sel.value);
    list.replaceChildren(...(f.length ? f.map((x) => row(x.o, x.c)) : [h("p", { class: "m-0 p-4 text-base text-muted" }, "Bu ayda siparişiniz yok.")]));
  };
  sel.onchange = draw;
  draw();
  wrap.append(h("section", { class: "space-y-3" },
    h("div", { class: "flex flex-wrap items-center justify-between gap-3" },
      h("h2", { class: "m-0 font-display text-xl font-semibold text-ink" }, "Siparişlerim"), sel),
    list));
}
