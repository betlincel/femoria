// Sipariş işlemleri — "odeme", "odeme-sonuc" ve "zamanlayici" fonksiyonları ortak kullanır.
// Hepsi service_role istemcisiyle çalışır; yetki kontrolü çağıran fonksiyondadır.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { iyzico, price } from "./iyzico.ts";
import { couponRefundAllowed, fromCents, toCents } from "./coupon.ts";

type Db = SupabaseClient;
type Order = Record<string, any>;

const note = (db: Db, conversationId: string | null, body: string) =>
  conversationId ? db.rpc("post_system_note", { p_conversation_id: conversationId, p_body: body }) : Promise.resolve();

/** Başarısız / süresi dolan ödemede özel sipariş teklifinin ödeme kilidini kaldırır (teklif yeniden "bekliyor" olur). */
export async function releaseCheckoutOffers(db: Db, checkoutId: string) {
  const { data: rows } = await db.from("orders").select("custom_offer_id").eq("checkout_id", checkoutId).not("custom_offer_id", "is", null);
  for (const r of rows ?? []) await db.rpc("release_custom_offer", { p_offer_id: r.custom_offer_id }).then(() => {}, () => {});
}

/** Ödeme olmadıysa / iptal edildiyse bir ödemenin ayırdığı stoğu bir kez geri ekler. Özel teklifli siparişler stok ayırmaz. */
export async function releaseCheckoutStock(db: Db, checkoutId: string, onlyOrderIds?: string[]) {
  if (!onlyOrderIds) {
    // Kupon rezervasyonu serbest kalır (used_count geri düşer); ödenmiş ödemeye dokunmaz, tekrar çağrılması zararsızdır
    await db.rpc("coupon_release_checkout", { p_checkout: checkoutId }).then(() => {}, () => {});
    await releaseCheckoutOffers(db, checkoutId); // yalnız ödeme başarısız / iptalde çağrılır; ödenmiş teklife dokunmaz (SQL tarafı da korur)
    // Bütün ödeme için: yalnız bir kez (yarış durumunda ikinci çağrı bir şey yapmaz)
    const { data: claimed } = await db.from("checkouts").update({ stock_released: true })
      .eq("id", checkoutId).eq("stock_reserved", true).eq("stock_released", false).select("id");
    if (claimed?.length) await releaseOrderStock(db, checkoutId);
    // Sohbet siparişi kartla ödenmek istendi ve ödeme olmadı: sipariş ödemeden ayrılır (iptal EDİLMEZ), yeniden ödenebilir.
    // Stok yukarıda checkout_id üzerinden geri eklendiği için bağ en sonda kaldırılır.
    await db.rpc("release_order_pay_by_checkout", { p_checkout_id: checkoutId }).then(() => {}, () => {});
    return;
  }
  await releaseOrderStock(db, checkoutId, onlyOrderIds);
}

async function releaseOrderStock(db: Db, checkoutId: string, onlyOrderIds?: string[]) {
  let q = db.from("orders").select("id,product_id,quantity").eq("checkout_id", checkoutId).is("custom_offer_id", null);
  if (onlyOrderIds) q = q.in("id", onlyOrderIds);
  const { data: rows } = await q;
  const items = (rows ?? []).filter((r: Order) => r.product_id).map((r: Order) => ({ product_id: r.product_id, qty: r.quantity }));
  if (items.length) await db.rpc("release_stock", { p_items: items });
}

/** iyzico ödeme sonucunu (kayıtlı token ile) sorgular ve siparişleri işler. Tekrar çağrılması güvenlidir. */
export async function finalizeCheckout(db: Db, co: Record<string, any>): Promise<{ ok: boolean; note?: string }> {
  if (!co.iyzico_token) return { ok: co.status === "odendi" };
  if (co.status === "odendi") {
    // Ödeme kaydı "ödendi" ama bir çökme / zaman aşımı siparişleri işlemeden bıraktıysa kaldığı yerden tamamlanır
    const { count } = await db.from("orders").select("id", { count: "exact", head: true })
      .eq("checkout_id", co.id).in("payment_status", ["bekliyor", "yok"]); // "yok": sohbet siparişi kartla ödeniyor
    if (!count) {
      await db.rpc("coupon_confirm_checkout", { p_checkout: co.id }).then(() => {}, () => {}); // idempotent
      return { ok: true };
    }
  }

  let r: Record<string, any>;
  try {
    r = await iyzico("POST", "/payment/iyzipos/checkoutform/auth/ecom/detail", { conversationId: co.id, token: co.iyzico_token });
  } catch (e) {
    r = (e as any)?.iyzico ?? { errorMessage: String(e) };
  }
  // Her şey iyzico'nun yeniden sorgulanan yanıtından doğrulanır: durum, sepet, konuşma, token, tutar, para birimi
  const paid = Number(r.paidPrice ?? r.price);
  const ok = r.paymentStatus === "SUCCESS" && r.basketId === co.id && (r.fraudStatus === undefined || r.fraudStatus === 1)
    && (r.conversationId === undefined || r.conversationId === co.id)
    && (r.token === undefined || r.token === co.iyzico_token)
    && (r.currency === undefined || r.currency === "TRY")
    && Number.isFinite(paid) && Math.abs(paid - Number(co.total)) < 0.01;

  if (!ok) {
    // Ödeme sayfası hâlâ açıkken (henüz sonuç yok) dışarıdan tetiklenen bir sorgu ödemeyi "başarısız" işaretleyip
    // stoğu bırakmasın: kesin başarısızlık (FAILURE) ya da süre dolumu (45 dk) gerekir.
    const age = Date.now() - new Date(co.created_at ?? 0).getTime();
    if (r.paymentStatus !== "FAILURE" && age < 45 * 60e3) return { ok: false, note: "Ödeme henüz tamamlanmadı" };
    const { data: marked } = await db.from("checkouts")
      .update({ status: "basarisiz", error: String(r.errorMessage ?? r.paymentStatus ?? "").slice(0, 300) })
      .eq("id", co.id).eq("status", "bekliyor").select("id");
    if (marked?.length) {
      await db.from("orders").update({ status: "iptal", payment_status: "basarisiz" }).eq("checkout_id", co.id).eq("payment_status", "bekliyor");
      await releaseCheckoutStock(db, co.id);
    }
    return { ok: false, note: String(r.errorMessage ?? "") };
  }

  const now = new Date().toISOString();
  // Kayıt işaretlenirken ikinci bir çağrı geldiyse ya da önceki çağrı yarıda kaldıysa da siparişler işlenir:
  // aşağıdaki güncellemeler koşullu ("bekliyor" iken) olduğundan tekrar çalıştırmak güvenlidir (idempotent).
  await db.from("checkouts")
    .update({ status: "odendi", iyzico_payment_id: String(r.paymentId ?? ""), paid_at: now })
    .eq("id", co.id).neq("status", "odendi");

  for (const tx of r.itemTransactions ?? []) {
    const { data: o } = await db.from("orders").update({
      payment_status: "odendi", payout_status: "bekliyor", status: "anlasildi", buyer_agreed: true, seller_agreed: true, agreed_at: now,
      paid_at: now, shipping_status: "hazirlaniyor", iyzico_tx_id: String(tx.paymentTransactionId),
    }).eq("id", tx.itemId).eq("checkout_id", co.id).in("payment_status", ["bekliyor", "yok"]).select("*").maybeSingle();
    if (!o) continue;
    // Sohbet siparişi kartla ödendiyse kartı zaten sohbette var; ikinci kart eklenmez
    const { count: hasCard } = await db.from("messages").select("id", { count: "exact", head: true }).eq("order_id", o.id).eq("kind", "siparis");
    if (!hasCard) await db.from("messages").insert({ conversation_id: o.conversation_id, sender_id: o.buyer_id, kind: "siparis", body: "Sipariş kartı", order_id: o.id });
    await note(db, o.conversation_id, o.delivery === "kargo"
      ? "Ödeme alındı. Satıcı ürünü kargoya verip takip numarasını girecek."
      : "Ödeme alındı. Teslimi buradan konuşabilirsiniz; ürünü aldığınızda \"Teslim aldım\" deyin.");
    if (o.offer_id) await db.from("offers").update({ status: "kullanildi", updated_at: now }).eq("id", o.offer_id);
  }
  // Özel sipariş teklifi: ödenen siparişler için "satın alındı" (ayrı süpürme: bir önceki çağrı yarıda kaldıysa da tamamlanır; idempotent)
  const { data: paidCustom } = await db.from("orders").select("custom_offer_id").eq("checkout_id", co.id)
    .eq("payment_status", "odendi").not("custom_offer_id", "is", null);
  for (const r of paidCustom ?? []) await db.rpc("complete_custom_offer", { p_offer_id: r.custom_offer_id });
  // Kupon rezervasyonu kalıcı "kullanıldı" olur (idempotent; başarısız olursa zamanlayıcı yarım kalan ödemeyi yeniden işler)
  await db.rpc("coupon_confirm_checkout", { p_checkout: co.id }).then(() => {}, (e) => console.error("[orders] coupon_confirm", e?.message));
  return { ok: true };
}

/** Siparişi ödeme hareketi için atomik sahiplenir (onay + iade çakışmasına karşı). Alamazsa hata verir. */
async function claimPayout(db: Db, id: string) {
  const { data, error } = await db.rpc("claim_order_payout", { p_order_id: id });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Bu sipariş şu anda başka bir işlemle işleniyor ya da zaten tamamlandı.");
}
const releasePayout = (db: Db, id: string) => db.rpc("release_order_payout", { p_order_id: id }).then(() => {}, () => {});

/** iyzico ödeme hareket kimliği: istemciye görünmemesi için order_secrets'ta tutulur (migration 40); eski satırlar için sütuna da bakılır. */
async function txIdOf(db: Db, o: Order): Promise<string> {
  if (o.iyzico_tx_id) return String(o.iyzico_tx_id);
  const { data } = await db.from("order_secrets").select("iyzico_tx_id").eq("order_id", o.id).maybeSingle();
  if (!data?.iyzico_tx_id) throw new Error("Ödeme hareket kimliği bulunamadı");
  return String(data.iyzico_tx_id);
}

/** Teslim onayı: iyzico'da satıcının payını serbest bırakır. */
export async function approveOrder(db: Db, o: Order, { auto = false, admin = false }: { auto?: boolean; admin?: boolean } = {}) {
  await claimPayout(db, o.id);
  try { await iyzico("POST", "/payment/iyzipos/item/approve", { conversationId: o.id, paymentTransactionId: await txIdOf(db, o) }); }
  catch (e) { await releasePayout(db, o.id); throw e; }
  const now = new Date().toISOString();
  await db.from("orders").update({
    status: "teslim_edildi", shipping_status: "teslim_edildi", payout_status: "onaylandi", delivered_at: now, confirmed_at: now,
    auto_confirmed: auto, dispute_status: o.dispute_status === "acik" ? "kapandi" : o.dispute_status,
  }).eq("id", o.id).eq("payout_status", "isleniyor");
  await note(db, o.conversation_id, admin
    ? "Femoria ekibi sorun bildirimini inceledi. Ödeme satıcıya aktarılıyor."
    : auto
      ? "Teslim süresi dolduğu için sipariş kendiliğinden onaylandı. Ödeme satıcıya aktarılıyor."
      : "Alıcı ürünü teslim aldığını onayladı. Ödeme satıcıya aktarılıyor.");
  await db.rpc("refresh_badges", { p_user: o.seller_id }).then(() => {}, () => {});
}

/** Alıcının bu sipariş için ÖDEDİĞİ tutar (TL): liste fiyatı x adet - kupon indirimi. İade tutarı budur (indirimli ödemede fazla iade edilmez). */
export function orderPaidTl(o: Order): number {
  return fromCents(toCents(Number(o.unit_price)) * Number(o.quantity) - toCents(Number(o.discount_amount ?? 0)));
}

/** İptal + iade (alıcı, satıcı ya da süre dolduğu için otomatik). Stok geri eklenir. */
export async function refundOrder(db: Db, o: Order, { by, ip = "85.34.78.112" }: { by: "buyer" | "seller" | "auto" | "admin"; ip?: string }) {
  await claimPayout(db, o.id);
  try {
    await iyzico("POST", "/payment/refund", {
      conversationId: o.id, paymentTransactionId: await txIdOf(db, o), price: price(orderPaidTl(o)), ip, currency: "TRY",
    });
  } catch (e) { await releasePayout(db, o.id); throw e; }
  await db.from("orders").update({
    status: "iptal", payment_status: "iade", payout_status: "iade", auto_cancelled: by === "auto",
    dispute_status: o.dispute_status === "acik" ? "kapandi" : o.dispute_status,
  }).eq("id", o.id).eq("payout_status", "isleniyor");
  if (o.checkout_id) await releaseCheckoutStock(db, o.checkout_id, [o.id]);
  // Kupon hakkı: YALNIZ iyzico iadesi başarılı olduktan sonra ve yetkili yolda (satıcı iptali / süre dolumu); alıcının kendi iptalinde verilmez.
  // Idempotent ve hata verse de iadeyi bozmaz (SQL: coupon_refund_order; sayaç/limit kuralları orada).
  if (o.coupon_id && couponRefundAllowed(by)) {
    await db.rpc("coupon_refund_order", { p_order: o.id, p_by: by })
      .then((r: any) => { if (r?.error) console.error("[orders] coupon_refund", r.error.message); }, (e) => console.error("[orders] coupon_refund", e?.message));
  }
  await note(db, o.conversation_id, {
    buyer: "Alıcı siparişi iptal etti. Ödeme iade edildi.",
    seller: "Satıcı siparişi iptal etti. Ödeme iade edildi.",
    auto: "Satıcı ürünü süresinde göndermediği için sipariş iptal edildi. Ödeme iade edildi.",
    admin: "Femoria ekibi sorun bildirimini inceledi ve siparişi iptal etti. Ödeme alıcıya iade edildi.",
  }[by]);
}
