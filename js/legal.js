// Yasal metin TASLAKLARI. Yayına almadan önce bir avukat gözden geçirmelidir.
// Satıcı/şirket bilgileri ve iletişim adresi config'ten gelir; boşsa köşeli parantezle görünür.
import { LEGAL } from "./config.js";

const C = LEGAL;
const v = (k, d) => C[k] || `[${d}]`;

export const LEGAL_UPDATED = "2026-11-18";
export const LEGAL_PAGES = {
  "gizlilik": {
    title: "Gizlilik politikası",
    sections: () => [
      ["Kısaca", ["Femoria, size hizmet vermek için gereken en az bilgiyi toplar; bu bilgileri satmaz ve reklam amacıyla üçüncü kişilerle paylaşmaz. Ayrıntılı ve yasal olarak bağlayıcı metin, KVKK Aydınlatma Metni'dir (Aydınlatma metni sayfası)."]],
      ["Hangi bilgileri topluyoruz?", ["Hesap bilgileri: ad, e-posta adresi, isteğe bağlı profil fotoğrafı ve mağaza tanıtımı.", "Kullanım bilgileri: ilanlarınız, mesajlarınız, siparişleriniz, favorileriniz, verdiğiniz puan ve yorumlar.", "Konum: yalnızca siz izin verirseniz; ilan konumu yaklaşık 500 metre kaydırılarak saklanır. Cihazınızdaki kesin konum profilinize kaydedilmez.", "Fotoğraf ve ses: yalnızca sizin seçtiğiniz ürün fotoğrafları ve gönderdiğiniz sesli mesajlar."]],
      ["Bilgilerinizi neden kullanıyoruz?", ["Hesabınızı yönetmek, alıcı ile satıcıyı buluşturmak, siparişi ve ödemeyi yürütmek, sahtekârlığı önlemek ve size destek olmak için."]],
      ["Kimlerle paylaşılır?", ["Ödeme: kart bilgileriniz Femoria'ya ulaşmaz; ödeme iyzico güvenli ödeme sayfasında alınır.", "Altyapı: verileriniz Supabase altyapısında saklanır.", "Yapay zeka yardımcısı (Ayşe Abla): yazdıklarınız yanıt üretmek için bir yapay zeka servisine gönderilir; kişisel kimlik bilgileriniz gönderilmez.", "Mahalle adı: yaklaşık konumunuz adres bulmak için OpenStreetMap'e gönderilir.", "Yasal talep olursa yetkili makamlarla."]],
      ["Ne kadar süre saklanır?", ["Hesabınız açık kaldığı sürece. Hesabınızı Ayarlar'dan silerseniz kişisel verileriniz silinir; yasal saklama yükümlülüğü olan sipariş kayıtları yalnızca bu süre boyunca tutulur."]],
      ["Haklarınız", ["Verilerinize erişme, düzeltme, silme ve işlemeye itiraz etme haklarına sahipsiniz. Hesabınızı ve verilerinizi uygulama içinden Ayarlar > \"Hesabımı ve verilerimi sil\" ile silebilirsiniz.", `Sorularınız için: ${v("email", "iletişim e-posta adresi")}`]],
      ["Çocuklar", ["Femoria 18 yaşından küçüklere yönelik değildir."]],
    ],
  },
  "kullanim-kosullari": {
    title: "Kullanım koşulları",
    sections: () => [
      ["Hizmetin tanımı", ["Femoria, evde üretim yapan kişilerin ürünlerini alıcılarla buluşturan bir aracı platformdur. Satış sözleşmesi, alıcı ile satıcı arasında kurulur; Femoria ürünün satıcısı değildir. Online ödemelerde ödeme, iyzico altyapısıyla alınır ve alıcı teslimi onaylayana (ya da süre dolana) kadar emanette tutulur."]],
      ["Üyelik", ["Üyelik için 18 yaşını doldurmuş olmak gerekir. Hesap bilgilerinizin doğruluğundan ve hesabınızın güvenliğinden siz sorumlusunuz."]],
      ["Satıcı yükümlülükleri", ["Ürünü doğru anlatmak, gerçek fotoğraf kullanmak, stok ve fiyat bilgisini güncel tutmak ve siparişi söz verilen sürede göndermek ya da teslim etmek zorundasınız.", "Ürün fotoğraflarında yapay zeka ile arka plan düzenleme kullanılabilir; bu durumda ilan açıklamasına “Bu ürünün görselleri yapay zeka ile düzenlenmiştir.” notu otomatik eklenir ve silinemez. Yapay zeka ürünün rengini, şeklini ya da özelliklerini değiştirmemeli; alıcıyı yanıltacak düzenlemeler yasaktır.", "Yasaklı ürünler satılamaz: yasal olmayan, sağlığa zarar verebilecek, ruhsat/izin gerektirip izni olmayan (ör. izinsiz ambalajlı gıda satışı yapılacaksa ilgili mevzuata uyum) ürünler. Gıda satan üreticiler ilgili mevzuata uymaktan kendileri sorumludur."]],
      ["Alıcı yükümlülükleri", ["Siparişi verdikten sonra teslimi onaylamak ya da sorun varsa süresi içinde bildirmekle yükümlüsünüz."]],
      ["Yasak davranışlar", ["Dolandırıcılık, hakaret, sahte ürün/yorum, platform dışına ödeme yönlendirme, başkalarının kişisel verilerini toplama yasaktır. Kurallara uymayan hesaplar uyarılmadan kısıtlanabilir."]],
      ["Sorumluluk", ["Femoria, kullanıcıların oluşturduğu içeriklerin ve satıcıların ürünlerinin niteliğinden doğrudan sorumlu değildir; anlaşmazlıklarda arabuluculuk yapmaya çalışır."]],
      ["Değişiklikler", ["Koşullar güncellenebilir; önemli değişiklikler duyurulur."]],
    ],
  },
  "mesafeli-satis": {
    title: "Mesafeli satış sözleşmesi ve ön bilgilendirme",
    sections: () => [
      ["Taraflar", [`Satıcı: Femoria üzerinde ürünü listeleyen kullanıcıdır (adı ve mağaza bilgileri sipariş özetinde ve mağaza sayfasında yer alır).`, `Aracı hizmet sağlayıcı: ${v("company", "Şirket / işletme unvanı")} · Adres: ${v("address", "adres")} · E-posta: ${v("email", "iletişim e-posta adresi")} · Vergi/Mersis no: ${v("taxNo", "numara")}`, "Alıcı: siparişi veren üyedir."]],
      ["Sözleşmenin konusu", ["Alıcının Femoria üzerinden sipariş ettiği ürünün satışı ve teslimidir. Ürünün temel nitelikleri, adedi, fiyatı ve teslimat biçimi (kargo ya da elden teslim) sipariş özetinde gösterilir."]],
      ["Ödeme", ["Ödeme, iyzico güvenli ödeme sayfasında kartla yapılır. Kart bilgileri Femoria'ya iletilmez. Tutar, alıcı teslimi onaylayana ya da onay süresi dolana kadar emanette tutulur; ardından satıcıya aktarılır."]],
      ["Teslimat", ["Kargo ile gönderilen ürünler, satıcının belirttiği süre içinde ve en geç 30 gün içinde teslim edilir. Elden teslimde yer ve zaman alıcı ile satıcı arasında mesajla kararlaştırılır. Kargo bedeli, aksi belirtilmedikçe fiyata dahildir."]],
      ["Cayma hakkı", ["Alıcı, ürünü teslim aldığı tarihten itibaren 14 gün içinde gerekçe göstermeden cayma hakkını kullanabilir.", "Cayma hakkının istisnaları (Mesafeli Sözleşmeler Yönetmeliği m.15): çabuk bozulabilen veya son kullanma tarihi geçebilecek ürünler (ev yapımı yemek, reçel vb. gıdalar), alıcının istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan (kişiye özel) ürünler, ambalajı açılmış hijyen ürünleri. Bu ürünlerde cayma hakkı kullanılamaz; ilan sayfasında belirtilir."]],
      ["Sorun bildirme", ["Ürün kusurlu, eksik ya da tanıma uygun değilse alıcı, ürün detay/sipariş ekranındaki \"Sorun bildir\" düğmesiyle talep açar. Talep incelenene kadar ödeme satıcıya aktarılmaz."]],
      ["Uyuşmazlık", ["Uyuşmazlıklarda, parasal sınırlar dahilinde Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir."]],
    ],
  },
  "iade-politikasi": {
    title: "İade ve iptal politikası",
    sections: () => [
      ["İptal", ["Satıcı kargoya vermeden önce, alıcı siparişi \"Siparişlerim\"den iptal edebilir; ödeme iade edilir."]],
      ["İade", ["Cayma hakkı kapsamındaki ürünler 14 gün içinde, kullanılmamış ve yeniden satılabilir durumda iade edilebilir. İade kargosu için satıcı ile mesajlaşın. Ürün satıcıya ulaşınca ödeme alıcıya iade edilir (iyzico üzerinden, bankaya bağlı olarak birkaç iş günü sürebilir)."]],
      ["Cayma hakkı olmayan ürünler", ["Ev yapımı gıdalar, kişiye özel üretilenler ve açılmış hijyen ürünleri iade edilemez; ancak kusurlu/yanlış ürün gelirse \"Sorun bildir\" ile talep açılabilir."]],
      ["Otomatik onay", ["Kargoya verilen siparişi alıcı 7 gün içinde onaylamaz ve sorun bildirmezse sipariş otomatik olarak onaylanır ve ödeme satıcıya aktarılır."]],
    ],
  },
  "cerez": {
    title: "Çerez ve yerel depolama bilgisi",
    sections: () => [
      ["Neler saklanır?", ["Femoria, reklam amaçlı çerez kullanmaz. Tarayıcınızda yalnızca sitenin çalışması için gerekenler saklanır: oturum bilgisi, sepetiniz, seçtiğiniz konum, son gezdiğiniz ürünler ve ayarlarınız (yazı boyutu vb.)."]],
      ["Silme", ["Tarayıcı ayarlarından site verilerini silerek bunları temizleyebilirsiniz; oturumunuz kapanır ve sepetiniz boşalır."]],
    ],
  },
};
