# Canlıya geçiş kontrol listesi (Femoria)

Kodla kapatılabilen her şey depoda kapatıldı; **bu liste yalnız sizin (ve avukat/mali müşavirin) yapabileceği işleri** sıralar. Sırayla gidin, bitirdikçe ☐ işaretini ☑ yapın. Her maddede: **Kim** · **Nerede** · **Nasıl** · **Süre**.

İlgili belgeler: [yayin-vercel.md](yayin-vercel.md) · [guvenlik-kontrol-listesi.md](guvenlik-kontrol-listesi.md) · [guvenlik-denetimi-2026-12.md](guvenlik-denetimi-2026-12.md) · [bildirimler.md](bildirimler.md) · [eposta-sablonlari.md](eposta-sablonlari.md) · [moderasyon.md](moderasyon.md) · [hata-izleme.md](hata-izleme.md) · [yasal-metinler-taslak-notu.md](yasal-metinler-taslak-notu.md) · [lansman-risk-tablosu.md](lansman-risk-tablosu.md)
SEO/önizleme ayrıntısı için `docs/seo-yayin-listesi.md` (ayrı dalda hazırlandı; birleşince oradaki adımları da izleyin, bu listedeki §10 yeterli bir özettir).

> **Süre tahminleri** iş günü/saat olarak kabadır; resmi başvuru süreleri (şirket, iyzico) sizin dışınızda ilerler. **En uzun iş iyzico canlı pazaryeri onayıdır: bugün başvurun, diğer her şeyi onu beklerken yapın.**

---

## 0. Önce hangi sırayla? (özet yol haritası)
1. §1 şirket ve vergi + §2 iyzico başvurusu (**paralel başlasın**, haftalar sürebilir)
2. §3 alan adı + Vercel → §4 Supabase/Resend/e-posta → §5 anahtarlar ve deploy
3. §6 Supabase güvenlik ayarları + Pro plan → §7 yedek
4. §8 yasal bilgilerin koda yazılması → §9 avukat incelemesi
5. §10 noindex kaldırma → §11 test matrisi → §12 canlı ilk gün → lansman
6. Her zaman hazır: §13 geri alma, §14 destek, §15 izleme

---

## 1. Şirket kuruluşu ve vergi
- ☐ **Şirket/işletme türünü seçin ve kurun.** Kim: siz + **mali müşavir**. Nerede: Ticaret Sicili / MERSİS (şirket), vergi dairesi (şahıs işletmesi). Nasıl: iyzico **pazaryeri** başvurusu şirket (veya vergi levhalı işletme) ister; ödemeyi platform olarak sizin adınıza toplamak şahsi hesapla olmaz. Süre: şahıs işletmesi 1–3 gün, limited/anonim 3–10 gün.
- ☐ **Elektronik ticaret aracı hizmet sağlayıcı yükümlülüklerini sorun** (6563 sayılı Kanun ve ilgili yönetmelik: bildirim/kayıt, ETBİS, ticari iletişim izni/İYS, satıcı kimlik doğrulama). Kim: avukat + mali müşavir. Nasıl: "Femoria bu kapsamda mı, ne zaman ETBİS/İYS kaydı gerekir?" diye yazılı sorun. Süre: 1 görüşme.
- ☐ **Satıcıların vergi durumu** (ev hanımı/esnaf muaflığı, işletme kaydı, KDV, e-arşiv/e-müstahsil gerekliliği, **platformun komisyon faturası**). Kim: mali müşavir. Nasıl: satıcı sözleşmesindeki "vergi satıcının sorumluluğudur" cümlesinin doğru olup olmadığını ve Femoria'nın hangi bildirimleri (ör. pazaryeri satıcı bilgi beyanı) yapacağını netleştirin. Süre: 1–2 gün.
- ☐ **Ödeme/komisyon muhasebesi:** komisyon geliri faturası, iyzico alt üye işyeri hakedişleri, iade/kesinti kayıtları. Kim: mali müşavir. Süre: 1 gün kurulum.
- ☐ **Banka hesabı** (şirket adına) ve iyzico'dan alacağınız hakedişler için IBAN. Süre: 1–3 gün.

## 2. iyzico canlı pazaryeri (marketplace) başvurusu
- ☐ **Canlı pazaryeri/alt üye işyeri başvurusunu yapın.** Kim: şirket yetkilisi. Nerede: iyzico başvuru/merchant paneli ([merchant.iyzipay.com](https://merchant.iyzipay.com)) ve iyzico satış temsilcisi. Nasıl: şirket belgeleri, vergi levhası, imza sirküleri, web sitesi (canlı alan adı + yasal sayfalar dolu olmalı), **pazaryeri** ürününü ve alt üye işyeri (satıcı) oluşturma yetkisini açıkça isteyin. Süre: **1–4 hafta**.
- ☐ iyzico'nun **site denetimi** için hazır olun: yasal sayfalar (mesafeli satış, iade, gizlilik, KVKK, iletişim bilgileri) ve **şirket bilgileri sitede görünür** olmalı → önce §8.
- ☐ Onay gelince panelden **canlı API anahtarı ve güvenlik anahtarı** alın. **Bunları sohbete, e-postaya, depoya yazmayın** (yalnız Supabase secrets, §5).
- ☐ **Callback/dönüş adresi:** ödeme sonrası iyzico `odeme-sonuc` Edge Function'ına döner (`https://<PROJE-REF>.supabase.co/functions/v1/odeme-sonuc`); iyzico panelinde ayrı bir "izinli adres" isteniyorsa bu adresi ve canlı site alan adını ekleyin. Süre: 15 dk.
- ☐ **Sandbox → canlı farkı:** `IYZICO_BASE_URL=https://api.iyzipay.com`, canlı `IYZICO_API_KEY` / `IYZICO_SECRET_KEY`. Kod ortam değişkeninden okur (`supabase/functions/_shared/iyzico.ts`); koda gömülü sandbox değeri yoktur, **yalnız `IYZICO_BASE_URL` tanımsızsa varsayılan sandbox'tır** (canlı alan adı + sandbox birlikteyse fonksiyon günlüğüne uyarı düşer).
- ☐ **Canlı test kartı yoktur:** canlıda test küçük gerçek tutarla yapılır (§12).

## 3. Alan adı, Vercel, adres bağlama
- ☐ **Alan adı satın alın** (örn. `femoria.com.tr`, `.com`). Kim: siz. Nerede: alan adı sağlayıcısı. Süre: 10 dk (`.com.tr` için belge gerekebilir, 1 gün).
- ☐ **Vercel'e bağlayın:** Vercel → Project → Settings → Domains → ekle; DNS'te Vercel'in verdiği `A`/`CNAME` kayıtlarını girin; HTTPS sertifikası otomatik gelir. `www` → ana alan yönlendirmesi ekleyin. Süre: 30 dk + DNS yayılımı (saat).
- ☐ **Aynı adresi her yerde güncelleyin** (hepsi canlı adres, sonda `/` olmadan):
  - ☐ Supabase → Authentication → URL Configuration → **Site URL** ve **Redirect URLs** (canlı adres; `localhost` ve `*.vercel.app` test adreslerini kaldırın, bkz. §6).
  - ☐ `supabase secrets set SITE_URL=https://ALANADI` (CORS, ödeme dönüşü, e-posta bağlantıları buna bakar; ek adres için `ALLOWED_ORIGINS`).
  - ☐ iyzico panelinde site adresi/callback (§2).
  - ☐ `index.html`: `og:image` mutlak adres (`https://ALANADI/assets/og-image.png`) ve istenirse `og:url` ekleyin; `manifest.webmanifest` göreli adreslerle zaten çalışır.
- ☐ **Yayında başlıkları doğrulayın:** tarayıcı geliştirici araçları → Ağ → ilk istek → CSP, HSTS, X-Frame-Options vb. var mı; ürün fotoğrafları ve giriş çalışıyor mu. ([securityheaders.com](https://securityheaders.com) ile de bakılır.) Süre: 10 dk.
- ☐ `404` ve çevrimdışı sayfasını deneyin: `https://ALANADI/yok-boyle-bir-yol` (statik `404.html`), `https://ALANADI/#/yok` (uygulama içi 404).

## 4. E-posta: Resend, alan adı doğrulama, Supabase Auth SMTP
- ☐ **Resend hesabı** açın ([resend.com](https://resend.com)); **alan adınızı ekleyin** ve verilen **SPF, DKIM** (ve **DMARC**) DNS kayıtlarını girin. DMARC önerisi: `_dmarc` TXT = `v=DMARC1; p=none; rua=mailto:dmarc@ALANADI`, birkaç hafta izleyip `quarantine`'e yükseltin. Kim: siz. Süre: 30 dk + DNS yayılımı; Resend "Verified" olmalı.
- ☐ **Secrets:** `supabase secrets set RESEND_API_KEY=re_... MAIL_FROM="Femoria <bildirim@ALANADI>" ADMIN_EMAIL=<yönetici e-postası> ZAMANLAYICI_SECRET=<uzun-rastgele> SITE_URL=https://ALANADI` (isteğe bağlı: `MAIL_LEGAL_FOOTER="Unvan · Adres"`). `MAIL_FROM` tanımsızsa Resend test adresine düşer ve yalnız hesap sahibine gönderebilir; fonksiyon günlüğüne uyarı yazar. Ayrıntı: [bildirimler.md](bildirimler.md).
- ☐ **Edge Function'ları yayınlayın** (bkz. §5) ve **zamanlayıcıyı kurun:** `supabase/cron/zamanlayici-schedule.sql` (yer tutucuları doldurup SQL Editor'de bir kez). Çalıştığını doğrulayın:
  ```sql
  select jobname, schedule, active from cron.job;                       -- femoria-zamanlayici (*/5) görünmeli
  select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
  ```
  İlk 5–10 dakikada `succeeded` görün. Süre: 20 dk.
- ☐ **Supabase Auth SMTP:** Authentication → SMTP Settings → Custom SMTP (Resend: `smtp.resend.com`, 465, kullanıcı `resend`, parola = API anahtarı); Sender name `Femoria`, e-posta `bildirim@ALANADI`.
- ☐ **Auth e-posta şablonları:** [eposta-sablonlari.md](eposta-sablonlari.md) içindeki Türkçe metinleri yapıştırın (kayıt onayı, şifre sıfırlama, e-posta değişikliği, magic link, davet, yeniden doğrulama). Süre: 20 dk.
- ☐ **Gerçek denemeler:** Gmail + Outlook + iCloud adreslerine kayıt/şifre sıfırlama/sipariş e-postası gönderin; **spam klasörüne düşüyor mu?** [mail-tester.com](https://www.mail-tester.com) ile puan alın (hedef 9+/10). Süre: 1 saat.
- ☐ **E-posta hız sınırı:** Supabase → Authentication → Rate Limits (özel SMTP ile yükseltilebilir); Resend ücretsiz kotası (günlük/aylık) lansman trafiğine yetiyor mu kontrol edin.

## 5. Gizli anahtarlar ve Edge Function yayını
Hepsi **`supabase secrets set`** ile (sohbete/depoya yazılmaz); sızdıysa hemen yenileyin.
- ☐ Zorunlu: `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL=https://api.iyzipay.com`, `SITE_URL`, `ZAMANLAYICI_SECRET`, `PURGE_CRON_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_EMAIL`, `GEMINI_API_KEY` (Ayşe Abla + moderasyon).
- ☐ Önerilen/ayar: `PLATFORM_COMMISSION=0.10` (**`js/config.js → COMMISSION_RATE` ile AYNI olmalı**), `SHIP_DAYS=5`, `CONFIRM_DAYS=7` (yasal metinler ve rehber bu değerleri anlatır; değiştirirseniz `js/legal.js`, `js/views/rehber.js`, `js/views/odeme-hesabi.js` içindeki sayıları da güncelleyin), `AI_IMAGE_DAILY_LIMIT`, push için `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` (§5.1).
- ☐ **Fonksiyonları yeniden yayınlayın** (canlı anahtarlar secrets'ta olunca):
  ```bash
  npx supabase functions deploy odeme --remote=<proje-kodu>
  npx supabase functions deploy odeme-sonuc --no-verify-jwt --remote=<proje-kodu>
  npx supabase functions deploy zamanlayici --no-verify-jwt --remote=<proje-kodu>
  npx supabase functions deploy ayse-abla --remote=<proje-kodu>
  npx supabase functions deploy purge-removed-photos --no-verify-jwt --remote=<proje-kodu>
  npx supabase functions deploy urun-denetim --remote=<proje-kodu>
  npx supabase functions deploy push-gonder --no-verify-jwt --remote=<proje-kodu>
  npx supabase functions deploy bildirim-tercih --no-verify-jwt --remote=<proje-kodu>
  ```
  **Bu fonksiyonlar bu depoda Deno ile derlenmemiştir**; ilk deploy çıktısında hata varsa düzeltin (risk tablosu R3). Süre: 30 dk.
- ☐ **Migration'ları sırayla uygulayın:** `supabase db push` (ya da SQL Editor'de dosya sırasıyla). Not: numaralar 36 ve bazı ara numaralar atlanmış olabilir; dosya adı sırası geçerlidir. Yeni: `20261206000045_consents.sql` (onay kayıtları). Ardından Advisors → Security (§6).
- ☐ **5.1 VAPID anahtarları (web push, isteğe bağlı ama önerilir):** `npx web-push generate-vapid-keys` → *Public Key* `js/config.js → PUSH.vapidPublicKey` içine, *Private Key* `supabase secrets set VAPID_PRIVATE_KEY=...`. Ayrıntı: [bildirimler.md](bildirimler.md). Boşsa push arayüzü gizli kalır, site çalışır.
- ☐ Gece temizliği: `supabase/cron/purge-schedule.sql` (bir kez). Hata tablosu temizliği: [hata-izleme.md](hata-izleme.md).
- ☐ Test sırasında sohbete/ekran görüntüsüne düşmüş **her anahtarı yenileyin** (iyzico sandbox güvenlik anahtarı bir hata mesajında görünmüştü).

## 6. Supabase panel ayarları (Authentication ve güvenlik)
- ☐ **Pro plana geçin** (§7 ile birlikte): PITR yedek, görsel dönüştürme (Storage), e-posta/Auth limitleri, sızmış parola koruması. Kim: siz (ödeme). Süre: 5 dk.
- ☐ Authentication → **Password:** en az uzunluk **10**, harf+rakam şartı; **Leaked password protection** açık (Pro).
  > ⚠ İstemci şu an en az **8** karakter ister (`js/views/giris.js → MIN_PASSWORD = 8`, `sifre.js` de bu sabiti kullanır). Sunucuyu 10 yaparsanız 8–9 karakterlik şifre hata verir; **önce `MIN_PASSWORD = 10` yapıp yayınlayın, sonra panelde 10 yapın.** (`supabase/config.toml → minimum_password_length` de yerel ortam için 10 olmalı.)
- ☐ **CAPTCHA** (Turnstile/hCaptcha) açın. Not: etkinleştirince kayıt/giriş çağrılarına `captchaToken` gerekir; **istemci kodu şu an göndermiyor** → CAPTCHA'yı açmadan önce giriş ekranı eklenmeli (risk R9) ya da bunu lansman sonrasına bırakın ve hız sınırlarına güvenin.
- ☐ **E-posta onayı (Confirm email) AÇIK.** (Satıcı ödeme hesabı e-posta onayı ister.)
- ☐ **URL Configuration:** Site URL canlı adres; Redirect URLs'ten `localhost`, `127.0.0.1` ve test `*.vercel.app` adreslerini **kaldırın**.
- ☐ **Rate limits** (sign-in, sign-up, e-posta, OTP) makul değerlerde.
- ☐ **Advisors → Security** ve **Performance** raporunu çalıştırıp uyarıları gözden geçirin (RLS açık mı, açık işlevler). Süre: 30 dk.
- ☐ **Admin hesabı:** yönetim paneline giren tek kişinin hesabı (`is_admin`) doğru kişide mi, 2 adımlı doğrulama ve güçlü şifre. Başka yönetici gerekmiyorsa listeyi kontrol edin.
- ☐ Storage kovaları: herkese açık/özel ayarları [guvenlik-denetimi-2026-12.md](guvenlik-denetimi-2026-12.md) ile karşılaştırın.
- ☐ `service_role` / `sb_secret_` anahtarının hiçbir yerde (depo, tarayıcı, sohbet) bulunmadığını doğrulayın (`js/config.js` yalnız `sb_publishable_`).

## 7. Yedekleme ve geri yükleme provası
- ☐ **PITR (Point-in-Time Recovery)** açık mı (Pro + eklenti)? En az günlük yedek açık olsun. Kim: siz.
- ☐ **Geri yükleme provası:** bir yedekten **yeni/ayrı bir projeye** geri yükleyip tabloların ve Storage'ın geldiğini görün (canlı veriyi bozmadan). Süre: 1–2 saat. Neden: yedeği hiç denememek, yedeksiz olmakla aynıdır.
- ☐ **Storage yedeği:** ürün fotoğrafları veritabanı yedeğinin dışındadır; haftalık kopya (CLI ile `supabase storage` ya da bir betik) veya en azından kayıp riskini kabul edin (R7).
- ☐ **Migration geri dönüş notu:** her migration idempotenttir ama "geri al" otomatik değildir; büyük değişiklikten önce **elle yedek** alın (Dashboard → Database → Backups → yeni yedek). Yeni `45_consents` için geri dönüş satırları dosyanın başında.

## 8. Yasal bilgilerin koda yazılması (tek yer)
Yasal sayfalar, KVKK metni, destek sayfası ve alt bilgi **yalnız** `js/config.js → LEGAL` nesnesinden okur. Doldurduğunuzda hepsi güncellenir; doldurulana dek metinlerde `[köşeli parantezli yer tutucu]` ve sayfa başında "taslak" notu görünür, **yönetici girişinde eksik alanlar uyarı olarak çıkar** (tarayıcı konsolunda da).
- ☐ `LEGAL.company` (tam unvan), `address`, `taxNo` (vergi/MERSİS), `taxOffice`, `phone`, `email` (destek), `kvkkEmail`, `securityEmail`, `verbis` (gerekiyorsa), `kep` (varsa).
- ☐ `SECURITY.md` içindeki `[güvenlik e-postası]` yer tutucusunu aynı adresle değiştirin (statik dosya, koddan okumaz).
- ☐ `js/kvkk.js → KVKK_VERSION` ve `js/legal.js → LEGAL_VERSION / LEGAL_UPDATED` tarihlerini yayın tarihine çekin (onay kayıtları bu sürümleri saklar).
- ☐ Alt bilgideki "TÜBİTAK 2209-B projesi" satırının canlıda kalıp kalmayacağına karar verin (`index.html`).
- ☐ **KVKK metnindeki "Veri sorumlusu" satırı** şirket unvanı girilince otomatik şirkete döner (şu an "proje ekibi (TÜBİTAK…)").
- ☐ `index.html` içindeki `og:image` mutlak adres (§3).

## 9. Avukat incelemesi (zorunlu)
Tüm yasal metinler **TASLAKTIR**. Kim: tüketici/e-ticaret + KVKK konusunda deneyimli avukat. Nasıl: [yasal-metinler-taslak-notu.md](yasal-metinler-taslak-notu.md) dosyasındaki soru listesiyle gidin. Süre: 3–7 gün + düzeltme.
- ☐ Mesafeli satış sözleşmesi + ön bilgilendirme formu + cayma/iade politikası (cayma istisnaları, ev yapımı gıda, kişiye özel).
- ☐ Kullanım koşulları, satıcı sözleşmesi, komisyon bilgisi, yasaklı ürünler (özellikle **gıda ve kozmetik** satışı; evde gıda üretimi için gereken kayıt/izin).
- ☐ Gizlilik, KVKK aydınlatma, çerez bilgisi (Google Fonts IP aktarımı, yurt dışı aktarım m.9, açık rıza metinleri, **hesap silmede sipariş kayıtlarının saklama süresi**).
- ☐ **KVKK VERBİS kayıt yükümlülüğü ve veri sorumlusu/irtibat kişisi:** gerekip gerekmediğini (çalışan sayısı, yıllık mali bilanço, özel nitelikli veri) **avukata danışın**; gerekirse kaydı yaptırın.
- ☐ **Ticari elektronik ileti (e-posta bülteni/öneri) izni ve İYS:** "oneri" kategorisi bildirimlerin açık onayla gittiğini avukata gösterin.
- ☐ Alan adı üzerindeki marka tescili (Femoria) — TÜRKPATENT araştırması (isteğe bağlı ama önerilir).

## 10. Arama motoru ve paylaşım (noindex kaldırma)
Test yayınında her yanıta `X-Robots-Tag: noindex, nofollow` eklenir (`vercel.json`). **Yalnız yukarıdakiler bittikten ve avukat onayından sonra** kaldırın.
- ☐ `vercel.json` içindeki `X-Robots-Tag` kaydını **silin** (`vercel.json`'da yoksa zaten kapalıdır; yoksa `_headers`/`serve.json`'ı da kontrol edin). Dağıtım sonrası `curl -sI https://ALANADI | grep -i robots` boş olmalı.
- ☐ `robots.txt` ve site haritası: SEO dalındaki (`docs/seo-yayin-listesi.md`) adımlar; hash tabanlı yönlendirici arama motoru için sınırlıdır, ürün sayfaları için sunucu tarafı önizleme adresleri (`/p`, `/m`, `/k`) o dalda hazırlanmıştır.
- ☐ **Google Search Console** ve Bing Webmaster'a siteyi ekleyin (DNS TXT ile doğrulama), site haritasını gönderin. Süre: 30 dk.
- ☐ **Paylaşım önizlemesi:** WhatsApp/Telegram/Instagram'da bir bağlantı atın; başlık, açıklama ve görsel (1200×630 `og-image.png`) görünmeli. Önizleme önbelleği için [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) ile yenileyin.

## 11. Gerçek cihaz test matrisi
Her satırı **gerçek cihazda** (emülatör değil) deneyin; hata bulursanız not alın. Süre: 2–4 saat.
| Cihaz / ortam | Dene |
|---|---|
| ☐ iPhone Safari (iOS son sürüm) | kayıt + e-posta onayı, giriş, ürün ekleme (fotoğraf, ses), sepet, **iyzico 3D Secure**, ödeme sonrası dönüş, "Ana ekrana ekle", klavye/alt menü çakışması |
| ☐ Android Chrome | aynı akış + **web push izni ve bildirim**, geri tuşu, ana ekran simgesi (maskable) |
| ☐ Masaüstü Chrome / Safari / Firefox | tüm akış, 1280px düzen, yönetim paneli |
| ☐ Yavaş ağ / çevrimdışı | uçak modu → "İnternet yok" şeridi ve "Tekrar dene" düğmeleri |
| ☐ **iyzico 3D Secure** | canlıda küçük tutarlı gerçek kart; banka SMS doğrulaması; iptal ve geri dönüş ekranları |
| ☐ **Push bildirimi** | izin ver → mesaj/sipariş bildirimi geliyor mu, tıklayınca doğru sayfa açılıyor mu |
| ☐ **WhatsApp önizleme** | ürün/ana sayfa bağlantısı görsel + başlıkla açılıyor mu |
| ☐ E-posta kutuları | Gmail, Outlook, iCloud: kayıt onayı, şifre sıfırlama, sipariş e-postası; spam kontrolü |
| ☐ Ekran okuyucu / büyük yazı | VoiceOver/TalkBack ile giriş ve ödeme; Ayarlar'da yazı boyutu |
- ☐ Test hesapları: en az bir alıcı + bir satıcı + yönetici hesabı; gerçek kişilerin verisiyle test yapmayın.

## 12. Canlı ilk gün planı
- ☐ **Önce kendi küçük gerçek siparişiniz:** düşük tutarlı (örn. 20–50 TL) bir ürünle satıcı hesabınızdan ilan açın, **başka bir kartla/hesapla** alın → iyzico canlı → "Teslim aldım" → hakediş iyzico paneline düşüyor mu, komisyon doğru mu (%10 / `PLATFORM_COMMISSION`).
- ☐ **İade provası:** başka bir küçük siparişi iptal edin / iade ettirin; iyzico'da iade göründü, kartınıza döndü mü, sipariş durumları ve e-postalar doğru mu.
- ☐ **Zamanlayıcı provası:** `zamanlayici` çıktısı ve e-posta kuyruğu (`select ... from notifications order by created_at desc limit 20`), otomatik onay/kargo süresi mantığı (gerekirse `SHIP_DAYS`'i geçici 1'e çekip deneyin, sonra geri alın).
- ☐ Yönetim paneli: moderasyon kuyruğu, şikayetler, sorun bildirimleri çalışıyor mu. **Moderasyon yanlış red riski** için ilk haftada reddedilenleri (`reddedildi`) günlük gözden geçirin ([moderasyon.md](moderasyon.md)).
- ☐ **Küçük kapalı lansman:** ilk gün 5–20 tanıdık satıcı/alıcı; sorun yoksa duyuru. Gözcü: ilk 48 saat Supabase log + hata tablosu + e-posta teslimi.
- ☐ Lansman günü bir kişi **nöbetçi** (telefon açık, §14).

## 13. Geri alma (rollback) planı
- **Site (ön yüz):** Vercel → Deployments → önceki başarılı dağıtımın "⋯ → Promote to Production" (1 dk). Kod geri alma ve bakım için `js/config.js → MAINTENANCE.on = true` yayını (kısa mesajlı bakım ekranı) da hazırdır.
- **Edge Function:** önceki sürümü `git checkout <eski-etiket> -- supabase/functions` ile geri alıp `supabase functions deploy ...`; secrets değişmez.
- **Migration:** otomatik geri alma yoktur. İlke: (1) migration'ı uygulamadan **elle yedek**; (2) sorunda yeni bir "düzeltme migration"ı yazın; (3) felaket durumunda PITR ile zamana dönün (§7). `20261206000045_consents` geri dönüşü: dosya başındaki `drop function / drop table` satırları (veri kaybı: onay kayıtları).
- **iyzico:** canlıda sorun olursa Supabase'te `supabase secrets unset IYZICO_API_KEY` ile ödeme uçlarını kapatın (sepet/ödeme "kullanılamıyor" döner; ürün listeleme etkilenmez) ve satıcılara elden teslim seçeneği önerin.
- ☐ Bu planı **bir kez prova edin** (Vercel'de bir önceki dağıtıma dönüp geri gelin).

## 14. Destek süreci
- ☐ **Kim yanıtlar:** destek e-postasını (`LEGAL.email`) ve `ADMIN_EMAIL`'i okuyan kişi(ler)i adlandırın; tatil/yedek kişiyi belirleyin.
- ☐ **SLA hedefi (öneri):** ilk yanıt 1 iş günü; ödeme/güvenlik konusu 4 saat (iş saatinde); KVKK başvurusu yasal en geç **30 gün** (iç hedef 7 gün); tüketici şikâyeti 2 iş günü.
- ☐ Hazır yanıt şablonları: iade, "ürün gelmedi", "ödeme çekildi sipariş yok", hesap silme, şifre sıfırlama gelmedi.
- ☐ **Sorun bildirimi** (Siparişlerim → "Sorun bildir") kuyruğunu yönetim panelinden günlük kontrol edin; 48 saatten uzun bekleyen kalmasın.
- ☐ **Güvenlik bildirimi** adresi (`securityEmail`, `SECURITY.md`) izleniyor mu.
- ☐ Acil durum iletişim zinciri: Supabase/Vercel/iyzico destek hesapları ve numaraları bir yerde yazılı.

## 15. İzleme ve uyarılar
- ☐ **Dış izleme:** [UptimeRobot](https://uptimerobot.com) ya da benzeri ile `https://ALANADI` ve `https://<PROJE-REF>.supabase.co/functions/v1/odeme-sonuc` (200/405/401 dönmesi normal; yanıt vermesi önemli) 5 dakikada bir; uyarı e-postası/SMS.
- ☐ **Vercel:** Settings → Notifications → deployment failed/succeeded; Analytics isteğe bağlı (çerezsiz).
- ☐ **Supabase:** Logs → uyarı kuralları (Edge Function hataları, veritabanı CPU/disk, Auth hataları); Project Settings → Usage kota uyarıları. Haftada bir `select * from public.client_errors order by created_at desc limit 50` ([hata-izleme.md](hata-izleme.md)).
- ☐ **Resend:** teslim edilemeyen/şikâyet oranı panosu; limit uyarısı.
- ☐ **iyzico:** panelde günlük hakediş/iade raporu; şüpheli işlem bildirimlerine e-posta.
- ☐ **Bütçe uyarıları:** Gemini (AI Studio) kota/bütçe, Supabase harcama sınırı, Resend kotası.

## 16. Son kontrol (tek bakışta)
- ☐ `js/config.js → LEGAL` dolu, `MAINTENANCE.on` **false**, `PUSH.vapidPublicKey` (kullanılıyorsa) dolu.
- ☐ `supabase secrets list` içinde §5'teki tüm zorunlu adlar var; `IYZICO_BASE_URL` canlı.
- ☐ `select jobname from cron.job;` → `femoria-zamanlayici` ve `femoria-purge-removed-photos` var, `active = true`.
- ☐ Resend alan adı "Verified", Supabase SMTP açık, şablonlar yapıştırıldı.
- ☐ Auth: onay açık, CAPTCHA kararı verildi, localhost ve test adresleri temiz, parola ayarı istemciyle uyumlu.
- ☐ Yedek/PITR açık, geri yükleme provası yapıldı.
- ☐ Avukat metinleri onayladı, VERBİS kararı verildi, mali müşavir faturayı/vergi akışını onayladı.
- ☐ noindex kaldırıldı (yalnız yayına hazırken), Search Console eklendi.
- ☐ Gerçek cihaz matrisi + canlı küçük sipariş + iade provası tamam.
- ☐ İzleme/uyarılar ve nöbetçi hazır.

> Bir madde bu belgedeki bilgiyle çelişiyorsa **gerçeği Supabase/iyzico/Vercel panelleri belirler**; sonra bu belgeyi düzeltin.


## Vitrin modu (ödeme kapalı yayın)
Şirket/iyzico canlı hazır değilse site ödemesiz açılır; ayrıntı ve ödemeyi açma adımları: `docs/vitrin-modu.md` (migration 46 çalıştırılır, `odeme` fonksiyonu yeniden deploy edilir).
