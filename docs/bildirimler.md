# Bildirimler (e-posta + sitede)

Femoria iki yerde bildirim üretir: **sitede** (`#/bildirimler`, her zaman) ve **e-postayla** (kategori tercihine göre).
Kayıtlar `notifications` tablosuna yazılır; `zamanlayici` işlevi 5 dakikada bir kuyruktakileri Resend ile gönderir.

## 1) Resend kurulumu (adım adım)

1. https://resend.com adresinde hesap açın.
2. **Domains > Add Domain**: gönderim alan adınızı ekleyin (ör. `alanadiniz.com`).
3. Resend'in verdiği **SPF (TXT)**, **DKIM (CNAME/TXT)** ve isteğe bağlı **DMARC** kayıtlarını alan adı DNS'ine ekleyin; durum "Verified" olunca devam edin.
4. **API Keys > Create API Key** (yetki: *Sending access*). Değeri yalnızca Supabase secret olarak saklayın; sohbete, depoya, e-postaya yazmayın.
5. Secret'ları tanımlayın:
   ```
   supabase secrets set RESEND_API_KEY=<resend-anahtari> MAIL_FROM="Femoria <bildirim@alanadiniz.com>" \
     SITE_URL=https://alanadiniz.com ZAMANLAYICI_SECRET=<uzun-rastgele-deger> ADMIN_EMAIL=<yonetici-adresi>
   ```
   | Secret | Ne için |
   |---|---|
   | `RESEND_API_KEY` | Yoksa e-posta gönderilmez, bildirimler kuyrukta bekler (3 gün sonra eskir) |
   | `MAIL_FROM` | Gönderen; doğrulanmış alan adından olmalı |
   | `SITE_URL` | E-postadaki bağlantılar (`SITE_URL#/...`) ve tercih sayfası yönlendirmesi |
   | `ZAMANLAYICI_SECRET` | Cron kimliği **ve** "bu tür e-postaları kapat" jetonlarının imza anahtarı (etiketli türetme; ayrı gizli değer yok). Değiştirirseniz eski e-postalardaki kapatma bağlantıları geçersiz olur |
   | `ADMIN_EMAIL` | Yönetici bildirimleri (sorun bildirimi) |
6. Dağıtım:
   ```
   supabase db push                                   # 20261206000029_notifications_v2.sql
   supabase functions deploy zamanlayici --no-verify-jwt
   supabase functions deploy bildirim-tercih --no-verify-jwt
   ```
   (`supabase/config.toml` içinde `bildirim-tercih` için `verify_jwt = false` da tanımlıdır.)
7. Cron: `supabase/cron/zamanlayici-schedule.sql` dosyasını SQL Editor'de, yer tutucuları doldurarak **bir kez** çalıştırın (zaten kuruluysa yeniden gerekmez).

## 2) Test e-postası

- Kendi hesabınızla bir ürüne fiyat düşürüp başka bir hesapla favorileyin ya da SQL Editor'de:
  `select public.notify('<kullanici-uuid>', 'teklif', 'Deneme', 'Test iletisi', '/urunler');`
- En geç 5 dakikada gelir. Hemen denemek için zamanlayıcıyı elle çağırın:
  `curl -X POST https://<proje>.supabase.co/functions/v1/zamanlayici -H "x-cron-secret: <ZAMANLAYICI_SECRET>"` (yanıtta `log` listesi görünür).
- Gelmediyse: `select kind, error, attempts from notifications order by created_at desc limit 10;` (`error` sütunu nedeni söyler: "kullanıcı kapattı", "RESEND ..." vb.).
- Gönderilen e-postada "Bu tür e-postaları kapat" bağlantısını deneyin; sayfa "Tamam, kapattık" demeli ve `profiles.notification_prefs` güncellenmeli.

## 3) Hangi bildirim ne zaman gider

| Tür (`kind`) | Kategori | Ne zaman | Kapatılabilir mi |
|---|---|---|---|
| `yeni_siparis`, `odeme_onaylandi`, `kargoda`, `kargo_hatirlatma`, `onay_hatirlatma`, `odeme_hatirlatma` | sipariş | Sipariş/ödeme/kargo olayları; ödeme hesabı hatırlatması ürünü yayınlayalı 3 gün geçmiş, ödeme hesabı kapalı satıcıya **bir kez** | Evet (sipariş) |
| `degerlendirme_istegi`, `yorum_yaniti` | sipariş | Teslim edilen siparişin alıcısına "Siparişinizi değerlendirir misiniz?" (son 14 gün, henüz yorum yoksa, sipariş başına **en fazla bir**; `orders.review_prompted_at`); satıcı yoruma yanıt yazınca yorum sahibine | Evet (sipariş) |
| `iptal`, `sorun`, `odeme_hesabi`, `ilan`, `yonetici_sorun` | sipariş (zorunlu) | Sipariş iptali/iade, sorun bildirimi, ödeme hesabı (IBAN) değişikliği, ilanın kaldırılması | **Hayır** (işlemsel/güvenlik) |
| `mesaj` | mesaj | Yeni mesaj; içerik yazılmaz. Aynı sohbet için 30 dakikada en fazla bir; alıcı sohbeti son 10 dakikada açtıysa gönderilmez | Evet |
| `teklif`, `ozel_teklif` | teklif | Özel sipariş ve pazarlık teklifleri | Evet |
| `fiyat_dustu` | fiyat | Favorideki ürünün fiyatı en az %2 (ve 1 TL) düşünce; ürün başına kullanıcıya 3 günde 1, kullanıcıya günde en fazla 3 e-posta; satıcıya ve satıcıyı engelleyene gitmez | Evet |
| `hos_geldin` | hesap | Yeni üyelik; e-posta adresi doğrulanınca, bir kez | Ana anahtar kapalıysa gitmez |
| `oneri` | öneri (ticari) | **Altyapı hazır, toplu gönderim yok.** Yalnız açık rıza verenlere | Varsayılan **kapalı** |

Tüm bildirimler (e-posta kapalı olsa da) `#/bildirimler` sayfasında görünür; 120 günden eski gönderilmişler silinir.
Ana anahtar (`notifications_enabled=false`) kapalıysa zorunlu olmayan hiçbir e-posta gitmez; eski kullanıcıların ayarı korunur.
Tercihler `profiles.notification_prefs` (jsonb: `siparis`, `mesaj`, `teklif`, `fiyat`, `oneri`); eksik anahtar = açık (`oneri` hariç = kapalı).
Tercih hem kuyruğa girerken (`notifications_gate` tetikleyicisi) hem gönderim anında denetlenir.

## 4) KVKK / ticari ileti notu

- **İşlemsel** iletiler (sipariş, ödeme, kargo, iade, güvenlik) sözleşmenin ifası ve hesap güvenliği içindir; ticari ileti sayılmaz. Zorunlu olanlar kapatılamaz ve Ayarlar'da açıkça yazar.
- **Ticari** iletiler (öneri/bülten, 6563 sayılı Kanun ve Ticari İletişim Yönetmeliği) **önceden açık rıza** ister: bu yüzden varsayılan kapalı, açarken onay penceresi çıkar, rıza tarihi `profiles.commercial_consent_at` alanına sunucuda yazılır (kapatınca silinir). Her ticari e-postada tek tıkla reddetme bağlantısı ve `List-Unsubscribe` başlığı bulunur; reddedilen kategoriye yeniden izin yalnız Ayarlar'dan verilebilir.
- Fiyat düşüşü ve mesaj bildirimleri kullanıcının kendi eylemine (favori, sohbet) bağlı hizmet iletileridir; yine de kategori bazında kapatılabilir.
- Mesaj metni, kullanıcı yazısı hiçbir e-postaya konmaz (oltalama ve gizlilik).
- Aydınlatma metninde "e-posta ile bildirim" amacının ve saklama süresinin (bildirimler 120 gün) yer aldığını kontrol edin.

## 5) Notlar

- `bildirim-tercih` Supabase'in varsayılan `*.supabase.co` alanında HTML'i metin olarak sunar; bu alanda işlev kapatma sonrası `SITE_URL#/bildirimler?tercih=kapandi` adresine yönlendirir (özel alan adında kendi sade onay sayfasını gösterir).
- Hız sınırı: IP başına 20/dk-120/sa, kullanıcı başına 5/dk-30/sa; geçersiz/süresi dolmuş jeton ve silinmiş kullanıcı aynı yanıtı verir. Jeton 120 gün geçerlidir.

## 6) Canlı bildirim (uygulama açıkken)

`notifications` tablosu Supabase Realtime yayınına eklenir (`20261206000030_push.sql`; RLS "sahibi görür" sayesinde herkes yalnız kendi satırını alır, istemci ayrıca `user_id` süzgeci kullanır). Yeni bildirimde rozet anında artar, kısa bir toast çıkar (tıklayınca ilgili sayfa; kapatma düğmesi ve Esc), `#/bildirimler` açıksa liste güncellenir. Sohbet o kişiyle açıksa o sohbetin mesaj bildirimi gösterilmez; kısa sürede çok bildirim gelirse tek toast'ta birleşir. Bağlantı kopunca sessizce yeniden bağlanır. Ek kurulum gerekmez (`supabase db push` yeter).

## 7) Web push kurulumu (uygulama kapalıyken telefon/masaüstü bildirimi)

1. **VAPID anahtarı üretin** (bir kez): `npx web-push generate-vapid-keys`. Çıktıdaki *Public Key* herkese açıktır, *Private Key* gizlidir.
2. **Secret'ları tanımlayın** (değerleri depoya/sohbete yazmayın):
   ```
   supabase secrets set VAPID_PUBLIC_KEY=<public-key> VAPID_PRIVATE_KEY=<private-key> VAPID_SUBJECT=mailto:<iletisim-adresi>
   ```
   `VAPID_SUBJECT`: `mailto:` adresi ya da `https://` site adresi. Anahtarı sonradan değiştirirseniz mevcut abonelikler çalışmaz (5 hatada kendiliğinden silinir, kullanıcılar yeniden açar).
3. **Genel anahtarı siteye yazın**: `js/config.js` içinde `PUSH = { vapidPublicKey: "<public-key>" }`. Boş bırakılırsa tüm push arayüzü gizli kalır.
4. **Yayınlayın**:
   ```
   supabase db push                                       # 20261206000030_push.sql
   supabase functions deploy push-gonder --no-verify-jwt
   supabase functions deploy zamanlayici --no-verify-jwt  # push adımı eklendi
   ```
5. **Anlık gönderim (isteğe bağlı)**: `supabase/cron/push-anlik.sql` dosyasını SQL Editor'de bir kez çalıştırın (gizli değer içermez; Vault'taki `femoria_project_url` ve `femoria_zamanlayici_secret` kayıtlarını çalışma anında okur). Çalıştırmazsanız `zamanlayici` kuyruğu 5 dakikada bir gönderir (en geç 5 dk gecikme).

**Nasıl çalışır:** bildirim eklenince `push_sent_at` boştur; `push-gonder` / `zamanlayici` satırı sahiplenir, tercihi (`notification_push_allowed`: e-postadaki kategori tercihleri; iptal/sorun/ödeme hesabı/ilan her zaman; `hos_geldin` push olmaz; `oneri` yalnız rızayla) denetler ve kullanıcının her cihazına gönderir. E-posta ana anahtarı push'u etkilemez; push'un ana anahtarı cihazın abone olmasıdır. Mesaj bildiriminde metin yoktur ("X size yeni bir mesaj gönderdi"); aynı sohbet için 2 dakikada en çok 1 push. 404/410 dönen abonelik silinir; geçici hatada `fail_count` artar, 5 ardışık hatada silinir. 1 saatten eski bildirim için push gönderilmez. Sonuç `notifications.push_note` sütunundadır (`gonderildi`, `abonelik yok`, `kullanıcı kapattı`, `sınır`, `eskidi`).

**Kullanıcı tarafı:** izin sayfa açılır açılmaz istenmez; yalnız Ayarlar > "Telefona bildirim" anahtarı ya da ilk sohbet/ödemeden sonra bir kez çıkan kart ("Şimdi değil" bir daha sorulmaz). Çıkışta bu cihazın aboneliği bırakılır; aynı cihaza başka hesapla girilirse abonelik o hesaba geçer.

**iPhone/iPad:** web push yalnız **ana ekrana eklenmiş** uygulamada çalışır (Safari > Paylaş > Ana Ekrana Ekle, iOS 16.4+). Tarayıcıda Ayarlar bu açıklamayı gösterir, anahtar kapalı kalır.

**Test:** iki tarayıcı/cihazla giriş yapın, birinde Ayarlar'dan anahtarı açın, diğerinden mesaj yazın; ya da SQL Editor'de `select public.notify('<kullanici-uuid>', 'teklif', 'Deneme', 'Test iletisi', '/urunler');` ve ardından
`curl -X POST https://<proje>.supabase.co/functions/v1/push-gonder -H "x-cron-secret: <ZAMANLAYICI_SECRET>"` (yanıtta `log`). Olmazsa: `select kind, push_note from notifications order by created_at desc limit 10;` ve `select count(*) from push_subscriptions;`.

**Mobil uygulama (Capacitor):** bu aşama yalnız web. Yerel push için Android'de FCM, iOS'ta APNs gerekir (`@capacitor/push-notifications`, cihaz belirteçlerini ayrı bir tabloda saklayıp aynı kuyruktan FCM/APNs'e göndermek); Web Push abonelikleri Capacitor WebView'inde çalışmaz.
