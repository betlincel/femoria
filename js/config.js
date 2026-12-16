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

// ---------------------------------------------------------------------------------------------
// TEK YAPILANDIRMA: yasal / iletişim bilgileri. Yasal sayfalar, KVKK metni, destek sayfası ve
// "Güvenlik" iletişimi YALNIZ buradan okunur. Gerçek şirket kurulunca bu alanları doldurun;
// hepsi dolana dek metinlerde köşeli parantezli yer tutucu görünür ve yöneticiye uyarı çıkar.
// Boş bırakılan her alan: metinde "[...]" olarak işaretlenir (bkz. js/legal.js: legalValue).
// Ayrıntı: docs/canliya-gecis-kontrol-listesi.md
// ---------------------------------------------------------------------------------------------
export const LEGAL = {
  company: "",      // Tam ticari unvan (ör. "… Anonim/Limited Şirketi" ya da şahıs işletmesi adı)
  brand: "Femoria", // Marka adı (genellikle değişmez)
  address: "",      // Tebligat / merkez adresi (açık adres, il/ilçe)
  taxNo: "",        // Vergi kimlik no ya da MERSİS no
  taxOffice: "",    // Vergi dairesi
  mersis: "",       // MERSİS no (ayrıysa)
  kep: "",          // KEP adresi (varsa)
  phone: "",        // Müşteri hizmetleri telefonu (mesafeli satışta zorunlu bilgidir)
  email: "",        // Destek / iletişim e-postası
  kvkkEmail: "",    // KVKK başvuru e-postası (boşsa email kullanılır)
  securityEmail: "",// Güvenlik açığı bildirimi (boşsa email kullanılır) — SECURITY.md ile aynı olsun
  verbis: "",       // VERBİS kayıt no (kayıt gerekiyorsa; gerekip gerekmediğini avukata danışın)
};

// Canlıda mutlaka dolu olması gereken alanlar (etiketleriyle). Eksik varsa yalnız yöneticiye uyarı gösterilir.
export const LEGAL_REQUIRED = {
  company: "Şirket unvanı", address: "Adres", taxNo: "Vergi/MERSİS no", taxOffice: "Vergi dairesi",
  phone: "Telefon", email: "Destek e-postası",
};
export const legalMissing = () => Object.entries(LEGAL_REQUIRED).filter(([k]) => !String(LEGAL[k] || "").trim()).map(([, label]) => label);
/** KVKK / güvenlik e-postası: özel alan yoksa genel destek e-postasına düşer. */
export const kvkkMail = () => LEGAL.kvkkEmail || LEGAL.email || "";
export const securityMail = () => LEGAL.securityEmail || LEGAL.email || "";

// Ortam: ayrı bir "canlı" bayrağı gerekmez; adres belirler. localhost / *.vercel.app / *.pages.dev = TEST yayını.
// Canlı alan adı (ör. femoria.com.tr) bağlanınca otomatik "canlı" sayılır. Yalnız yöneticiye gösterilen uyarıda kullanılır.
export const APP_ENV = (() => {
  try {
    const host = location.hostname;
    return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host) || /\.(vercel\.app|pages\.dev|netlify\.app)$/.test(host) ? "test" : "canli";
  } catch { return "test"; }
})();

// ---------------------------------------------------------------------------------------------
// VİTRİN MODU (ödeme kapalı). Şu an ÖDEME AÇIK (true, iyzico sandbox). Kapatmak için false. Şirket / iyzico canlı hesabı hazır olana dek false kalır:
//   • Sepet ve ürün sayfası "kartla öde" yerine "Siparişi gönder" (satıcıya sipariş talebi, ödeme teslimde) çalışır.
//   • Satıcılardan ödeme hesabı (IBAN) istenmez; ilan yayınlamaları serbesttir.
//   • Kart, kupon, "Kartla öde" düğmeleri ve ödeme hesabı hatırlatmaları gizlenir.
// Ödemeyi açmak için İKİ yer değişir (docs/vitrin-modu.md): bu bayrağı true yapın VE veritabanında
//   update app_flags set value = true where key = 'payments_enabled';
// Test sitelerinde (localhost, *.vercel.app) kendi denemeniz için adrese ?odeme=1 ekleyerek ödemeyi geçici açabilirsiniz
// (bu yalnız sizin tarayıcınızı etkiler; sunucu bayrağı kapalıysa ödeme yine reddedilir).
// ---------------------------------------------------------------------------------------------
export const PAYMENTS_ENABLED = true;
export const paymentsEnabled = () => {
  if (PAYMENTS_ENABLED) return true;
  if (APP_ENV !== "test") return false;
  try {
    const q = new URLSearchParams(location.search).get("odeme");
    if (q === "1") sessionStorage.setItem("femoria:odeme", "1");
    if (q === "0") sessionStorage.removeItem("femoria:odeme");
    return sessionStorage.getItem("femoria:odeme") === "1";
  } catch { return false; }
};

// Bot koruması (Cloudflare Turnstile). GENEL site anahtarını buraya yazın; boşsa CAPTCHA çizilmez.
// Supabase'de CAPTCHA'yı siteKey yayınlandıktan SONRA açın (docs/captcha.md).
export const CAPTCHA = { provider: "turnstile", siteKey: "" };

// Bakım modu: true yapıp yeniden yayınlayınca site yerine bakım sayfası görünür (yönetici girişi dahil hiçbir sayfa açılmaz).
// Veritabanı geçişi / kesintili iş için. Rollback: Vercel'de önceki dağıtıma dönmek de yeterlidir.
export const MAINTENANCE = { on: false, message: "Femoria kısa bir bakımda. Birazdan yeniden buradayız; anlayışınız için teşekkürler.", until: "" };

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
