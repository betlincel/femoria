# Hata izleme

Femoria, tarayıcıda oluşan hataları üçüncü taraf bir servis kullanmadan kendi Supabase veritabanında toplar
(CSP `script-src 'self'` korunur, dışarıya veri gitmez).

## Nasıl çalışır
- `js/errors.js` `window` `error` ve `unhandledrejection` olaylarını dinler. Ödeme, sepet ve sipariş akışlarındaki
  mevcut `catch` blokları ayrıca `reportError(err, { ctx: "odeme" })` çağırır (davranış değişmez).
- Hata `log_client_error` RPC'si ile gönderilir. `client_errors` tablosuna doğrudan yazılamaz.
- Aynı hata imza ile tek satırda toplanır (`count` artar; sayaç aynı imza için dakikada en çok bir kez artar).
- İstemci tarafı sınırlar: oturum başına en çok 20 kayıt, gönderimler arası en az 1,5 sn, aynı imza oturumda bir kez.
- Hata izleme kendi hatasına yol açmaz; her şey `try/catch` içindedir, başarısızlık sessizdir.

## Ne toplanır
Kısaltılmış hata mesajı (en çok 300 karakter), yığın izi (en çok ~2 KB), sayfa rotası (**sorgu parametresi olmadan**,
UUID'ler `:id` yapılır), kısa tarayıcı/işletim sistemi özeti, ekran genişliği, oturum açık mı bilgisi, bağlam
(`ctx`: odeme, sepet, siparis, pencere, soz) ve oturum açıksa yalnızca profil kimliği (sunucu `auth.uid()` ile ekler).

## Ne toplanmaz (KVKK notu)
E-posta, telefon, adres, ad-soyad, mesaj içeriği, sorgu parametreleri, IP adresi ve çerez toplanmaz. Mesaj ve yığın
içindeki e-posta, uzun rakam dizileri (telefon/IBAN/kart benzeri), JWT benzeri belirteçler ve `?...` sorgu
dizeleri istemcide maskelenir. Kayıtlar 90 günden fazla tutulmamalıdır (aşağıya bakın). Aydınlatma metninde "teknik
hata kayıtları" ifadesi yer alabilir.

## Nasıl bakılır
Yönetim paneli, **Hatalar** sekmesi: imzaya göre gruplu, son görülmeye göre sıralı liste (mesaj, sayı, rota, tarayıcı,
yığın izi). **Temizle** düğmesi tüm kayıtları siler. Okuma ve silme yalnız yöneticiye açıktır (`is_admin()`).
SQL ile: `select * from public.admin_client_errors(100);` (yönetici oturumuyla) ya da Table Editor'dan `client_errors`.

## Kurulum
Supabase SQL Editor'de `supabase/migrations/20261206000034_error_log.sql` dosyasını çalıştırın (tekrar çalıştırılabilir).

## Eski kayıtları temizleme
`public.purge_old_client_errors()` 90 günden eski kayıtları siler ve silinen sayıyı döndürür. Zamanlayıcıya bağlı değildir;
SQL Editor'de ayda bir `select public.purge_old_client_errors();` çalıştırın. İsterseniz pg_cron ile:
`select cron.schedule('hata-temizle', '17 3 * * 0', $$select public.purge_old_client_errors()$$);`
