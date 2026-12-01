# Güvenlik kontrol listesi (canlıya almadan önce)

Kod tarafındaki düzeltmeler depoda. Canlı sistemde SİZİN yapmanız gerekenler, bu sırayla:

## 1. Veritabanı
1. Supabase → SQL Editor (Database modu, yeni sekme) → `supabase/migrations/20261121000022_security_hardening.sql` dosyasını yapıştırıp Run.
2. Sonra siteyi deneyin: giriş, ürün ekleme/düzenleme, favori, sohbet, teklif, sepet ve ödeme, siparişlerim, yönetim paneli.
3. Supabase → Advisors → Security'yi çalıştırıp uyarıları gözden geçirin.
- Not: Varsayılan tablo yetkileri kaldırıldı. Yeni tablo/işlev eklerken artık açıkça `grant` yazılmalı.

## 2. Edge Function'ları yeniden yayınlayın
```bash
npx supabase functions deploy odeme --remote=<proje-kodu>
npx supabase functions deploy ayse-abla --remote=<proje-kodu>
npx supabase functions deploy purge-removed-photos --no-verify-jwt --remote=<proje-kodu>
npx supabase functions deploy zamanlayici --no-verify-jwt --remote=<proje-kodu>
npx supabase functions deploy odeme-sonuc --no-verify-jwt --remote=<proje-kodu>
```
`SITE_URL` gizli değeri canlı site adresi olmalı (CORS ve dönüş adresi izin listesi buna bakar). Ek adresler için `ALLOWED_ORIGINS=https://a.com,https://b.com`.

## 3. Supabase paneli
- Authentication → CAPTCHA (Turnstile/hCaptcha) aç; sızmış parola koruması (Pro); e-posta onayı açık; hız sınırlarını düşür.
- Authentication → URL Configuration: Site URL = canlı adres; Redirect URLs'ten `localhost`'u kaldır.
- Backups: günlük yedek açık mı; geri yükleme denemesi yapın.
- Özel SMTP (Resend) bağlayın; alan adını doğrulayın (SPF/DKIM).

## 4. Anahtarlar
- Canlı iyzico anahtarlarını sandbox'tan ayrı tutun; `IYZICO_BASE_URL=https://api.iyzipay.com`.
- Sohbete/depoya yazılmış her anahtarı yenileyin (iyzico güvenlik anahtarı bir hata mesajında görünmüştü).
- Gemini: AI Studio'da kota ve bütçe uyarısı koyun.

## 5. Yayın yeri
Başlıklar (`_headers`, `vercel.json`, `serve.json`) CSP, HSTS, nosniff, iframe engeli içerir. Canlıda gelip gelmediğini tarayıcıda Ağ (Network) sekmesinden doğrulayın. Supabase proje adresi değişirse CSP'deki adresi güncelleyin.

## Bilinen açık riskler
- Ayşe Abla anonim hız sınırı işlev belleğinde (yeniden başlayınca sıfırlanır). Tam koruma: veritabanı sayacı ya da WAF.
- "Yapay zeka ile düzenlendi" notu istemcide eklenir; doğrudan API isteğiyle atlatılabilir.
- Aynı kabul edilmiş teklifle eşzamanlı iki ödeme ve onay/iade çakışması için veritabanı kilidi gerekir (uygulama düzeyinde önlem var).
- Nakit sipariş kartıyla komisyon atlatılabilir (elden/kargo seçimi).
- Sahte hesaplarla sipariş/favori/yorum şişirme veritabanı düzeyinde engellenemiyor.
- Supabase kütüphanesi CDN'den yükleniyor (sürüm sabit, SRI yok); `js/vendor/` altında barındırmak daha güvenli.
- Hesap silmede sipariş kayıtları: yasal saklama süresi için avukata danışın.
- `SECURITY.md` ve KVKK metnindeki iletişim e-postası yer tutucu.
