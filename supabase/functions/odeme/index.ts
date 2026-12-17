// Femoria — online ödeme (iyzico Pazaryeri / emanet). Yalnız giriş yapmış kullanıcılar çağırır.
//
// POST /functions/v1/odeme
//   { mode: "payout_setup", name, surname, gsm, address, iban, identityNumber }
//       Satıcıyı iyzico'ya "alt üye işyeri" olarak kaydeder (ya da günceller). TC ve tam IBAN saklanmaz.
//   { mode: "checkout", items: [{ product_id, qty, delivery }], address: { name, surname, phone, city, district, line }, return_url, coupon_code? }
//       Fiyatları sunucuda hesaplar, siparişleri "ödeme bekliyor" açar, iyzico ödeme sayfası adresini döndürür.
//       KUPON: istemci yalnız KODU gönderir (ya da hiç göndermez: satıcının "otomatik ilk sipariş" kuponu varsa o uygulanır).
//       İndirim coupon_quote ile veritabanında hesaplanır, coupon_reserve ile atomik rezerve edilir; iyzico'ya İNDİRİMLİ tutar gider,
//       komisyon indirimli tutar üzerinden hesaplanır (indirim satıcının payından düşer). Yalnız kartla ödeme akışında (bu mod) geçerlidir.
//       Teklif fiyatlı satırlara kupon uygulanmaz. Ödeme olmazsa rezervasyon serbest kalır (odeme-sonuc / zamanlayici).
//   { mode: "offer_checkout", offer_id, address: {...}, return_url }
//       Sohbette satıcının hazırladığı ÖZEL SİPARİŞ teklifiyle ödeme. İstemci yalnız offer_id gönderir; fiyat, kargo ve başlık
//       custom_offers tablosundan okunur. Teklif tek kullanımlık: ödeme sürerken kilitlenir, başarısızsa serbest kalır.
//       Teklifle alımda ürün stoğu AZALTILMAZ (kişiye özel üretim; ilan satışta kalır).
//   { mode: "order_checkout", order_id, address: {...}, return_url }
//       Sohbetteki SİPARİŞ KARTINI kartla öde. Yeni sipariş açılmaz: mevcut sipariş (payment_status "yok") ödemeye bağlanır.
//       İstemci yalnız order_id gönderir; tutar orders.unit_price*quantity'den sunucuda hesaplanır. Alıcı, durum, satıcının
//       "Anlaştık"ı, ürünün satışta olması, stok, satıcının ödeme hesabı ve eşzamanlı ödeme claim_order_pay ile denetlenir.
//       Ödeme olmazsa sipariş iptal EDİLMEZ; ödemeden ayrılır, yeniden ödenebilir. Başarıda odeme-sonuc aynı siparişi "odendi" yapar.
//   { mode: "confirm", order_id }  Alıcı ürünü teslim aldı → satıcının parası serbest bırakılır (iyzico onay).
//   { mode: "cancel",  order_id }  Kargoya verilmeden (alıcı) ya da teslimden önce (satıcı) iptal → para iadesi.
//   { mode: "admin_dispute", order_id, decision: "refund" | "release", note? }
//       YALNIZ YÖNETİCİ (public.admins). Açık sorun bildirimi olan siparişte karar: "refund" = refundOrder (alıcıya iade),
//       "release" = approveOrder (ödeme satıcıya). Yeni para mantığı yoktur; mevcut, test edilmiş yollar çağrılır.
//       Başarıdan sonra _admin_dispute_finish: audit kaydı + iki tarafa bildirim. Hesabı askıdaki kullanıcı checkout /
//       offer_checkout / order_checkout yapamaz (devam eden siparişin confirm / cancel işlemleri serbesttir).
//
// Gizli değerler: IYZICO_API_KEY, IYZICO_SECRET_KEY, IYZICO_BASE_URL (varsayılan: sandbox),
//                 PLATFORM_COMMISSION (varsayılan 0.10 = %10), SITE_URL (ödeme sonrası dönüş için yedek adres).

import { createClient } from "jsr:@supabase/supabase-js@2";
import { json, safeReturnUrl, withCors } from "../_shared/cors.ts";
import { iyzico, iyzicoConfigured, price } from "../_shared/iyzico.ts";
import { approveOrder, refundOrder, releaseCheckoutStock } from "../_shared/orders.ts";
import { fromCents, priceLines, sellerShareCents, toCents } from "../_shared/coupon.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const COMMISSION = (() => { const c = Number(Deno.env.get("PLATFORM_COMMISSION") ?? "0.10"); return Number.isFinite(c) ? Math.min(Math.max(c, 0), 0.5) : 0.10; })();
const SITE_URL = Deno.env.get("SITE_URL") ?? "";

const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "85.34.78.112";
const round2 = (n: number) => Math.round(n * 100) / 100;

// Kullanıcı başına hız sınırı (rate_hit: veritabanında, işlev örnekleri arasında paylaşılır). true = sınır aşıldı.
// Sınırlayıcı çalışmazsa ödeme akışı kilitlenmesin diye reddetmez, yalnız günlüğe yazar.
const LIMITS: Record<string, [number, number]> = { payout_setup: [3, 10], checkout: [6, 40], offer_checkout: [6, 40], order_checkout: [6, 40], confirm: [20, 200], cancel: [10, 60], admin_dispute: [20, 200] };
async function limited(userId: string, mode: string): Promise<boolean> {
  const lim = LIMITS[mode];
  if (!lim) return false;
  try {
    const { data, error } = await admin().rpc("rate_hit", { p_key: `u:${userId}`, p_mode: `odeme:${mode}`, p_per_min: lim[0], p_per_hour: lim[1] });
    if (!error && typeof data === "boolean") return data;
    if (error) console.error("[odeme] rate_hit:", error.message);
  } catch (e) { console.error("[odeme] rate_hit:", (e as Error).message); }
  return false;
}

// ---------- Doğrulamalar ----------
function validTc(tc: string) {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const d = [...tc].map(Number);
  const d10 = ((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d10 === d[9] && d11 === d[10];
}
function normalizeIban(raw: string) {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^TR\d{24}$/.test(iban)) return null;
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1 ? iban : null;
}
function normalizeGsm(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^0090|^90|^0/, "");
  return /^5\d{9}$/.test(d) ? `+90${d}` : null;
}
const clean = (v: unknown, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ---------- Satıcı ödeme hesabı ----------
async function payoutSetup(user: { id: string; email?: string; email_confirmed_at?: string | null }, body: Record<string, unknown>) {
  const name = clean(body.name, 60), surname = clean(body.surname, 60), address = clean(body.address, 250);
  const gsm = normalizeGsm(String(body.gsm ?? ""));
  const iban = normalizeIban(String(body.iban ?? ""));
  const tc = String(body.identityNumber ?? "").replace(/\D/g, "");
  if (name.length < 2 || surname.length < 2) return fail("Adınızı ve soyadınızı yazın.");
  if (!gsm) return fail("Cep telefonu numaranızı 05xx xxx xx xx biçiminde yazın.");
  if (address.length < 10) return fail("Adresinizi açık olarak yazın.");
  if (!iban) return fail("IBAN geçerli değil. TR ile başlayan 26 karakterli IBAN'ınızı yazın.");
  if (!validTc(tc)) return fail("T.C. kimlik numarası geçerli değil.");
  if (!user.email) return fail("Hesabınızda e-posta adresi yok.");
  // Para çıkışı (IBAN) yalnız e-postası onaylı hesaba tanımlanabilir (sahte / ele geçirilmiş hesapla ödeme yönlendirmeyi zorlaştırır)
  if (!user.email_confirmed_at) return fail("Ödeme hesabı açmak için önce e-posta adresinizi onaylayın.", 403);

  const db = admin();
  const { data: existing } = await db.from("payout_accounts").select("sub_merchant_key").eq("user_id", user.id).maybeSingle();
  const common = {
    conversationId: user.id,
    name: `${name} ${surname}`.slice(0, 100),
    email: user.email, gsmNumber: gsm, address, iban,
    contactName: name, contactSurname: surname, identityNumber: tc, currency: "TRY",
  };
  let key = existing?.sub_merchant_key as string | undefined;
  if (key) {
    await iyzico("PUT", "/onboarding/submerchant", { ...common, subMerchantKey: key });
  } else {
    const r = await iyzico("POST", "/onboarding/submerchant", { ...common, subMerchantExternalId: user.id, subMerchantType: "PERSONAL" });
    key = r.subMerchantKey;
    if (!key) throw new Error("iyzico alt üye işyeri anahtarı dönmedi");
  }
  const { error } = await db.from("payout_accounts").upsert({
    user_id: user.id, sub_merchant_key: key, contact_name: `${name} ${surname}`, iban_last4: iban.slice(-4), updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  await db.from("profiles").update({ payout_ready: true }).eq("id", user.id);
  // IBAN değişikliği hesap sahibine bildirilir (oturum ele geçirilip ödemeler başka IBAN'a yönlendirilirse fark edilsin)
  await db.rpc("notify", {
    p_user: user.id, p_kind: "odeme_hesabi", p_subject: "Ödeme hesabınız güncellendi",
    p_body: `Ödeme hesabınız (IBAN'ın son 4 hanesi: ${iban.slice(-4)}) ${existing ? "güncellendi" : "tanımlandı"}. Bu işlemi siz yapmadıysanız hemen şifrenizi değiştirin ve bize yazın.`,
    p_link: "/odeme-hesabi",
  }).then(() => {}, () => {});
  return json({ ok: true, iban_last4: iban.slice(-4) });
}

// ---------- Ödeme başlat ----------
type Item = { product_id: string; qty: number; delivery: "elden" | "kargo" };

async function checkout(req: Request, user: { id: string; email?: string; created_at?: string }, body: Record<string, unknown>) {
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  const parsed: Item[] = rawItems.map((i: any) => ({
    product_id: String(i?.product_id ?? "").toLowerCase(), qty: Math.min(99, Math.max(1, Math.round(Number(i?.qty) || 1))),
    delivery: (i?.delivery === "kargo" ? "kargo" : "elden") as Item["delivery"],
  })).filter((i) => /^[0-9a-f-]{36}$/i.test(i.product_id));
  // Aynı ürün birden çok satırda gelirse birleştirilir (tek teklifle iki satırda indirim alınmasın)
  const byProduct = new Map<string, Item>();
  for (const i of parsed) {
    const e = byProduct.get(i.product_id);
    if (e) e.qty = Math.min(99, e.qty + i.qty); else byProduct.set(i.product_id, { ...i });
  }
  const items: Item[] = [...byProduct.values()];
  if (!items.length) return fail("Sepetiniz boş.");

  const a = (body.address ?? {}) as Record<string, unknown>;
  const addr = {
    name: clean(a.name, 60), surname: clean(a.surname, 60), phone: normalizeGsm(String(a.phone ?? "")),
    city: clean(a.city, 40), district: clean(a.district, 60), line: clean(a.line, 250),
  };
  if (addr.name.length < 2 || addr.surname.length < 2) return fail("Teslimat için ad ve soyad yazın.");
  if (!addr.phone) return fail("Cep telefonu numaranızı 05xx xxx xx xx biçiminde yazın.");
  if (!addr.city || !addr.district || addr.line.length < 10) return fail("İl, ilçe ve açık adresi yazın.");

  const db = admin();
  // Stok kilitleme kötüye kullanımına karşı: aynı alıcının aynı anda açık ödeme sayısı sınırlı
  const { count: pending } = await db.from("checkouts").select("id", { count: "exact", head: true })
    .eq("buyer_id", user.id).eq("status", "bekliyor").gte("created_at", new Date(Date.now() - 45 * 60e3).toISOString());
  if ((pending ?? 0) >= 5) return fail("Tamamlanmamış çok sayıda ödemeniz var. Biraz bekleyip tekrar deneyin.", 429);
  const ids = [...new Set(items.map((i) => i.product_id))];
  const { data: products, error: pe } = await db.from("products")
    .select("id,title,price,category,delivery,status,seller_id,stock").in("id", ids);
  if (pe) throw pe;
  const sellers = [...new Set((products ?? []).map((p) => p.seller_id))];
  const [{ data: accounts }, { data: offers }, { data: cats }] = await Promise.all([
    db.from("payout_accounts").select("user_id,sub_merchant_key").in("user_id", sellers),
    db.from("offers").select("id,product_id,amount,expires_at").eq("buyer_id", user.id).eq("status", "kabul").in("product_id", ids),
    db.from("categories").select("slug,name"),
  ]);
  const keyOf = Object.fromEntries((accounts ?? []).map((r) => [r.user_id, r.sub_merchant_key]));
  const catName = Object.fromEntries((cats ?? []).map((c) => [c.slug, c.name]));

  const lines: Array<{ item: Item; p: any; unit: number; offerId: string | null }> = [];
  for (const item of items) {
    const p = (products ?? []).find((x) => x.id === item.product_id);
    if (!p || p.status !== "satista") return fail("Sepetinizdeki bir ürün artık satışta değil. Sepeti yenileyin.");
    if (p.seller_id === user.id) return fail(`"${p.title}" sizin ürününüz; satın alamazsınız.`);
    if (!keyOf[p.seller_id]) return fail(`"${p.title}" satıcısı henüz online ödeme almıyor.`);
    if (p.delivery !== "ikisi" && p.delivery !== item.delivery) item.delivery = p.delivery;
    const { data: blocked } = await db.rpc("is_blocked_between", { a: user.id, b: p.seller_id }).then((r) => r, () => ({ data: false }));
    if (blocked === true) return fail(`"${p.title}" satıcısıyla alışveriş yapamazsınız.`);
    const offer = (offers ?? []).find((o) => o.product_id === p.id && (!o.expires_at || new Date(o.expires_at) > new Date()));
    if (offer) { // teklif tek kullanımlık: bu teklifle açık/ödenmiş başka sipariş varsa tekrar kullanılamaz
      const { count: used } = await db.from("orders").select("id", { count: "exact", head: true })
        .eq("offer_id", offer.id).in("payment_status", ["bekliyor", "odendi"]);
      if ((used ?? 0) > 0) return fail(`"${p.title}" için teklifle başlatılmış bir ödeme zaten var. Birkaç dakika sonra tekrar deneyin.`, 409);
    }
    if (offer && item.qty !== 1) return fail(`"${p.title}" teklif fiyatıyla yalnız 1 adet alınabilir.`);
    if (Number(p.stock ?? 1) < item.qty) return fail(`"${p.title}" için stokta ${p.stock ?? 0} adet kaldı. Sepetteki adedi azaltın.`);
    lines.push({ item, p, unit: offer ? Math.min(Number(offer.amount), Number(p.price)) : Number(p.price), offerId: offer?.id ?? null });
  }
  if (lines.some((l) => l.unit <= 0)) return fail("Ücretsiz ürünler online ödemeyle alınamaz; satıcıya yazın.");

  // ---- Kupon: istemciden yalnız KOD gelir; indirimi veritabanı hesaplar (teklif fiyatlı satırlar dışında) ----
  const couponCode = clean(body.coupon_code, 40).toUpperCase();
  const quoteItems = lines.filter((l) => !l.offerId).map((l) => ({ product_id: l.p.id, qty: l.item.qty, unit: l.unit }));
  let coupon: { id: string; sellerId: string; discountCents: number } | null = null;
  if (quoteItems.length) {
    const { data: q, error: qe } = await db.rpc("coupon_quote", { p_user: user.id, p_code: couponCode, p_items: quoteItems });
    if (qe) throw qe;
    if (q?.valid && q.coupon_id && q.seller_id) {
      const dc = toCents(Number(q.discount));
      if (Number.isInteger(dc) && dc > 0) coupon = { id: q.coupon_id, sellerId: q.seller_id, discountCents: dc };
    } else if (couponCode) {
      return fail(String(q?.message || "Bu kod geçersiz"), 409); // girilen kod geçersizse sessizce tam fiyata ödetilmez
    }
  } else if (couponCode) return fail("Kupon, teklif fiyatlı ürünlerde geçerli değildir.", 409);

  // Tüm tutarlar kuruş (tam sayı) üzerinden: satır toplamlarının toplamı iyzico sepetiyle BİREBİR eşit
  let priced: ReturnType<typeof priceLines>;
  try {
    priced = priceLines(lines.map((l) => ({
      id: l.p.id, unitCents: toCents(l.unit), qty: l.item.qty, eligible: !!coupon && !l.offerId && l.p.seller_id === coupon.sellerId,
    })), coupon?.discountCents ?? 0);
  } catch (e) {
    return fail(coupon ? "Kupon bu sepette uygulanamıyor; kuponu kaldırıp yeniden deneyin." : `${(e as Error).message}. Ürünler online ödenemiyor; satıcıya yazın.`, 409);
  }
  const total = fromCents(priced.totalCents);
  const pricedOf = (productId: string) => priced.lines.find((x) => x.id === productId)!;

  const shipping = { ...addr, country: "Türkiye" };
  const returnUrl = safeReturnUrl(body.return_url, SITE_URL);
  const { data: co, error: ce } = await db.from("checkouts")
    .insert({ buyer_id: user.id, total, shipping_address: shipping, return_url: returnUrl }).select("id").single();
  if (ce) throw ce;

  // Kuponu ATOMİK rezerve et (eşzamanlı ödemeler son hakkı birlikte alamaz). Ödeme olmazsa serbest bırakılır.
  if (coupon) {
    const { error: re } = await db.rpc("coupon_reserve", { p_coupon: coupon.id, p_user: user.id, p_checkout: co.id, p_amount: fromCents(coupon.discountCents) });
    if (re) {
      await db.from("checkouts").update({ status: "basarisiz", error: String(re.message).slice(0, 300) }).eq("id", co.id);
      if (/^KUPON:/.test(String(re.message))) return fail(String(re.message).replace(/^KUPON:\s*/, ""), 409);
      throw re;
    }
  }

  // Stok ayır (hepsi ya da hiçbiri): aynı ürün iki kişiye satılmasın
  const { error: se } = await db.rpc("reserve_stock", { p_items: lines.map((l) => ({ product_id: l.p.id, qty: l.item.qty })) });
  if (se) {
    await db.from("checkouts").update({ status: "basarisiz", error: String(se.message).slice(0, 300) }).eq("id", co.id);
    await db.rpc("coupon_release_checkout", { p_checkout: co.id }).then(() => {}, () => {});
    const stokHatasi = /^STOK:/.test(String(se.message));
    if (!stokHatasi) console.error("[odeme] reserve_stock", se.message);
    return fail((stokHatasi ? String(se.message).replace(/^STOK:\s*/, "") : "Stok ayrılamadı") + ". Sepetinizi yenileyin.", 409);
  }
  await db.from("checkouts").update({ stock_reserved: true }).eq("id", co.id);

  // Her ürün için sohbet (satıcıyla yazışma) ve "ödeme bekliyor" siparişi
  const basketItems = [];
  try {
  for (const l of lines) {
    const { data: conv, error: cvErr } = await db.from("conversations")
      .upsert({ product_id: l.p.id, buyer_id: user.id, seller_id: l.p.seller_id }, { onConflict: "product_id,buyer_id" })
      .select("id").single();
    if (cvErr) throw cvErr;
    const { data: order, error: oe } = await db.from("orders").insert({
      conversation_id: conv.id, product_id: l.p.id, buyer_id: user.id, seller_id: l.p.seller_id,
      quantity: l.item.qty, unit_price: l.unit, delivery: l.item.delivery, buyer_agreed: true,
      status: "teklif", payment_status: "bekliyor", checkout_id: co.id, offer_id: l.offerId,
      coupon_id: pricedOf(l.p.id).discountCents > 0 ? coupon!.id : null, discount_amount: fromCents(pricedOf(l.p.id).discountCents),
      shipping_address: l.item.delivery === "kargo" ? shipping : null, created_by: user.id,
    }).select("id").single();
    if (oe) throw oe;
    // iyzico sepet satırı = İNDİRİMLİ ödenen tutar; komisyon bu tutar üzerinden, indirim satıcının payından düşer
    const pl = pricedOf(l.p.id);
    basketItems.push({
      id: order.id, name: String(l.p.title).slice(0, 100), category1: catName[l.p.category] || "El emeği",
      itemType: "PHYSICAL", price: price(fromCents(pl.paidCents)),
      subMerchantKey: keyOf[l.p.seller_id], subMerchantPrice: price(fromCents(sellerShareCents(pl.paidCents, COMMISSION))),
    });
  }
  // Son denetim: iyzico'ya giden sepet satırlarının toplamı = ödenecek toplam (kuruş kuruş); değilse hiçbir şey gönderilmez
  if (basketItems.reduce((s, b) => s + toCents(Number(b.price)), 0) !== priced.totalCents) throw new Error("Sepet toplamı tutarsız");
  } catch (e) {
    await db.from("checkouts").update({ status: "basarisiz", error: String((e as Error).message).slice(0, 300) }).eq("id", co.id);
    await db.from("orders").update({ status: "iptal", payment_status: "basarisiz" }).eq("checkout_id", co.id);
    await db.rpc("release_stock", { p_items: lines.map((l) => ({ product_id: l.p.id, qty: l.item.qty })) });
    await db.from("checkouts").update({ stock_released: true }).eq("id", co.id);
    await db.rpc("coupon_release_checkout", { p_checkout: co.id }).then(() => {}, () => {});
    throw e;
  }

  const fullAddress = `${addr.line}, ${addr.district}/${addr.city}`;
  const iyzAddress = { contactName: `${addr.name} ${addr.surname}`, city: addr.city, country: "Turkey", address: fullAddress };
  try {
    const r = await iyzico("POST", "/payment/iyzipos/checkoutform/initialize/auth/ecom", {
      conversationId: co.id, price: price(total), paidPrice: price(total), currency: "TRY",
      basketId: co.id, paymentGroup: "PRODUCT", enabledInstallments: [1],
      callbackUrl: `${SUPABASE_URL}/functions/v1/odeme-sonuc?c=${co.id}`,
      buyer: {
        id: user.id, name: addr.name, surname: addr.surname, gsmNumber: addr.phone, email: user.email || "alici@femoria.local",
        identityNumber: "11111111111", // alıcının TC'si istenmez (iyzico'nun önerdiği yer tutucu)
        registrationAddress: fullAddress, city: addr.city, country: "Turkey", ip: clientIp(req),
      },
      shippingAddress: iyzAddress, billingAddress: iyzAddress, basketItems,
    });
    await db.from("checkouts").update({ iyzico_token: r.token }).eq("id", co.id);
    return json({ checkout_id: co.id, payment_page_url: r.paymentPageUrl, token: r.token });
  } catch (e) {
    await db.from("checkouts").update({ status: "basarisiz", error: String((e as Error).message).slice(0, 300) }).eq("id", co.id);
    await db.from("orders").update({ status: "iptal", payment_status: "basarisiz" }).eq("checkout_id", co.id);
    await releaseCheckoutStock(db, co.id);
    throw e;
  }
}

// ---------- Özel sipariş teklifiyle ödeme ----------
async function offerCheckout(req: Request, user: { id: string; email?: string }, body: Record<string, unknown>) {
  const offerId = String(body.offer_id ?? "").toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(offerId)) return fail("Teklif bulunamadı.", 404);

  const a = (body.address ?? {}) as Record<string, unknown>;
  const addr = {
    name: clean(a.name, 60), surname: clean(a.surname, 60), phone: normalizeGsm(String(a.phone ?? "")),
    city: clean(a.city, 40), district: clean(a.district, 60), line: clean(a.line, 250),
  };
  if (addr.name.length < 2 || addr.surname.length < 2) return fail("Teslimat için ad ve soyad yazın.");
  if (!addr.phone) return fail("Cep telefonu numaranızı 05xx xxx xx xx biçiminde yazın.");
  if (!addr.city || !addr.district || addr.line.length < 10) return fail("İl, ilçe ve açık adresi yazın.");

  const db = admin();
  const { count: pending } = await db.from("checkouts").select("id", { count: "exact", head: true })
    .eq("buyer_id", user.id).eq("status", "bekliyor").gte("created_at", new Date(Date.now() - 45 * 60e3).toISOString());
  if ((pending ?? 0) >= 5) return fail("Tamamlanmamış çok sayıda ödemeniz var. Biraz bekleyip tekrar deneyin.", 429);

  // Her şey sunucudaki kayıttan okunur; alıcının kendisi mi, satıcı ödeme alabiliyor mu?
  const { data: offer } = await db.from("custom_offers").select("*").eq("id", offerId).maybeSingle();
  if (!offer || offer.buyer_id !== user.id) return fail("Teklif bulunamadı.", 404);
  const { data: acc } = await db.from("payout_accounts").select("sub_merchant_key").eq("user_id", offer.seller_id).maybeSingle();
  if (!acc?.sub_merchant_key) return fail("Bu satıcı henüz online ödeme almıyor.");
  const { data: blocked } = await db.rpc("is_blocked_between", { a: user.id, b: offer.seller_id }).then((r) => r, () => ({ data: false }));
  if (blocked === true) return fail("Bu satıcıyla alışveriş yapamazsınız.");
  const { data: cv } = await db.from("conversations").select("id,buyer_id,seller_id").eq("id", offer.conversation_id).maybeSingle();
  if (!cv || cv.buyer_id !== user.id || cv.seller_id !== offer.seller_id) return fail("Teklif bulunamadı.", 404);

  // Teklifi kilitle: bekliyor + süresi dolmamış olmalı (sunucu saati). Hata iletileri "TEKLIF:" ile başlar.
  const { data: claimed, error: ce0 } = await db.rpc("claim_custom_offer", { p_offer_id: offerId, p_buyer: user.id });
  if (ce0) {
    const m = String(ce0.message ?? "");
    if (/^TEKLIF:/.test(m)) return fail(m.replace(/^TEKLIF:\s*/, "") + ".", 409);
    throw new Error(m);
  }
  const o = claimed as Record<string, any>;
  const shipFee = o.shipping_mode === "alici" ? Number(o.shipping_fee) : 0;
  const unit = round2(Number(o.price) + shipFee);
  const delivery: "elden" | "kargo" = o.shipping_mode === "elden" ? "elden" : "kargo";
  if (!(unit >= 1)) { await db.rpc("release_custom_offer", { p_offer_id: offerId }); return fail("Teklif tutarı geçersiz."); }
  const itemTitle = String(o.title).slice(0, 100);

  const shipping = { ...addr, country: "Türkiye" };
  const returnUrl = safeReturnUrl(body.return_url, SITE_URL);
  let coId: string | null = null;
  const basketItems: Record<string, unknown>[] = [];
  try {
    const { data: co, error: ce } = await db.from("checkouts")
      .insert({ buyer_id: user.id, total: unit, shipping_address: shipping, return_url: returnUrl }).select("id").single();
    if (ce) throw ce;
    coId = co.id;
    const { data: cat } = o.product_id ? await db.from("products").select("category").eq("id", o.product_id).maybeSingle() : { data: null };
    const { data: cats } = await db.from("categories").select("slug,name");
    const catName = (cats ?? []).find((c: any) => c.slug === cat?.category)?.name || "El emeği";
    const { data: order, error: oe } = await db.from("orders").insert({
      conversation_id: o.conversation_id, product_id: o.product_id, buyer_id: user.id, seller_id: o.seller_id,
      quantity: 1, unit_price: unit, delivery, buyer_agreed: true, status: "teklif", payment_status: "bekliyor",
      checkout_id: coId, custom_offer_id: o.id, item_title: itemTitle,
      shipping_address: delivery === "kargo" ? shipping : null, created_by: user.id,
    }).select("id").single();
    if (oe) throw oe;
    basketItems.push({
      id: order.id, name: itemTitle, category1: catName, itemType: "PHYSICAL", price: price(unit),
      subMerchantKey: acc.sub_merchant_key, subMerchantPrice: price(round2(unit * (1 - COMMISSION))),
    });

    const fullAddress = `${addr.line}, ${addr.district}/${addr.city}`;
    const iyzAddress = { contactName: `${addr.name} ${addr.surname}`, city: addr.city, country: "Turkey", address: fullAddress };
    const r = await iyzico("POST", "/payment/iyzipos/checkoutform/initialize/auth/ecom", {
      conversationId: coId, price: price(unit), paidPrice: price(unit), currency: "TRY",
      basketId: coId, paymentGroup: "PRODUCT", enabledInstallments: [1],
      callbackUrl: `${SUPABASE_URL}/functions/v1/odeme-sonuc?c=${coId}`,
      buyer: {
        id: user.id, name: addr.name, surname: addr.surname, gsmNumber: addr.phone, email: user.email || "alici@femoria.local",
        identityNumber: "11111111111", registrationAddress: fullAddress, city: addr.city, country: "Turkey", ip: clientIp(req),
      },
      shippingAddress: iyzAddress, billingAddress: iyzAddress, basketItems,
    });
    await db.from("checkouts").update({ iyzico_token: r.token }).eq("id", coId);
    return json({ checkout_id: coId, payment_page_url: r.paymentPageUrl, token: r.token });
  } catch (e) {
    // Yarım kalan ödeme teklifi kilitli bırakmasın: sipariş iptal, teklif yeniden "bekliyor"
    if (coId) {
      await db.from("checkouts").update({ status: "basarisiz", error: String((e as Error).message).slice(0, 300) }).eq("id", coId);
      await db.from("orders").update({ status: "iptal", payment_status: "basarisiz" }).eq("checkout_id", coId);
    }
    await db.rpc("release_custom_offer", { p_offer_id: offerId });
    throw e;
  }
}

// ---------- Sohbet sipariş kartını kartla öde ----------
async function orderCheckout(req: Request, user: { id: string; email?: string }, body: Record<string, unknown>) {
  const orderId = String(body.order_id ?? "").toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(orderId)) return fail("Sipariş bulunamadı.", 404);

  const a = (body.address ?? {}) as Record<string, unknown>;
  const addr = {
    name: clean(a.name, 60), surname: clean(a.surname, 60), phone: normalizeGsm(String(a.phone ?? "")),
    city: clean(a.city, 40), district: clean(a.district, 60), line: clean(a.line, 250),
  };
  if (addr.name.length < 2 || addr.surname.length < 2) return fail("Teslimat için ad ve soyad yazın.");
  if (!addr.phone) return fail("Cep telefonunuzu 05xx xxx xx xx biçiminde yazın.");
  if (!addr.city || !addr.district || addr.line.length < 10) return fail("İl, ilçe ve açık adresi yazın.");

  const db = admin();
  const { count: pending } = await db.from("checkouts").select("id", { count: "exact", head: true })
    .eq("buyer_id", user.id).eq("status", "bekliyor").gte("created_at", new Date(Date.now() - 45 * 60e3).toISOString());
  if ((pending ?? 0) >= 5) return fail("Tamamlanmamış çok sayıda ödemeniz var. Biraz bekleyip tekrar deneyin.", 429);

  // Her şey sunucudaki sipariş kaydından okunur; yetki ve uygunluğun asıl denetimi claim_order_pay'dedir (satır kilidiyle)
  const { data: ord } = await db.from("orders").select("id,buyer_id,seller_id,product_id,quantity,unit_price").eq("id", orderId).maybeSingle();
  if (!ord || ord.buyer_id !== user.id) return fail("Sipariş bulunamadı.", 404);
  const { data: acc } = await db.from("payout_accounts").select("sub_merchant_key").eq("user_id", ord.seller_id).maybeSingle();
  if (!acc?.sub_merchant_key) return fail("Bu satıcı henüz online ödeme almıyor.");
  const { data: prod } = ord.product_id
    ? await db.from("products").select("title,category,status,stock").eq("id", ord.product_id).maybeSingle() : { data: null };
  if (!prod) return fail("Bu ürün satıcı tarafından kaldırıldı.", 409);
  const total = round2(Number(ord.unit_price) * Number(ord.quantity)); // istemciden hiçbir tutar alınmaz
  if (!(total >= 1)) return fail("Ücretsiz / 1 TL altı siparişler online ödenemez; satıcıya yazın.");
  // Stok kuralı sepetle aynı: online ödemede stok ödeme başlarken ayrılır (elden sipariş kartı stok düşmezdi)
  if (prod.status !== "satista") return fail("Bu ürün artık satışta değil.", 409);
  if (Number(prod.stock ?? 1) < Number(ord.quantity)) return fail(`Stokta ${prod.stock ?? 0} adet kaldı. Sipariş adedini azaltmak için satıcıyla konuşun.`, 409);
  const { data: cat } = await db.from("categories").select("name").eq("slug", prod.category).maybeSingle();

  const shipping = { ...addr, country: "Türkiye" };
  const returnUrl = safeReturnUrl(body.return_url, SITE_URL);
  const { data: co, error: ce } = await db.from("checkouts")
    .insert({ buyer_id: user.id, total, shipping_address: shipping, return_url: returnUrl }).select("id").single();
  if (ce) throw ce;
  const coId = co.id as string;
  const abort = async (why: string) => {
    await db.from("checkouts").update({ status: "basarisiz", error: why.slice(0, 300) }).eq("id", coId);
    await releaseCheckoutStock(db, coId); // stok geri + siparişi ödemeden ayır (iptal etmez)
  };

  try {
    // Siparişi atomik sahiplen: eşzamanlı ikinci ödeme, ödenmiş/iptal sipariş, ürün/satıcı uygunsuzluğu burada elenir
    const { data: claimed, error: ce0 } = await db.rpc("claim_order_pay", {
      p_order_id: orderId, p_buyer: user.id, p_checkout_id: coId, p_total: total, p_shipping: shipping,
    });
    if (ce0) {
      const m = String(ce0.message ?? "");
      await abort(m);
      if (/^SIPARIS:/.test(m)) return fail(m.replace(/^SIPARIS:\s*/, "") + ".", 409);
      throw new Error(m);
    }
    const o = claimed as Record<string, any>;

    // Stok ayır (ödeme olmazsa releaseCheckoutStock geri ekler)
    const { error: se } = await db.rpc("reserve_stock", { p_items: [{ product_id: o.product_id, qty: o.quantity }] });
    if (se) {
      const stokHatasi = /^STOK:/.test(String(se.message));
      if (!stokHatasi) console.error("[odeme] reserve_stock", se.message);
      await abort(String(se.message));
      return fail((stokHatasi ? String(se.message).replace(/^STOK:\s*/, "") : "Stok ayrılamadı") + ".", 409);
    }
    await db.from("checkouts").update({ stock_reserved: true }).eq("id", coId);

    const fullAddress = `${addr.line}, ${addr.district}/${addr.city}`;
    const iyzAddress = { contactName: `${addr.name} ${addr.surname}`, city: addr.city, country: "Turkey", address: fullAddress };
    const basketItems = [{
      id: o.id, name: String(prod.title).slice(0, 100), category1: cat?.name || "El emeği", itemType: "PHYSICAL", price: price(total),
      subMerchantKey: acc.sub_merchant_key, subMerchantPrice: price(round2(total * (1 - COMMISSION))),
    }];
    const r = await iyzico("POST", "/payment/iyzipos/checkoutform/initialize/auth/ecom", {
      conversationId: coId, price: price(total), paidPrice: price(total), currency: "TRY",
      basketId: coId, paymentGroup: "PRODUCT", enabledInstallments: [1],
      callbackUrl: `${SUPABASE_URL}/functions/v1/odeme-sonuc?c=${coId}`,
      buyer: {
        id: user.id, name: addr.name, surname: addr.surname, gsmNumber: addr.phone, email: user.email || "alici@femoria.local",
        identityNumber: "11111111111", registrationAddress: fullAddress, city: addr.city, country: "Turkey", ip: clientIp(req),
      },
      shippingAddress: iyzAddress, billingAddress: iyzAddress, basketItems,
    });
    await db.from("checkouts").update({ iyzico_token: r.token }).eq("id", coId);
    return json({ checkout_id: coId, payment_page_url: r.paymentPageUrl, token: r.token });
  } catch (e) {
    await abort((e as Error).message); // abort yinelenirse zararsız: stok bir kez, bağ kaldırma idempotent
    throw e;
  }
}

// ---------- Teslim onayı: satıcının parasını serbest bırak ----------
async function confirm(user: { id: string }, body: Record<string, unknown>) {
  const db = admin();
  const { data: o } = await db.from("orders").select("*").eq("id", String(body.order_id ?? "")).maybeSingle();
  if (!o || o.buyer_id !== user.id) return fail("Sipariş bulunamadı.", 404);
  if (o.payment_status !== "odendi" || o.payout_status !== "bekliyor" || o.status === "iptal") return fail("Bu sipariş onaylanamaz.");
  // Satıcı ürünü kargoya vermeden / teslime hazırlamadan alıcı onaylayamaz (ödeme erkenden satıcıya geçmesin)
  if (o.shipping_status !== "kargoda") return fail("Satıcı ürünü henüz hazırlamadı. Teslime hazır olunca \"Teslim aldım\" diyebilirsiniz.");
  await approveOrder(db, o);
  return json({ ok: true });
}

// ---------- İptal ve iade ----------
async function cancel(req: Request, user: { id: string }, body: Record<string, unknown>) {
  const db = admin();
  const { data: o } = await db.from("orders").select("*").eq("id", String(body.order_id ?? "")).maybeSingle();
  if (!o || (o.buyer_id !== user.id && o.seller_id !== user.id)) return fail("Sipariş bulunamadı.", 404);
  if (o.payment_status !== "odendi" || o.payout_status !== "bekliyor" || o.status === "iptal") return fail("Bu sipariş iptal edilemez.");
  if (o.buyer_id === user.id && o.shipping_status === "kargoda") return fail("Ürün kargoya verildi; iptal için satıcıya yazın.");
  await refundOrder(db, o, { by: o.buyer_id === user.id ? "buyer" : "seller", ip: clientIp(req) });
  return json({ ok: true });
}

// ---------- Yönetici: sorun bildirimi kararı (iade / satıcıya öde) ----------
async function adminDispute(req: Request, user: { id: string }, body: Record<string, unknown>) {
  const db = admin();
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!adm) return fail("Bu işlem için yetkiniz yok.", 403);
  const decision = body.decision === "refund" ? "refund" : body.decision === "release" ? "release" : null;
  if (!decision) return fail("Karar seçilmedi.");
  const note = clean(body.note, 500);
  const { data: o } = await db.from("orders").select("*").eq("id", String(body.order_id ?? "")).maybeSingle();
  if (!o) return fail("Sipariş bulunamadı.", 404);
  if (o.dispute_status !== "acik") return fail("Bu siparişte açık bir sorun bildirimi yok.");
  if (o.payment_status !== "odendi" || o.payout_status !== "bekliyor" || o.status === "iptal" || o.status === "teslim_edildi") {
    return fail("Bu siparişin ödemesi artık işlem görmüyor (iade edilmiş, aktarılmış ya da işleniyor olabilir).");
  }
  if (decision === "refund") await refundOrder(db, o, { by: "admin", ip: clientIp(req) });
  else await approveOrder(db, o, { admin: true });
  // Para hareketi tamamlandı; kayıt/bildirim hata verse bile işlem geri alınamaz, yöneticiye bildirilir
  const { error } = await db.rpc("_admin_dispute_finish", {
    p_actor: user.id, p_order: o.id, p_action: decision === "refund" ? "dispute_refund" : "dispute_release", p_note: note || null,
  });
  if (error) { console.error("[odeme] admin_dispute finish", error.message); return json({ ok: true, warning: "İşlem yapıldı ama kayıt/bildirim yazılamadı." }); }
  return json({ ok: true });
}

// Askıdaki hesap yeni ödeme başlatamaz (sunucuda ayrıca orders/coupon tetikleyicileri de engeller)
async function suspendedGuard(userId: string): Promise<Response | null> {
  const { data } = await admin().rpc("is_suspended", { p_user: userId });
  return data === true ? fail("Hesabınız askıya alındığı için yeni sipariş veremezsiniz.", 403) : null;
}

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") return fail("Yalnız POST", 405);
  if (!iyzicoConfigured()) return fail("Online ödeme henüz açılmadı (iyzico anahtarları tanımlı değil).", 503);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await admin().auth.getUser(token);
  if (!user) return fail("Giriş yapmanız gerekiyor.", 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fail("Geçersiz istek"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Geçersiz istek");

  if (await limited(user.id, String(body.mode ?? ""))) return fail("Çok sık işlem yaptınız. Biraz bekleyip tekrar deneyin.", 429);

  try {
    if (body.mode === "checkout" || body.mode === "offer_checkout" || body.mode === "order_checkout" || body.mode === "payout_setup") {
      // Vitrin modu: veritabanındaki app_flags.payments_enabled kapalıysa yeni ödeme / ödeme hesabı açılmaz (docs/vitrin-modu.md)
      const { data: on } = await admin().rpc("payments_enabled");
      if (on !== true) return fail("Kartla ödeme şu an kapalı. Siparişinizi satıcıya gönderebilirsiniz.", 403);
    }
    if (body.mode === "checkout" || body.mode === "offer_checkout" || body.mode === "order_checkout") {
      const blocked = await suspendedGuard(user.id);
      if (blocked) return blocked;
    }
    switch (body.mode) {
      case "payout_setup": return await payoutSetup(user, body);
      case "checkout": return await checkout(req, user, body);
      case "offer_checkout": return await offerCheckout(req, user, body);
      case "order_checkout": return await orderCheckout(req, user, body);
      case "confirm": return await confirm(user, body);
      case "cancel": return await cancel(req, user, body);
      case "admin_dispute": return await adminDispute(req, user, body);
      default: return fail("Bilinmeyen işlem");
    }
  } catch (e) {
    console.error("[odeme]", body.mode, (e as Error)?.message, (e as any)?.iyzico?.errorCode ?? ""); // istek gövdesi / iyzico yanıtı (kişisel veri) günlüğe yazılmaz
    // Yalnız iyzico'nun kullanıcıya uygun hata iletisi gösterilir; veritabanı/iç hata ayrıntısı sızdırılmaz
    const msg = (e as any)?.iyzico?.errorMessage || "Ödeme işlemi şu an yapılamıyor";
    return json({ error: `Ödeme işlemi yapılamadı: ${msg}` }, 502);
  }
}));
