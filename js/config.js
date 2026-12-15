// Supabase bağlantı ayarları.
// Supabase Dashboard > Project Settings > API sayfasından kopyalayın.
// "anon" anahtarı tarayıcıda kullanılmak üzere tasarlanmıştır; veriyi RLS kuralları korur.
// service_role anahtarını ASLA buraya yazmayın.
//
// Yerel geliştirme (`supabase start`) için:
//   SUPABASE_URL      = "http://127.0.0.1:54321"
//   SUPABASE_ANON_KEY = `supabase status` çıktısındaki "anon key"

// Publishable key (sb_publishable_...) eski "anon" anahtarının yerini alır.
// Secret key (sb_secret_...) ASLA buraya yazılmaz.
export const SUPABASE_URL = "https://hxikkkdimeykmwzhrvjt.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_KdeZVXQMZAmgrOrOIvzpKA_4aPnrdaq";

// Yasal metinlerde görünen işletme bilgileri (boş bırakılanlar köşeli parantezle görünür; yayından önce doldurun).
export const LEGAL = { company: "", address: "", email: "", taxNo: "" };

// Femoria'nın her online satıştan aldığı pay. Edge Function'daki PLATFORM_COMMISSION gizli değeriyle AYNI olmalı;
// yalnız kazanç ekranında "kesinti" tahmini göstermek için kullanılır (ödeme tutarını etkilemez).
export const COMMISSION_RATE = 0.10;

// Web push (uygulama kapalıyken telefon/masaüstü bildirimi). VAPID GENEL anahtarı (gizli anahtar DEĞİL) buraya yazılır:
//   npx web-push generate-vapid-keys  → "Public Key" değeri; "Private Key" yalnız Supabase secret'ı olur (docs/bildirimler.md).
// Boşsa tüm push arayüzü gizli kalır; canlı (uygulama açıkken) bildirimler yine çalışır.
export const PUSH = { vapidPublicKey: "" };

// Görsel küçültme: Supabase Storage "Image Transformation" (render/image) YALNIZ Pro planda vardır.
// Pro'ya geçilince true yapın: ürün kartları ~400 px'lik küçük görsel + srcset ile yüklenir (bkz. docs/performans.md).
// false iken görsellerin tamamı eskisi gibi orijinal adresinden gelir.
export const IMAGE_TRANSFORM = false;
