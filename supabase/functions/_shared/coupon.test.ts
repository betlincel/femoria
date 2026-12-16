// deno test supabase/functions/_shared/coupon.test.ts   ya da   node supabase/functions/_shared/coupon.test.ts
import assert from "node:assert/strict";
import { canRestoreCoupon, couponRefundAllowed, isValidNewCouponCode, maxFixedCouponCents, priceLines, sellerShareCents, toCents } from "./coupon.ts";

const test: (name: string, fn: () => void) => void =
  (globalThis as any).Deno?.test ? (n, f) => (globalThis as any).Deno.test(n, f) : (await import("node:test")).test;

test("örnek: 1000 TL ürün, %10 kupon -> 900 TL; %10 komisyon 900 üzerinden, satıcı 810", () => {
  const r = priceLines([{ id: "a", unitCents: 100000, qty: 1, eligible: true }], 10000);
  assert.equal(r.totalCents, 90000);
  assert.equal(r.lines[0].paidCents, 90000);
  assert.equal(sellerShareCents(90000, 0.10), 81000);
});

test("indirim yalnız uygun satırlara; diğer satıcı / teklif satırı aynen kalır", () => {
  const r = priceLines([
    { id: "a", unitCents: 20000, qty: 1, eligible: true },
    { id: "b", unitCents: 30000, qty: 1, eligible: true },
    { id: "c", unitCents: 50000, qty: 1, eligible: false },
  ], 5000);
  assert.deepEqual(r.lines.map((l) => l.discountCents), [2000, 3000, 0]);
  assert.equal(r.totalCents, 95000);
});

test("kuruş artığı en büyük uygun satıra eklenir; toplamlar tutar", () => {
  const r = priceLines([
    { id: "a", unitCents: 333, qty: 1, eligible: true },
    { id: "b", unitCents: 333, qty: 1, eligible: true },
    { id: "c", unitCents: 334, qty: 1, eligible: true },
  ], 101);
  assert.equal(r.lines.reduce((s, l) => s + l.discountCents, 0), 101);
  assert.equal(r.lines.reduce((s, l) => s + l.paidCents, 0), r.totalCents);
  assert.equal(r.totalCents, 1000 - 101);
});

test("rastgele: toplam = brüt - indirim, her satır >= 1 kuruş, satıcı payı <= ödenen", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 3000; i++) {
    const n = 1 + Math.floor(rnd() * 5);
    const lines = Array.from({ length: n }, (_, k) => ({ id: String(k), unitCents: 100 + Math.floor(rnd() * 200000), qty: 1 + Math.floor(rnd() * 4), eligible: rnd() < 0.8 }));
    if (!lines.some((l) => l.eligible)) lines[0].eligible = true;
    const eligTotal = lines.filter((l) => l.eligible).reduce((s, l) => s + l.unitCents * l.qty, 0);
    const nElig = lines.filter((l) => l.eligible).length;
    const cap = eligTotal - 100 * nElig; // SQL'in uyguladığı tavan
    if (cap <= 0) continue;
    const d = 1 + Math.floor(rnd() * cap);
    const r = priceLines(lines, d);
    assert.equal(r.totalCents, r.grossCents - d);
    for (const l of r.lines) { assert.ok(l.paidCents >= 1); assert.ok(sellerShareCents(l.paidCents, 0.1) <= l.paidCents); }
  }
});

test("geçersiz girdiler reddedilir: negatif, tüm tutar, 1 TL altı, uygun satır yok", () => {
  const one = [{ id: "a", unitCents: 10000, qty: 1, eligible: true }];
  assert.throws(() => priceLines(one, -1));
  assert.throws(() => priceLines(one, 10000));       // sıfıra iner
  assert.throws(() => priceLines(one, 9950));        // 0,50 TL kalır (< 1 TL)
  assert.throws(() => priceLines(one, 1.5));
  assert.throws(() => priceLines([{ id: "a", unitCents: 10000, qty: 1, eligible: false }], 100));
  assert.equal(priceLines(one, 0).totalCents, 10000);
  assert.equal(priceLines(one, 9900).totalCents, 100); // tam 1 TL serbest
});

test("sellerShareCents: tam sayı yuvarlama, her zaman <= ödenen ve komisyon + pay = ödenen", () => {
  assert.equal(sellerShareCents(6735, 0.10), 6062); // 60,615 -> yarım yukarı
  assert.equal(sellerShareCents(100, 0), 100);
  assert.equal(sellerShareCents(100, 0.5), 50);
  for (let c = 1; c < 200000; c += 37) {
    const s = sellerShareCents(c, 0.1);
    assert.ok(s <= c && s >= 0 && Math.abs(c - s - c * 0.1) <= 0.5 + 1e-9);
  }
  assert.equal(toCents(12.35), 1235);
});

// ---------- Kupon kuralları v2 (migration 20261206000042) ----------

test("yeni kupon kodu: 5–20 karakter, A–Z 0–9 tire; Türkçe karakter ve uç tireler yok", () => {
  for (const ok of ["ABCDE", "YENI-MUSTERI-10", "A2345678901234567890", "HOSGELDIN10"]) assert.equal(isValidNewCouponCode(ok), true, ok);
  for (const bad of ["ABCD", "", "A2345678901234567890X", "-ABCDE", "ABCDE-", "HOŞGELDİN", "abcde", "AB CDE", "AB_CDE", "ABC--"]) {
    assert.equal(isValidNewCouponCode(bad), false, bad);
  }
  assert.equal(isValidNewCouponCode("A--BC"), true); // iç tire serbest (SQL ile aynı)
});

test("sabit tutar kuponu: en ucuz ürünün %50'si ve min sepetin %50'si", () => {
  assert.equal(maxFixedCouponCents(20000), 10000); // 200 TL -> en çok 100 TL
  assert.equal(maxFixedCouponCents(10001), 5000); // 100,01 -> 50,00 (aşağı)
  assert.equal(maxFixedCouponCents(20000, 10000), 5000); // min sepet 100 -> 50
  assert.equal(maxFixedCouponCents(20000, 80000), 10000); // sepet sınırı ürün sınırından büyükse ürün sınırı
  assert.equal(maxFixedCouponCents(1), 0);
  assert.equal(60 * 100 > maxFixedCouponCents(20000, 10000), true);
});

test("iadede kupon hakkı: yalnız yetkili yol; alıcı kendi iptalinde yok", () => {
  assert.equal(couponRefundAllowed("seller"), true);
  assert.equal(couponRefundAllowed("auto"), true);
  assert.equal(couponRefundAllowed("admin"), true);
  assert.equal(couponRefundAllowed("buyer"), false);
});

test("al-iade-al: 30 günde 3 hak geri verilir, 4.'sü verilmez", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(canRestoreCoupon), [true, true, true, false, false]);
});
