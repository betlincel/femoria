# Güvenlik Politikası

## Zafiyet bildirimi
Femoria'da bir güvenlik açığı bulduysanız lütfen **[güvenlik e-postası — yayından önce doldurun; js/config.js → LEGAL.securityEmail ile aynı olsun]** adresine yazın.
Açığı herkese açık bir issue, sosyal medya ya da sohbet kanalında paylaşmayın.

Bildiriminize şunları ekleyin: açığın tanımı, yeniden üretme adımları, etkilenen sayfa/işlev ve (varsa) kanıt.
Gerçek kullanıcı verisine erişmeyin; kanıt için kendi test hesabınızı kullanın.

## Süreç
- Bildirimi 3 iş günü içinde teyit etmeyi, 30 gün içinde değerlendirip dönmeyi hedefleriz.
- Düzeltme yayımlanana kadar ayrıntıları gizli tutmanızı, yayımdan sonra birlikte duyuru yapmayı rica ederiz (sorumlu ifşa).
- İyi niyetle, aşağıdaki kapsamda ve kullanıcılara zarar vermeden yapılan araştırmalar için yasal işlem başlatmayız.

## Desteklenen sürüm
Yalnızca `main` dalındaki güncel sürüm ve canlı yayındaki dağıtım desteklenir.

## Kapsam
Kapsamda: web uygulaması (`js/`, `index.html`), Supabase RLS/RPC kuralları, Edge Function'lar (ödeme, yapay zeka, zamanlayıcı), depolama kovaları.
Kapsam dışı: iyzico, Supabase, Resend, Google/OpenAI gibi üçüncü taraf hizmetlerin kendi açıkları (ilgili firmaya bildirin); hizmet engelleme (DoS) ve yoğun otomatik tarama; sosyal mühendislik; fiziksel saldırılar.

## Sır yönetimi
Anahtarlar depoya, sohbete ya da e-postaya yazılmaz. `sb_publishable_` anahtarı istemci için tasarlanmıştır; `service_role`/`sb_secret_`, iyzico, Resend, Gemini ve OpenAI anahtarları yalnızca `supabase secrets set` ile saklanır. Sızıntıdan şüphelenirseniz anahtarı hemen yenileyin.
