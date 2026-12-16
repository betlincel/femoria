# Güvenlik kontrol listesi (canlıya almadan önce)

Kod tarafındaki düzeltmeler depoda. Canlı sistemde SİZİN yapmanız gerekenler, bu sırayla. **Genel canlıya geçiş sırası için [canliya-gecis-kontrol-listesi.md](canliya-gecis-kontrol-listesi.md)'ne bakın; bu belge yalnız güvenlik odaklıdır.** Not: migration'ları tek tek yapıştırmak yerine `supabase db push` ile **tümünü sırayla** uygulayın (22, 23, 26'dan sonra gelenler dahil; son: 45 onay kayıtları).

## 1. Veritabanı
1. Supabase → SQL Editor (Database modu, yeni sekme) → `supabase/migrations/20261121000022_security_hardening.sql` dosyasını yapıştırıp Run.
2. Sonra siteyi deneyin: giriş, ürün ekleme/düzenleme, favori, sohbet, teklif, sepet ve ödeme, siparişlerim, yönetim paneli.
3. Supabase → Advisors → Security'yi çalıştırıp uyarıları gözden geçirin.
4. Ardından `supabase/migrations/20261122000023_race_and_rate_guards.sql` dosyasını aynı şekilde çalıştırın (ödeme onay/iade çakışma kilidi, tek kullanımlık teklif dizini, kalıcı hız sınırı). "Aynı teklife bağlı birden fazla açık sipariş var" notu çıkarsa dizin kurulmaz; test siparişlerini temizleyip yeniden çalıştırın.
5. Son olarak `supabase/migrations/20261206000026_security_round2.sql` dosyasını çalıştırın (5. tur: ürün metin/foto sınırları, `public_profiles` satır süzgeci, yorum sınırları, e-posta içeriği, favori/takip/engel sınırları, Storage LIST kapatma). Tekrar çalıştırılabilir. Sonra siteyi yine deneyin (özellikle satıcı profili, sohbet, yorum, ürün ekleme).
- Not: Varsayılan tablo yetkileri kaldırıldı. Yeni tablo/işlev eklerken artık açıkça `grant` yazılmalı.

## 2. Edge Function'ları yeniden yayınlayın
```bash
npx supabase functions deploy odeme --remote=<proje-kodu>
npx supabase functions deploy ayse-abla --remote=<proje-kodu>
npx supabase functions deploy purge-removed-photos --no-verify-jwt --remote=<proje-kodu>
npx supabase functions deploy zamanlayici --no-verify-jwt --remote=<proje-kodu>
npx supabase functions deploy odeme-sonuc --no-verify-jwt --remote=<proje-kodu>
```
(5. turdan sonra `odeme`, `ayse-abla`, `zamanlayici` ve `odeme-sonuc` mutlaka yeniden yayınlanmalı: ortak `_shared/orders.ts` ve hız sınırı değişti.)
(2. migration'dan sonra `odeme`, `zamanlayici` ve `ayse-abla` mutlaka yeniden yayınlanmalı; yeni kilit ve hız sınırı işlevlerini kullanıyorlar.)
`SITE_URL` gizli değeri canlı site adresi olmalı (CORS ve dönüş adresi izin listesi buna bakar). Ek adresler için `ALLOWED_ORIGINS=https://a.com,https://b.com`.

## 3. Supabase paneli
- Authentication → CAPTCHA (Turnstile/hCaptcha) aç; sızmış parola koruması (Pro); e-posta onayı açık; hız sınırlarını düşür.
- Authentication → URL Configuration: Site URL = canlı adres; Redirect URLs'ten `localhost`'u kaldır.
- Authentication → Password: en az uzunluk 10 ve harf+rakam şartı; "Leaked password protection" açık.
- Authentication → Sign In / Providers: "Confirm email" açık (IBAN tanımlama artık e-posta onayı ister).
- Backups: günlük yedek açık mı; geri yükleme denemesi yapın.
- Özel SMTP (Resend) bağlayın; alan adını doğrulayın (SPF/DKIM).

## 4. Anahtarlar
- Canlı iyzico anahtarlarını sandbox'tan ayrı tutun; `IYZICO_BASE_URL=https://api.iyzipay.com`.
- Sohbete/depoya yazılmış her anahtarı yenileyin (iyzico güvenlik anahtarı bir hata mesajında görünmüştü).
- Gemini: AI Studio'da kota ve bütçe uyarısı koyun.

## 5. Yayın yeri
Başlıklar (`_headers`, `vercel.json`, `serve.json`) CSP, HSTS, nosniff, iframe engeli içerir. Canlıda gelip gelmediğini tarayıcıda Ağ (Network) sekmesinden doğrulayın. 5. turda `img-src` yalnız Supabase adresine, COOP `same-origin` ve CORP eklendi: canlıda ürün fotoğrafları ve giriş akışı görünüyor mu kontrol edin. Açılışta `vercel.json` içindeki `X-Robots-Tag: noindex` başlığını kaldırın. Supabase proje adresi değişirse CSP'deki adresi güncelleyin.

## Bilinen açık riskler
- Ayşe Abla hız sınırı artık veritabanında (`rate_hit`); IP adresi başlıktan okunduğundan çok yüksek hacimli saldırıda WAF/Cloudflare önerilir.
- "Yapay zeka ile düzenlendi" notu istemcide eklenir; doğrudan API isteğiyle atlatılabilir.
- Onay/iade çakışması ve aynı teklifle çift sipariş veritabanında engellendi (`claim_order_payout`, `orders_offer_active_uniq`). Kalan nadir durum: iyzico işlemi başarılı olup veritabanı güncellemesi başarısız olursa sipariş 10 dakika sonra tekrar "bekliyor" olur ve yeniden denenir; iyzico "zaten işlendi" derse elle kapatılmalıdır.
- Nakit sipariş kartıyla komisyon atlatılabilir (elden/kargo seçimi).
- Sahte hesaplarla sipariş/favori/yorum şişirme veritabanı düzeyinde engellenemiyor.
- Supabase istemci kütüphanesi `js/vendor/` altında barındırılıyor (2.45.4); sürüm yükseltirken dosyayı elle güncelleyin.
- 5. tur açıkları: elden teslim siparişinde alıcı iptali (iş kuralı), anonim `events/search_requests/assistant_feedback` yazma sınırı (WAF), `orders.iyzico_tx_id` karşı tarafa görünür, Google Fonts üçüncü taraf, Edge Function'larda `supabase-js@2` sabitlenmemiş. Ayrıntı: `docs/guvenlik-denetimi-2026-12.md`.
- Hesap silmede sipariş kayıtları: yasal saklama süresi için avukata danışın.
- İletişim/şirket bilgileri artık tek yerde (`js/config.js → LEGAL`); doldurulmadıkça yasal metinlerde yer tutucu görünür. `SECURITY.md` içindeki e-posta statik yer tutucudur, elle doldurun.
