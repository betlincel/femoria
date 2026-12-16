# Vitrin modu (ödeme kapalı)

Şirket ve iyzico canlı hesabı hazır olana dek site **vitrin modunda** yayınlanır.

## Vitrin modunda ne olur
- Sepet "Siparişi gönder" ile çalışır: her ürün için satıcıyla sohbet açılır ve sipariş kartı oluşur; **ödeme teslimde / elden**, para platformdan geçmez.
- Satıcıdan ödeme hesabı (IBAN) istenmez; ilan yayınlamak serbesttir (sunucu kuralı da gevşer).
- Gizlenenler: "Ödemeye geç", "Kartla öde", kupon alanı, "Teklif hazırla", ilk sipariş indirimi rozeti, "Güvenli ödeme" rozeti, Ödeme hesabım / Kazançlarım / Kuponlarım satırları, ödeme hesabı hatırlatmaları. `#/odeme` ve `#/odeme-hesabi` doğrudan açılırsa yönlendirir.
- `odeme` Edge Function yeni ödeme (`checkout`, `offer_checkout`, `order_checkout`) ve `payout_setup` isteklerini reddeder. Mevcut ödenmiş siparişlerin onay / iptal / iade işlemleri çalışmaya devam eder.

## Ödemeyi açmak (şirket + iyzico canlı sonrası) — İKİ yer
1. `js/config.js` içinde `PAYMENTS_ENABLED = true` yapıp yayınlayın.
2. Supabase SQL Editor'da: `update public.app_flags set value = true where key = 'payments_enabled';`

Geri kapatmak için ikisini de `false` yapın. Sunucu bayrağı tek başına kapalıyken istemci açık olsa bile ödeme reddedilir (güvenli taraf).

## Kendi sandbox denemeniz için
Test sitesinde (localhost, *.vercel.app) adrese `?odeme=1` ekleyin (ör. `https://femoriacom.vercel.app/?odeme=1#/sepet`): yalnız sizin tarayıcınızda ödeme arayüzü açılır. Sunucuda da denemek için SQL bayrağını geçici `true` yapın ve işiniz bitince tekrar `false`'a çevirin. `?odeme=0` kapatır.

## Hukuki not
Vitrin modunda Femoria ödeme almaz; alıcı ile satıcı ödemeyi kendi aralarında yapar. Platform yine de aracı hizmet sağlayıcıdır: yasal metinleri ve bilgilendirmeleri avukata gösterin (docs/yasal-metinler-taslak-notu.md). Satıcıların kendi vergi yükümlülüklerini sorması gereken bir bilgi notu eklemeyi düşünün.
