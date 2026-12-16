# Satıcı kuponu ve ilk sipariş indirimi

## Tutar akışı (örnek: 1000 TL ürün, %10 kupon, komisyon %10)
1. İstemci yalnız kupon KODUNU gönderir (`coupon_code`); tutar göndermez.
2. `odeme` (mode `checkout`) fiyatı veritabanından okur, `coupon_quote` ile indirimi hesaplar (100 TL), `priceLines` (kuruş, tam sayı) indirimi uygun satırlara dağıtır.
3. iyzico'ya **900 TL** gider (`price` = `paidPrice` = sepet satırları toplamı). `subMerchantPrice` = 900 x (1 - 0,10) = **810 TL** (komisyon 90 TL, indirimli tutar üzerinden). İndirimi satıcı karşılar: kuponsuz payı 900 TL olurdu.
4. `orders.unit_price` liste fiyatı (1000) kalır; `orders.discount_amount` = 100, `orders.coupon_id` dolar. Ödenen = `quantity*unit_price - discount_amount`. İade (`refundOrder`) ve kazanç/yönetici ekranları ödenen tutarı kullanır.
5. Kupon `coupon_reserve` ile atomik rezerve edilir (`update ... where used_count < max_uses`). Ödeme başarılıysa (`odeme-sonuc` -> `finalizeCheckout`) `kullanildi`; başarısız/süresi dolmuşsa `coupon_release_checkout` ile serbest kalır (sayaç geri düşer). Ödenmiş siparişin iadesinde kullanım hakkının ne zaman geri verildiği aşağıdaki "İadede kupon hakkı" bölümündedir.

Kurallar: kupon yalnız kendi satıcısının ürünlerine; teklif fiyatlı satırlara uygulanmaz; her satır en az 1 TL kalır, toplam >= 1 TL; yüzde 1-50 tam sayı; sabit tutar için aşağıdaki %50 tavanı; "ilk sipariş" = daha önce ödenmiş/teslim edilmiş siparişi yok. Yalnız kartla ödeme akışında geçerlidir; "Siparişi gönder" (teslimde ödeme), teklif ve sohbet siparişi akışlarında kupon yoktur.

## Kurallar (v2) — migration `20261206000042_coupon_rules.sql`
Yalnız kupon kodu biçimi, sabit tutar sınırı ve sayaç/hak kuralları değişir; **ödeme tutarı, komisyon ve iade tutarı hesabı değişmez.**

- **Kod biçimi (yeni kuponlar):** 5–20 karakter; yalnız `A–Z`, `0–9` ve tire (başta/sonda tire yok); Türkçe karakter yok. Kural `coupons_guard` tetikleyicisinde yalnız **INSERT**'te uygulanır; tablo check'i eski sınırı (3–20, tire serbest) korur, bu yüzden **eski kuponlar (3–4 karakterli olanlar dahil) bozulmaz** ve açılıp kapatılabilir. Arayüz (`kuponlarim.js`) aynı kuralı doğrular, "Öner" en az 5 karakterlik kod üretir; müşteri tarafı (`js/coupon.js`) kodda tireyi korur.
- **Sabit tutar (TL) kuponu:** değer ≤ satıcının en ucuz **satıştaki** ürün fiyatının %50'si; "minimum sepet" yazılmışsa onun %50'sini de aşamaz. Sunucuda zorunlu (INSERT tetikleyicisi, hata: "İndirim ürün fiyatının en çok %50'si kadar olabilir"); arayüz önceden uyarır. Yüzde kuponu zaten 1–50 tam sayı. Bilinen kalan risk: kupon açıldıktan sonra satıcı ürün fiyatını düşürürse oran aşılabilir; her satır en az 1 TL kuralı yine korur (ödeme güvenliği).

## İadede kupon hakkı
Kupon, siparişin ödenmiş tutarı **gerçekten iade edildiğinde** serbest bırakılır; `refundOrder` (`_shared/orders.ts`) iyzico iadesi başarılı olup sipariş `iade` yapıldıktan **sonra** `coupon_refund_order(order, by)` çağırır. İade yolları:

| Yol | Kim tetikler | Kupon hakkı |
|---|---|---|
| Süre dolumu (`zamanlayici`, kargo süresi) | sistem (`auto`) | geri verilir |
| Satıcı iptali (`odeme` mode `cancel`, satıcı) | satıcı (`seller`) | geri verilir |
| Alıcı iptali (kargoya verilmeden) | alıcı (`buyer`) | **verilmez** (al-iade-al döngüsü) |

Davranış: kullanım kaydı `iade` olur (`refunded_at`), `used_count` bir azalır (0'ın altına inmez), kullanıcının `per_user_limit` hakkı döner (sayım yalnız `rezerve`/`kullanildi`). Aynı ödemede aynı kuponu paylaşan başka sipariş hâlâ ödenmişse (`bekliyor`) hak, hepsi iade edilene kadar verilmez. İşlem **idempotent**: `coupon_refund_log` her kullanım kaydı için tek satır tutar, ikinci çağrı `zaten` döner. Hata verirse iade bozulmaz (yalnızca günlüğe düşer).

**Kötüye kullanım sınırı:** kullanıcı başına **30 günde en çok 3** hak geri verilir; 4. iadeden sonra kupon `kullanildi` kalır, hak geri verilmez (günlükte `restored=false`).

**"İlk sipariş" ölçütü:** kullanıcının **iade edilmemiş** ödenmiş (`payment_status='odendi'`) ya da teslim edilmiş siparişi varsa ilk sipariş değildir. İade edilen sipariş (`payment_status='iade'`) sayılmaz; yani yalnız iade edilen siparişi olan alıcı yeniden "ilk sipariş" kuponu kullanabilir (hak sınırı kupon başınadır; farklı satıcıların ilk sipariş kuponları 30 günlük hak iadesi sınırına tabi değildir). Tek tanım: `_has_completed_order` (hem `_coupon_eval` hem `coupon_reserve` kullanır).

## Güvenlik
- `coupons` tablosunu yalnız sahibi satıcı okur/yazar; alıcı okuyamaz. Doğrulama `validate_coupon` RPC'si: yalnız `{valid, discount, message, auto}` döner. Yanlış kod: 10 dakikada 8 deneme sonrası engel.
- Güncellemede yalnız `active`, `expires_at`, `max_uses` değişir (kolon yetkisi); kod/tür/değer/sayaç sabit.
- **Otomatik uygula (auto_apply)** kararı: yalnız "ilk sipariş" kuponunda ve satıcı başına bir tane. Sepette kod girmeden uygulanır, ürün sayfasında kodsuz rozet (`first_order_offer`) çıkar. Kod yazılırsa yalnız o kod değerlendirilir (otomatik kupon aynı anda uygulanmaz). Kodlu kuponlar herkese açık değildir; satıcı müşteriyle paylaşır.

## Dağıtım
- Migration: `20261206000038_coupons.sql`, `20261206000040_security_round3.sql`, `20261206000042_coupon_rules.sql` (38 ayrıca `my_earnings`, `my_earnings_detail`, `admin_*` işlevlerini indirimli tutara göre yeniler).
- Edge Function deploy: **`odeme`** (iade çağrısı `refundOrder`'da) ve **`odeme-sonuc`** (ortak `_shared/orders.ts`, `_shared/coupon.ts`). `zamanlayici` da `_shared/orders.ts` kullandığı için yeniden deploy edilmeli.
- Ön yüz: `#/kuponlarim` (profil > Satış, satıcı paneli).

## Test
- SQL senaryo: `supabase/tests/coupon_rules.test.sql` (1→42 sonrası; kod uzunluğu, %50 tavanı, iade/hak/30 gün sınırı, ilk sipariş).
- Birim: `deno test supabase/functions/_shared/coupon.test.ts` (ya da `node supabase/functions/_shared/coupon.test.ts`).
- Arayüz: `scripts/mobil-test/kupon-test.cjs` (sahte Supabase).
- Elle (sandbox iyzico + gerçek DB): (1) %10 kupon, iyzico sayfasında 900 TL; (2) sipariş satırı `discount_amount=100`; (3) ödeme iptal -> `used_count` geri düşer; (4) `max_uses=1` iki hesapla eşzamanlı -> biri "kullanım hakkı bitti"; (5) ikinci siparişte "Sadece ilk siparişte geçerli"; (6) ödenmiş siparişi iptal -> iade 900 TL; (7) alıcı hesabıyla `select * from coupons` boş; (8) 9 yanlış kod -> engel; (9) satıcı panelinde net kazanç 810 TL.
