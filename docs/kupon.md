# Satıcı kuponu ve ilk sipariş indirimi

## Tutar akışı (örnek: 1000 TL ürün, %10 kupon, komisyon %10)
1. İstemci yalnız kupon KODUNU gönderir (`coupon_code`); tutar göndermez.
2. `odeme` (mode `checkout`) fiyatı veritabanından okur, `coupon_quote` ile indirimi hesaplar (100 TL), `priceLines` (kuruş, tam sayı) indirimi uygun satırlara dağıtır.
3. iyzico'ya **900 TL** gider (`price` = `paidPrice` = sepet satırları toplamı). `subMerchantPrice` = 900 x (1 - 0,10) = **810 TL** (komisyon 90 TL, indirimli tutar üzerinden). İndirimi satıcı karşılar: kuponsuz payı 900 TL olurdu.
4. `orders.unit_price` liste fiyatı (1000) kalır; `orders.discount_amount` = 100, `orders.coupon_id` dolar. Ödenen = `quantity*unit_price - discount_amount`. İade (`refundOrder`) ve kazanç/yönetici ekranları ödenen tutarı kullanır.
5. Kupon `coupon_reserve` ile atomik rezerve edilir (`update ... where used_count < max_uses`). Ödeme başarılıysa (`odeme-sonuc` -> `finalizeCheckout`) `kullanildi`; başarısız/süresi dolmuşsa `coupon_release_checkout` ile serbest kalır (sayaç geri düşer). Ödenmiş siparişin iadesinde kullanım hakkı geri verilmez.

Kurallar: kupon yalnız kendi satıcısının ürünlerine; teklif fiyatlı satırlara uygulanmaz; her satır en az 1 TL kalır, toplam >= 1 TL; yüzde 1-50 tam sayı; sabit tutar satıcının en ucuz satıştaki ürününden küçük; "ilk sipariş" = daha önce ödenmiş/teslim edilmiş siparişi yok. Yalnız kartla ödeme akışında geçerlidir; "Siparişi gönder" (teslimde ödeme), teklif ve sohbet siparişi akışlarında kupon yoktur.

## Güvenlik
- `coupons` tablosunu yalnız sahibi satıcı okur/yazar; alıcı okuyamaz. Doğrulama `validate_coupon` RPC'si: yalnız `{valid, discount, message, auto}` döner. Yanlış kod: 10 dakikada 8 deneme sonrası engel.
- Güncellemede yalnız `active`, `expires_at`, `max_uses` değişir (kolon yetkisi); kod/tür/değer/sayaç sabit.
- **Otomatik uygula (auto_apply)** kararı: yalnız "ilk sipariş" kuponunda ve satıcı başına bir tane. Sepette kod girmeden uygulanır, ürün sayfasında kodsuz rozet (`first_order_offer`) çıkar. Kod yazılırsa yalnız o kod değerlendirilir (otomatik kupon aynı anda uygulanmaz). Kodlu kuponlar herkese açık değildir; satıcı müşteriyle paylaşır.

## Dağıtım
- Migration: `20261206000038_coupons.sql` (ayrıca `my_earnings`, `my_earnings_detail`, `admin_*` işlevlerini indirimli tutara göre yeniler).
- Edge Function deploy: **`odeme`** ve **`odeme-sonuc`** (ortak `_shared/orders.ts`, `_shared/coupon.ts`). `zamanlayici` da `_shared/orders.ts` kullandığı için yeniden deploy edilmeli.
- Ön yüz: `#/kuponlarim` (profil > Satış, satıcı paneli).

## Test
- Birim: `deno test supabase/functions/_shared/coupon.test.ts` (ya da `node supabase/functions/_shared/coupon.test.ts`).
- Arayüz: `scripts/mobil-test/kupon-test.cjs` (sahte Supabase).
- Elle (sandbox iyzico + gerçek DB): (1) %10 kupon, iyzico sayfasında 900 TL; (2) sipariş satırı `discount_amount=100`; (3) ödeme iptal -> `used_count` geri düşer; (4) `max_uses=1` iki hesapla eşzamanlı -> biri "kullanım hakkı bitti"; (5) ikinci siparişte "Sadece ilk siparişte geçerli"; (6) ödenmiş siparişi iptal -> iade 900 TL; (7) alıcı hesabıyla `select * from coupons` boş; (8) 9 yanlış kod -> engel; (9) satıcı panelinde net kazanç 810 TL.
