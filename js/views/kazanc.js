// Kazancım — satıcının bekleyen / aktarılan / iade edilen tutarları ve siparişleri.
import { h, loading, emptyState, formatPrice, icon } from "../ui.js";
import { pageTitle } from "../components.js";
import { state } from "../store.js";
import { myEarningsDetail } from "../api.js";
import { COMMISSION_RATE } from "../config.js";
import { requireAuth } from "../router.js";

const net = (gross) => Math.round(gross * (1 - COMMISSION_RATE) * 100) / 100;
const pct = Math.round(COMMISSION_RATE * 100);
const TONE = { warn: "bg-[#FFF4DC] text-[#8A5A00]", ok: "bg-[#EFF5F0] text-[#275633]", off: "bg-surface text-muted border border-line" };

function state_(o) {
  if (o.dispute_status === "acik") return ["Sorun bildirildi", "warn"];
  if (o.payout_status === "iade" || o.payment_status === "iade") return ["İade edildi", "off"];
  if (o.payout_status === "onaylandi") return ["Hesabınıza aktarıldı", "ok"];
  if (o.payment_status === "odendi") return [o.shipping_status === "kargoda" ? "Kargoda · alıcı onayı bekleniyor" : "Ödendi · kargoya verin", "warn"];
  if (o.status === "teslim_edildi") return ["Elden teslim", "ok"];
  return ["Anlaşıldı", "off"];
}

export default async function render(root) {
  if (!requireAuth("/kazanc")) return;
  root.className = "app app-wide";
  root.append(pageTitle("Kazancım", { back: "/profil" }), loading());
  const d = await myEarningsDetail().catch(() => null);
  root.replaceChildren(pageTitle("Kazancım", { back: true }));
  if (!d) {
    root.append(h("div", { class: "tw-scope rounded-2xl bg-surface border border-line p-6" }, emptyState("wallet", "Kazanç bilgisi yüklenemedi", "Bir süre sonra tekrar deneyin.")));
    return;
  }
  const card = (num, lbl, sub, tone = "") => h("div", { class: `rounded-2xl border p-4 flex flex-col gap-1 min-w-0 ${tone === "ok" ? "bg-[#EFF5F0] border-transparent" : "bg-white border-line"}` },
    h("div", { class: "text-sm text-muted" }, lbl),
    h("div", { class: `text-2xl font-bold tabular-nums ${tone === "ok" ? "text-[#275633]" : "text-wine"}` }, formatPrice(num)),
    sub ? h("div", { class: "text-xs text-muted leading-snug" }, sub) : null);
  const extra = [
    d.cash > 0 ? card(d.cash, "Elden satışlar", "Ödeme sizinle alıcı arasında") : null,
    d.refunded > 0 ? card(d.refunded, "İade edilen", "Hesabınıza geçmez") : null,
  ].filter(Boolean);

  const aside = h("div", { class: "flex flex-col gap-4 lg:order-2 lg:sticky lg:top-36" },
    h("p", { class: "text-sm text-muted leading-relaxed m-0 px-1" }, `Tutarlar, Femoria'nın online satıştan aldığı %${pct} pay düşüldükten sonraki tahmini net tutardır. Kesin tutar ödeme sağlayıcısının kaydındadır. Para, alıcı teslimi onayladığında ya da onay süresi dolduğunda aktarılır.`),
    d.disputes ? h("p", { class: "notice m-0" }, icon("alert", 20), `${d.disputes} siparişte açık sorun bildirimi var; çözülene kadar ödeme aktarılmaz.`) : null,
    state.profile && !state.profile.payout_ready
      ? h("a", { class: "flex items-center gap-3 rounded-2xl border border-wine bg-wine-soft p-4 min-h-[64px]", href: "#/odeme-hesabi" },
          h("span", { class: "text-wine shrink-0" }, icon("wallet", 24)),
          h("span", { class: "flex-1 min-w-0" }, h("strong", { class: "block text-ink" }, "Kartla ödeme almak için hesabınızı tanımlayın"), h("span", { class: "text-sm text-muted" }, "IBAN’ınızı bir kez girin; kartla yapılan satışlar hesabınıza geçsin.")),
          h("span", { class: "text-wine shrink-0" }, icon("chevron-right", 20)))
      : null
  );
  const statsEl = h("div", { class: "grid grid-cols-2 gap-3 md:grid-cols-2 xl:grid-cols-4" },
      card(net(d.pending), "Emanette bekleyen", `${d.pending_n ?? 0} sipariş · alıcı onaylayınca geçer`),
      card(net(d.released), "Hesabınıza aktarılan", `${d.released_n ?? 0} sipariş`, "ok"),
      ...extra);
  root.append(h("div", { class: "tw-scope mx-auto flex max-w-5xl flex-col gap-4 pb-6 lg:max-w-none" },
    statsEl,
    h("div", { class: "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8" },
    aside,
    h("section", { class: "flex flex-col gap-3 lg:order-1 min-w-0" },
      h("h2", { class: "font-display text-xl font-semibold text-ink m-0" }, "Satış siparişlerim"),
      d.orders?.length
        ? d.orders.map((o) => {
            const [label, tone] = state_(o);
            const online = o.payment_status !== "yok";
            return h("a", { class: "block rounded-2xl border border-line bg-white p-4 hover:border-wine transition-colors", href: `#/sohbet/${o.conversation_id}` },
              h("div", { class: "flex items-start justify-between gap-3" },
                h("div", { class: "min-w-0" },
                  h("strong", { class: "block text-[15px] leading-snug text-ink break-words" }, o.product_title),
                  h("div", { class: "text-sm text-muted mt-0.5" }, `${o.quantity} adet · ${new Date(o.created_at).toLocaleDateString("tr-TR")}`)),
                h("div", { class: "text-right shrink-0" },
                  h("strong", { class: "block text-lg tabular-nums text-ink" }, formatPrice(online ? net(o.amount) : o.amount)),
                  online ? h("div", { class: "text-xs text-muted tabular-nums" }, `brüt ${formatPrice(o.amount)}`) : null,
                  Number(o.discount_amount) > 0 ? h("div", { class: "text-xs text-muted tabular-nums" }, `kupon −${formatPrice(o.discount_amount)}`) : null)),
              h("span", { class: `inline-flex mt-2.5 px-3 py-1 rounded-full text-sm font-medium ${TONE[tone]}` }, label));
          })
        : h("div", { class: "rounded-2xl bg-surface border border-line p-6 text-center [&_p]:mx-auto [&_p]:text-center" }, emptyState("package", "Henüz satış yok", "Siparişlerin burada görünür.")),
    ))));
}
