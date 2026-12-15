# Mobil uygulama (Capacitor) ön denetimi

Yalnızca rapor: koda dokunulmadı. Amaç: mevcut web sitesini Capacitor (iOS + Android WebView) ile paketlemeden önce çıkabilecek sorunları ve işi sıralamak.

## 0. Temel fark: origin
Capacitor varsayılanı: Android `https://localhost`, iOS `capacitor://localhost` (`server.androidScheme` / `iosScheme` ile değişir). Site ise `https://femoriacom.vercel.app` altında çalışıyor. İki seçenek:
* **A. Paketlenmiş web (önerilen başlangıç değil):** `www` klasörü uygulamayla gelir, origin `capacitor://localhost`. Tüm dış istekler CORS/CSP ile yeniden düşünülmelidir.
* **B. `server.url` ile canlı siteyi yüklemek:** origin `https://femoriacom.vercel.app` kalır; CSP, çerez, SW, OAuth farkları çok azalır. Ama Apple "yalnızca web sitesi sarmalayıcısı" gerekçesiyle reddedebilir (Guideline 4.2): push, kamera, paylaşım, yerel gezinme gibi yerel değer gerekir. Başlangıç için B + yerel eklentiler (push, paylaşım, kamera) en hızlısıdır; mağaza onayı için ayrıca değer katan yerel özellikler gerekir.

## 1. Sorun çıkarabilecek yerler (kodda bulunanlar)
| Alan | Bulgu (dosya) | Capacitor'da risk | Yapılacak |
|---|---|---|---|
| Hash yönlendirici | `#/…` (js/router.js) | Yerel WebView'de sorunsuz; derin bağlantı `/#/urun/ID` ile doğrudan eşleşir | Yok. Paylaşım adresleri `/p/<id>` (api/urun.js) uygulamayı açmak için ayrıca universal link ister (bkz. §4) |
| Servis çalışanı | `sw.js`, `js/app.js:419` yalnız `https:` ile kaydeder | iOS `capacitor://` şemasında SW **kaydolmaz** (çalışmaz, hata vermez); Android `https://localhost` altında çalışır ama gereksiz | Yerel kabukta SW kaydını atlamak (`Capacitor.isNativePlatform()`); çevrimdışı için varlıklar zaten uygulamada |
| Web Push | `js/push.js` (`PushManager`, VAPID), `sw.js` push olayı | WKWebView'de Web Push yok (iOS 16.4+ yalnız ana ekrana eklenmiş Safari PWA'da); Android WebView'de Push API güvenilmez | `@capacitor/push-notifications`: Android FCM, iOS APNs (Apple Developer hesabı + APNs anahtarı). Cihaz belirteçleri için yeni tablo (`push_aboneleri` benzeri `device_tokens`), `supabase/functions/push-gonder` FCM/APNs'e de göndermeli. Web aboneliği arayüzü yerel kabukta gizlenmeli (`js/push.js` `hasApi` zaten bayrak gibi çalışır) |
| localStorage | 12 kullanım: oturum (`femoria-auth`), sepet/favoriler, yer, son ziyaret (js/store.js, supabase.js) | iOS WKWebView depolaması sistem belleği baskısında / 7 gün kullanılmayınca temizlenebilir (özellikle `capacitor://`); oturum kaybı | Oturumu `@capacitor/preferences` (Keychain/SharedPreferences) ile saklayan özel `storage` bağdaştırıcısı (`createClient({auth:{storage}})`); sepeti sunucuya taşımak opsiyonel |
| Dosya / kamera | `<input type="file" accept="image/*">` (js/views/profil.js; sat akışı), mikrofon `getUserMedia({audio})` (js/views/sohbet.js) | Android WebView'de dosya seçici `WebChromeClient` ister (Capacitor sağlar); iOS'ta `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSMicrophoneUsageDescription` Info.plist metinleri ZORUNLU; Android'de `CAMERA`, `RECORD_AUDIO` izinleri | İzin metinlerini Türkçe yazmak; kamera için `@capacitor/camera` daha sağlam. `MediaRecorder` (sesli mesaj) iOS WKWebView'de çalışır ama codec `audio/mp4`; sunucu tarafında `webm` varsayımı var mı kontrol edin |
| Konum | `navigator.geolocation` (js/components.js) | iOS `NSLocationWhenInUseUsageDescription`; Android `ACCESS_COARSE/FINE_LOCATION` | `@capacitor/geolocation` ya da izin metinleri; Nominatim (OpenStreetMap) çağrısı `connect-src`te var |
| Ses tanıma / okuma | `SpeechRecognition`, `speechSynthesis` (js/ui.js; Ayşe Abla, Sesle Vitrin) | `SpeechRecognition` WKWebView ve Android WebView'de **yok/kararsız** → sesle özellikleri düşer | Yerel eklenti (`@capacitor-community/speech-recognition`) ya da özelliği sunucu tarafı transkripsiyona taşımak. Kod zaten `Recognition` yoksa gizleniyor mu denetlenmeli |
| iyzico 3D Secure | `js/views/odeme.js:259` `location.href = payUrl` (iyzico sayfası), dönüş `return_url = location.origin + location.pathname` (js/api.js:602) ve `supabase/functions/odeme-sonuc` | Aynı WebView içinde tam sayfa gezinmesi çalışır ama (a) dönüş adresi `capacitor://localhost` olur: sunucudaki `safeReturnUrl` (supabase/functions/_shared/cors.ts) yalnız http(s) kabul eder; `capacitor://` reddedilip `SITE_URL`'e düşer (kullanıcı ödeme sonrası uygulamaya değil tarayıcı sitesine döner), (b) iOS'ta 3DS banka sayfası bazı bankalarda açılmaz/uygulamaya atlar (App-to-App) | Ödemeyi `@capacitor/browser` (SFSafariViewController / Custom Tabs) ile açıp dönüşü evrensel bağlantı/URL şemasıyla yakalamak; `return_url`'u sabit `https://alanadi.com/#/siparislerim` yapıp uygulamaya App Link ile döndürmek. Apple: dijital olmayan, fiziksel ürün satışı olduğundan iyzico kullanımı App Store IAP zorunluluğuna **girmez** (Guideline 3.1.3(e)), yine de inceleme notu yazın |
| Supabase e-posta / OAuth yönlendirmeleri | `authRedirectUrl()` = `location.origin + pathname` (js/supabase.js), PKCE, `detectSessionInUrl` | Onay/şifre e-postasındaki bağlantı tarayıcıda (Safari/Chrome) açılır, uygulamada değil; `capacitor://localhost` adresi Supabase Redirect URL listesinde yok | Özel şema/Universal Link (`femoria://auth` ya da `https://alanadi.com/…` + AASA/`assetlinks.json`), `@capacitor/app` `appUrlOpen` olayında `supabase.auth.exchangeCodeForSession(url)`; Supabase Redirect URLs'e eklemek; e-posta şablonlarında adres |
| Google Fonts | index.html (fonts.googleapis.com / gstatic) | Çevrimdışı açılışta yazı tipi gelmez; uygulama mağazası gizlilik beyanında 3. taraf istek; KVKK | Plus Jakarta Sans'ı woff2 olarak depoya alıp kendi alanımızdan sunmak (CSP `font-src 'self'`) |
| CSP / origin | `vercel.json` CSP `script-src 'self'`, `connect-src` yalnız Supabase + Nominatim, `frame-ancestors 'none'`, COOP/CORP `same-origin` | Seçenek A'da CSP başlıkları (HTTP) uygulanmaz; meta CSP gerekir. Supabase CORS `capacitor://localhost` kökenine izin verir (anon anahtarla), fakat Edge Function'ların `Access-Control-Allow-Origin` izin listesi (SITE_URL) bu kökeni reddeder | Edge Function CORS listesine `capacitor://localhost` ve `https://localhost` ekleyin; ya da seçenek B |
| Durum çubuğu / güvenli alan | `viewport-fit=cover`, `env(safe-area-inset-bottom)` çoğu altta (js/…/css) | Üst güvenli alan yalnız sohbet / sat / ürün galerisi başlıklarında var; ana site başlığı (`#site-header`, index.html) kullanmıyor → çentik/durum çubuğunun altında kalabilir | Başlığa `padding-top: env(safe-area-inset-top)`; `@capacitor/status-bar` ile stil/renk; `theme-color` yerine yerel ayar |
| Klavye | `hideBarOnKeyboard` (components.js) görünüm yüksekliğine bakar | WebView klavyesi yerleşimi farklı itebilir | `@capacitor/keyboard` `resize: "body"` ya da `native`; sohbet/ödeme formlarında deneme |
| Paylaşım | `navigator.share` + panoya yazma (urun.js, magaza.js) | WebView'de `navigator.share` yok/kısıtlı; pano izni | `@capacitor/share` |
| Geri tuşu (Android) | hash yönlendirici + `history.back()` | Donanım geri tuşu uygulamayı kapatabilir | `@capacitor/app` `backButton` olayında `history.back()` ya da çıkış onayı |
| Harici bağlantılar | `target=_blank`, `window.open` | Uygulamayı terk eder, geri dönüş yok | `@capacitor/browser` |

## 2. Mağaza gereklilikleri
* Apple Developer (99 $/yıl), Google Play (25 $ tek sefer); uygulama simgeleri/ekran görüntüleri; gizlilik politikası URL'si (var: yasal sayfalar) ve KVKK; Apple "App Privacy" ve Play "Data safety" formları (konum, ses, fotoğraf, e-posta, ödeme).
* **Hesap silme**: Apple, hesap oluşturan uygulamalarda uygulama içinden hesap silmeyi zorunlu kılar. Kodda hesap silme akışına atıf var (js/store.js); Ayarlar'da görünür ve çalışır olduğunu cihazda doğrulayın.
* Kullanıcı içeriği (ürün/yorum/sohbet): Apple 1.2 gereği şikâyet, engelleme ve moderasyon (var: report.js, moderasyon).

## 3. Yapılacaklar ve tahmini sıra (1 geliştirici)
1. Karar: seçenek A mı B mi (yarım gün). Önerim: B ile başlayıp yerel eklentileri ekleyerek A'ya gitmek.
2. Capacitor iskeleti (`npx cap init/add ios/android`), simge/splash, güvenli alan ve durum çubuğu (1–2 gün).
3. Oturum depolaması (Preferences) + e-posta/OAuth derin bağlantısı + Supabase Redirect URL'leri (2–3 gün).
4. Ödeme: iyzico'yu `@capacitor/browser` ile açma + dönüş bağlantısı + `return_url` sunucu izin listesi (2–3 gün, **en riskli**; gerçek 3DS ile iOS/Android cihazda test).
5. Push: FCM/APNs, cihaz belirteçleri tablosu, `push-gonder` genişletmesi, izin akışı (3–5 gün; Apple hesabı gerekir).
6. Kamera/dosya/mikrofon/konum izinleri ve metinleri, ses tanıma alternatifi (2–3 gün).
7. SW'yi yerelde devre dışı bırakma, Google Fonts'u yerel yapma, geri tuşu, paylaşım eklentisi (1–2 gün).
8. Evrensel bağlantılar: `/p/<id>`, `/m/<id>` → uygulama (AASA + `assetlinks.json`, 1–2 gün).
9. Gerçek cihaz testleri (iOS + Android, farklı bankalar), TestFlight / Play dahili test, mağaza formları ve inceleme (1–2 hafta takvim süresi).

Toplam: ~3–4 hafta geliştirme + mağaza inceleme süresi.
