// Kupon tutar hesabı — SAF fonksiyonlar (ağ / veritabanı yok), kuruş (tam sayı) üzerinden çalışır.
// "odeme" Edge Function'ı yalnız bunları kullanır; birim testi: coupon.test.ts (deno test ya da node).
// İlkeler: indirim SATICININ payından düşer; toplam her zaman tam sayı kuruştur; satır toplamlarının toplamı
// iyzico'ya giden price/paidPrice ile BİREBİR eşittir; hiçbir satır 0'a inmez, toplam en az 1 TL kalır.

export const MIN_TOTAL_CENTS = 100; // iyzico için en az 1 TL

export const toCents = (tl: number): number => Math.round(Number(tl) * 100);
export const fromCents = (c: number): number => c / 100;

export type Line = { id: string; unitCents: number; qty: number; eligible: boolean };
export type PricedLine = { id: string; grossCents: number; discountCents: number; paidCents: number };

/**
 * İndirimi kupona uygun satırlara orantılı dağıtır (kuruş altı kalan, en büyük uygun satıra eklenir).
 * Döner: satır başına { grossCents, discountCents, paidCents } ve toplamlar. Kural ihlalinde hata fırlatır.
 */
export function priceLines(lines: Line[], discountCents: number): { lines: PricedLine[]; grossCents: number; discountCents: number; totalCents: number } {
  if (!Number.isInteger(discountCents) || discountCents < 0) throw new Error("İndirim tutarı geçersiz");
  const out: PricedLine[] = lines.map((l) => {
    if (!Number.isInteger(l.unitCents) || l.unitCents <= 0 || !Number.isInteger(l.qty) || l.qty < 1) throw new Error("Satır tutarı geçersiz");
    const g = l.unitCents * l.qty;
    return { id: l.id, grossCents: g, discountCents: 0, paidCents: g };
  });
  const elig = out.filter((_, i) => lines[i].eligible);
  const eligTotal = elig.reduce((s, l) => s + l.grossCents, 0);
  if (discountCents > 0) {
    if (!elig.length || discountCents >= eligTotal) throw new Error("İndirim tutarı geçersiz");
    let given = 0;
    for (const l of elig) { l.discountCents = Math.floor((discountCents * l.grossCents) / eligTotal); given += l.discountCents; }
    const biggest = elig.reduce((a, b) => (b.grossCents > a.grossCents ? b : a));
    biggest.discountCents += discountCents - given; // kalan kuruşlar
    for (const l of elig) l.paidCents = l.grossCents - l.discountCents;
  }
  const grossCents = out.reduce((s, l) => s + l.grossCents, 0);
  const totalCents = out.reduce((s, l) => s + l.paidCents, 0);
  // Son güvenlik ağı: sapma, negatif/sıfır satır ya da 1 TL altı toplam asla iyzico'ya gitmesin
  if (out.some((l) => l.paidCents < 1 || l.discountCents < 0 || l.discountCents >= l.grossCents)) throw new Error("İndirim sonrası satır tutarı geçersiz");
  if (out.reduce((s, l) => s + l.discountCents, 0) !== discountCents) throw new Error("İndirim dağıtımı tutarsız");
  if (totalCents !== grossCents - discountCents) throw new Error("Toplam tutarsız");
  if (totalCents < MIN_TOTAL_CENTS) throw new Error("Ödenecek tutar en az 1 TL olmalı");
  return { lines: out, grossCents, discountCents, totalCents };
}

/**
 * Satıcıya düşen pay (subMerchantPrice): komisyon İNDİRİMLİ satır tutarı üzerinden; kuruşa yarım-yukarı yuvarlanır.
 * Tam sayı (baz puan) aritmetiğiyle hesaplanır: kayan nokta gürültüsü yok, sonuç her zaman <= ödenen tutar.
 */
export function sellerShareCents(paidCents: number, commission: number): number {
  const bp = Math.min(10000, Math.max(0, Math.round(commission * 10000))); // 0,10 -> 1000
  return Math.floor((paidCents * (10000 - bp) + 5000) / 10000);
}
