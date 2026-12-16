// Yasal metin TASLAKLARI. Yayına almadan önce bir avukat gözden geçirmelidir (bkz. docs/yasal-metinler-taslak-notu.md).
// Şirket/iletişim bilgileri YALNIZ js/config.js → LEGAL'dan gelir; boşsa köşeli parantezle görünür (legalValue).
// Süreler ve komisyon, sistemin gerçek değerleriyle aynı tutulur (zamanlayıcı: SHIP_DAYS=5, CONFIRM_DAYS=7; config: COMMISSION_RATE).
// Bir metni değiştirdiğinizde o sayfanın `version` değerini ve LEGAL_UPDATED'ı güncelleyin: onay kayıtları (consents) sürümü saklar.
import { LEGAL, COMMISSION_RATE } from "./config.js";

const C = LEGAL;
/** Doldurulmamış alan köşeli parantezle ve belirgin biçimde görünür. */
export const legalValue = (k, d) => C[k] || `[${d}]`;
const v = legalValue;
const PCT = Math.round(COMMISSION_RATE * 100);
const SHIP_DAYS = 5, CONFIRM_DAYS = 7; // supabase/functions/zamanlayici ile aynı
/** Satıcı / aracı hizmet sağlayıcı kimlik satırı (ön bilgilendirme ve sözleşmede ortak). */
const identity = () => [
  `Unvan: ${v("company", "Şirket / işletme unvanı")} (marka: ${C.brand || "Femoria"})`,
  `Adres: ${v("address", "açık adres")}`,
  `Vergi dairesi / no: ${v("taxOffice", "vergi dairesi")} / ${v("taxNo", "vergi no ya da MERSİS no")}${C.kep ? ` · KEP: ${C.kep}` : ""}`,
  `Telefon: ${v("phone", "müşteri hizmetleri telefonu")} · E-posta: ${v("email", "destek e-posta adresi")}`,
];

export const LEGAL_UPDATED = "2026-12-16";
/** Taslak ailesinin sürümü: checkout/kayıtta onay kaydına yazılır. Metin değişince artırın. */
export const LEGAL_VERSION = "2026-12-16";
export const LEGAL_PAGES = {
  "gizlilik": {
    title: "Gizlilik politikası",
    sections: () => [
      ["Kısaca", ["Femoria, size hizmet vermek için gereken en az bilgiyi toplar; bu bilgileri satmaz ve reklam amacıyla üçüncü kişilerle paylaşmaz. Ayrıntılı ve yasal olarak bağlayıcı metin, KVKK Aydınlatma Metni'dir (Aydınlatma metni sayfası)."]],
      ["Hangi bilgileri topluyoruz?", ["Hesap bilgileri: ad, e-posta adresi, isteğe bağlı profil fotoğrafı ve mağaza tanıtımı.", "Kullanım bilgileri: ilanlarınız, mesajlarınız, siparişleriniz, favorileriniz, verdiğiniz puan ve yorumlar.", "Konum: yalnızca siz izin verirseniz; ilan konumu yaklaşık 500 metre kaydırılarak saklanır. Cihazınızdaki kesin konum profilinize kaydedilmez.", "Fotoğraf ve ses: yalnızca sizin seçtiğiniz ürün fotoğrafları ve gönderdiğiniz sesli mesajlar.", "Hata kayıtları: uygulama hata verirse hatanın kısaltılmış metni ve sayfa adı (kişisel veri olmadan) kaydedilir.", "Onay kayıtları: aydınlatma metni ve sözleşmeleri hangi sürümüyle, ne zaman onayladığınız saklanır."]],
      ["Bilgilerinizi neden kullanıyoruz?", ["Hesabınızı yönetmek, alıcı ile satıcıyı buluşturmak, siparişi ve ödemeyi yürütmek, sahtekârlığı önlemek ve size destek olmak için."]],
      ["Kimlerle paylaşılır?", ["Ödeme: kart bilgileriniz Femoria'ya ulaşmaz; ödeme iyzico güvenli ödeme sayfasında alınır.", "Altyapı: verileriniz Supabase altyapısında (Avrupa Birliği, Frankfurt) saklanır; site Vercel üzerinden sunulur; bildirim e-postaları Resend ile gönderilir; yazı tipi Google Fonts'tan yüklenir (IP adresiniz Google'a iletilir).", "Yapay zeka yardımcısı (Ayşe Abla): yazdıklarınız yanıt üretmek için bir yapay zeka servisine gönderilir; kişisel kimlik bilgileriniz gönderilmez.", "Mahalle adı: yaklaşık konumunuz adres bulmak için OpenStreetMap'e gönderilir.", "Yasal talep olursa yetkili makamlarla.", "Altyapı sağlayıcılarının bir kısmı Türkiye dışındadır; aktarım KVKK m. 9 kapsamında yapılır (ayrıntı: Aydınlatma metni)."]],
      ["Ne kadar süre saklanır?", ["Hesabınız açık kaldığı sürece. Hesabınızı Ayarlar'dan silerseniz kişisel verileriniz silinir; yasal saklama yükümlülüğü olan sipariş kayıtları yalnızca bu süre boyunca tutulur."]],
      ["Haklarınız", ["Verilerinize erişme, düzeltme, silme ve işlemeye itiraz etme haklarına sahipsiniz. Hesabınızı ve verilerinizi uygulama içinden Ayarlar > \"Hesabımı ve verilerimi sil\" ile silebilirsiniz.", `Sorularınız ve KVKK başvurularınız için: ${C.kvkkEmail || v("email", "KVKK başvuru e-posta adresi")}`]],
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
      ["Taraflar", [`Satıcı: Femoria üzerinde ürünü listeleyen kullanıcıdır (adı ve mağaza bilgileri sipariş özetinde ve mağaza sayfasında yer alır).`, "Aracı hizmet sağlayıcı (ödeme ve iletişim altyapısını sağlayan):", ...identity(), "Alıcı: siparişi veren üyedir."]],
      ["Sözleşmenin konusu", ["Alıcının Femoria üzerinden sipariş ettiği ürünün satışı ve teslimidir. Ürünün temel nitelikleri, adedi, fiyatı ve teslimat biçimi (kargo ya da elden teslim) sipariş özetinde gösterilir."]],
      ["Ödeme", ["Ödeme, iyzico güvenli ödeme sayfasında kartla yapılır. Kart bilgileri Femoria'ya iletilmez. Tutar, alıcı teslimi onaylayana ya da onay süresi dolana kadar emanette tutulur; ardından satıcıya aktarılır."]],
      ["Teslimat", [`Kargo ile gönderilen ürünler, satıcının belirttiği süre içinde ve en geç 30 gün içinde teslim edilir. Satıcı, ödeme alındıktan sonra ${SHIP_DAYS} gün içinde ürünü kargoya vermezse sipariş iptal edilir ve ödeme alıcıya iade edilir. Elden teslimde yer ve zaman alıcı ile satıcı arasında mesajla kararlaştırılır. Kargo bedeli, aksi belirtilmedikçe fiyata dahildir; satıcı teklifte "kargo bedelini alıcı öder" derse tutar sipariş özetinde ayrıca gösterilir. Ayrıntı: Kargo ve teslimat politikası.`]],
      ["Cayma hakkı", ["Alıcı, ürünü teslim aldığı tarihten itibaren 14 gün içinde gerekçe göstermeden cayma hakkını kullanabilir. Cayma bildirimi \"Siparişlerim\" ekranından, satıcıya mesajla ya da destek e-postasıyla yapılabilir; ön bilgilendirme formundaki örnek cayma metni kullanılabilir.", "Cayma hakkının istisnaları (Mesafeli Sözleşmeler Yönetmeliği m.15): çabuk bozulabilen veya son kullanma tarihi geçebilecek ürünler (ev yapımı yemek, reçel vb. gıdalar), alıcının istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan (kişiye özel) ürünler, ambalajı açılmış hijyen ürünleri. Bu ürünlerde cayma hakkı kullanılamaz; ilan sayfasında belirtilir."]],
      ["Sorun bildirme", ["Ürün kusurlu, eksik ya da tanıma uygun değilse alıcı, ürün detay/sipariş ekranındaki \"Sorun bildir\" düğmesiyle talep açar. Talep incelenene kadar ödeme satıcıya aktarılmaz."]],
      ["Uyuşmazlık", ["Uyuşmazlıklarda, parasal sınırlar dahilinde alıcının yerleşim yerindeki Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir. Alıcı, siparişi onaylayarak bu sözleşmeyi ve ön bilgilendirme formunu okuyup kabul ettiğini beyan eder; onay sürümü ve zamanı kayıt altına alınır."]],
    ],
  },
  "iade-politikasi": {
    title: "İade ve iptal politikası",
    sections: () => [
      ["İptal", [`Satıcı kargoya vermeden önce, alıcı siparişi \"Siparişlerim\"den iptal edebilir; ödeme iade edilir. Satıcı ödeme alındıktan sonra ${SHIP_DAYS} gün içinde göndermezse sipariş kendiliğinden iptal olur ve ödeme iade edilir.`]],
      ["İade", ["Cayma hakkı kapsamındaki ürünler 14 gün içinde, kullanılmamış ve yeniden satılabilir durumda iade edilebilir. İade kargosu için satıcı ile mesajlaşın. Ürün satıcıya ulaşınca ödeme alıcıya iade edilir (iyzico üzerinden, bankaya bağlı olarak birkaç iş günü sürebilir)."]],
      ["Cayma hakkı olmayan ürünler", ["Ev yapımı gıdalar, kişiye özel üretilenler ve açılmış hijyen ürünleri iade edilemez; ancak kusurlu/yanlış ürün gelirse \"Sorun bildir\" ile talep açılabilir."]],
      ["Otomatik onay", [`Kargoya verilen siparişi alıcı ${CONFIRM_DAYS} gün içinde onaylamaz ve sorun bildirmezse sipariş otomatik olarak onaylanır ve ödeme satıcıya aktarılır.`]],
      ["İade tutarının ödenmesi", ["İade, ödemenin yapıldığı karta iyzico üzerinden yapılır; bankanıza bağlı olarak hesabınıza yansıması birkaç iş günü sürebilir. Alıcıya, ödediği tutar iade edilir."]],
    ],
  },
  "cerez": {
    title: "Çerez ve yerel depolama bilgisi",
    sections: () => [
      ["Neler saklanır?", ["Femoria çerez (cookie) kullanmaz; reklam, izleme ya da analitik çerezi yoktur. Bunun yerine tarayıcınızın yerel depolamasında (localStorage / sessionStorage) yalnızca sitenin çalışması için gereken bilgiler tutulur: oturum bilgisi, sepetiniz, son girdiğiniz teslimat adresi (en çok 14 gün), yarım kalmış ürün taslağınız, seçtiğiniz konum ve ayarlarınız (yazı boyutu vb.), son aramalar ve gezilen ürünler. Bunlar zorunlu depolama sayıldığı için ayrı onay istenmez.", "Ayrıca sitenin yazı tipi Google Fonts'tan yüklenir; bu istekte IP adresiniz Google'a iletilir (reklam çerezi bırakılmaz). Ödemede iyzico'nun kendi sayfası açılır; orada iyzico'nun kendi çerez ve gizlilik kuralları geçerlidir."]],
      ["Silme", ["Tarayıcı ayarlarından site verilerini silerek bunları temizleyebilirsiniz; oturumunuz kapanır ve sepetiniz boşalır."]],
    ],
  },
  "on-bilgilendirme": {
    title: "Ön bilgilendirme formu",
    sections: () => [
      ["Bu form ne işe yarar?", ["6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği gereği, sipariş vermeden önce bilmeniz gereken bilgiler burada özetlenir. Sipariş onayınızla birlikte bu forma ve mesafeli satış sözleşmesine onay verirsiniz."]],
      ["Satıcı ve aracı hizmet sağlayıcı", ["Satıcı: ürünü listeleyen kullanıcı (adı ve mağazası sipariş özetinde ve mağaza sayfasında yazar). İletişim: sohbet ya da destek.", ...identity()]],
      ["Ürünün nitelikleri ve fiyatı", ["Ürünün temel nitelikleri, adedi, vergiler dahil toplam fiyatı ve varsa kargo bedeli ödeme öncesi sepet ve ödeme ekranlarında gösterilir. Kargo bedeli aksi belirtilmedikçe fiyata dahildir."]],
      ["Ödeme", ["Ödeme kartla, iyzico güvenli ödeme sayfasında alınır. Tutar teslimi onaylayana (ya da onay süresi dolana) kadar emanette tutulur."]],
      ["Teslimat", [`Kargoyla teslimde satıcı, ödeme sonrası ${SHIP_DAYS} gün içinde gönderir; sözleşme tarihinden itibaren en geç 30 gün içinde teslim zorunludur. Elden teslimde yer ve zaman mesajla belirlenir.`]],
      ["Cayma hakkı", ["Ürünü teslim aldığınız günden itibaren 14 gün içinde gerekçe göstermeden cayabilirsiniz. Kullanım sürecinde ürünün özenle kullanılması beklenir; cayma sonrası ürün 10 gün içinde geri gönderilir, bedel 14 gün içinde iade edilir.", "Cayma hakkının kullanılamadığı hâller: çabuk bozulabilen ya da son kullanma tarihi geçebilen ürünler (ev yapımı gıdalar), kişiye özel hazırlanan ürünler, ambalajı açılmış hijyen ürünleri.", "Cayma bildirimi: Siparişlerim ekranından, satıcıya mesajla ya da destek e-postasıyla yapılabilir."]],
      ["Örnek cayma bildirimi metni", [`Konu: Cayma bildirimi. Sipariş numarası / ürün: [yazın]. Sipariş tarihi: [yazın]. Teslim tarihi: [yazın]. Ad soyad: [yazın]. Adres: [yazın]. "6502 sayılı Kanun kapsamındaki cayma hakkımı kullanıyorum." Tarih ve imza (kâğıt kullanılıyorsa).`]],
      ["Şikâyet ve başvuru", ["Sorunlarınız için önce Siparişlerim > \"Sorun bildir\" ya da destek e-postası. Çözülmezse, parasal sınırlar dahilinde yerleşim yerinizdeki Tüketici Hakem Heyeti'ne ya da Tüketici Mahkemesi'ne başvurabilirsiniz."]],
    ],
  },
  "satici-sozlesmesi": {
    title: "Satıcı sözleşmesi",
    sections: () => [
      ["Taraflar ve konu", [`Bu sözleşme, Femoria'da mağaza açıp ürün satan kullanıcı (Satıcı) ile aşağıdaki aracı hizmet sağlayıcı arasındadır:`, ...identity(), "Femoria, ürünlerin sahibi/satıcısı değildir; ilan, mesajlaşma, sipariş ve ödeme altyapısı sağlar."]],
      ["Satıcının beyanları", ["Satıcı, 18 yaşını doldurduğunu, ürünleri kendisinin ürettiğini ya da satma hakkına sahip olduğunu, verdiği bilgilerin doğru olduğunu ve vergi/izin yükümlülüklerini kendi sorumluluğunda yerine getireceğini beyan eder. Gelir ve vergi durumunuz için (ör. ev hanımı esnaf muaflığı, işletme kaydı) bir mali müşavire danışmanız önerilir."]],
      ["Ürün ve ilan kuralları", ["İlanlar doğru, gerçek fotoğraflı ve güncel olmalıdır. Yasaklı ürünler satılamaz (bkz. Yasaklı ürünler). Yapay zekâ ile görsel düzenlemede ilan açıklamasına eklenen not silinemez."]],
      ["Sipariş ve gönderim", [`Ödeme alınan sipariş ${SHIP_DAYS} gün içinde kargoya verilmeli (ya da elden teslime hazır olmalı), kargo firması ve takip numarası girilmelidir. Süre aşılırsa sipariş iptal edilir ve ödeme alıcıya iade edilir.`]],
      ["Komisyon ve ödeme", [`Online (kartlı) satışlarda satış tutarının %${PCT} kadarı Femoria hizmet bedeli olarak kesilir; kalanı satıcıya aktarılır. Ödeme, alıcı teslimi onayladığında ya da ${CONFIRM_DAYS} gün içinde sorun bildirilmediğinde, iyzico üzerinden satıcının bağladığı ödeme hesabına yapılır. Elden teslimde online ödeme ve komisyon yoktur. Ayrıntı: Komisyon ve ödeme bilgisi.`]],
      ["Ödeme hesabı", ["Online ödeme almak için satıcı, iyzico'ya kimlik ve IBAN bilgilerini verir; bu bilgileri Femoria saklamaz. İyzico'nun kimlik doğrulama şartlarını sağlayamayan satıcıya online ödeme açılamaz."]],
      ["İade, sorun ve uyuşmazlık", ["Cayma, iade ve sorun bildirimleri İade ve iptal politikasına göre yürür. Haklı iade talebinde ürün ve tutar iade sürecinde satıcı, iade tutarının ilgili kısmından sorumludur."]],
      ["Hesabın kısıtlanması", ["Kurallara aykırı davranış, sahte/yasaklı ürün, tekrarlayan şikâyet ya da dolandırıcılık şüphesinde ilan kaldırılabilir, ödeme bekletilebilir ve hesap kısıtlanabilir."]],
      ["Kişisel veriler", ["Satıcı, alıcının adres ve telefonunu yalnızca siparişi teslim etmek için kullanabilir; başka amaçla kullanamaz, paylaşamaz."]],
      ["Değişiklik ve onay", ["Sözleşme güncellenebilir; önemli değişiklikler duyurulur. Satıcı, ödeme hesabını bağlarken bu sözleşmeyi onaylar; onay sürümü ve zamanı kayıt altına alınır."]],
    ],
  },
  "komisyon": {
    title: "Komisyon ve ödeme bilgisi",
    sections: () => [
      ["Komisyon oranı", [`Kartla (online) yapılan satışlarda satış tutarının %${PCT} kadarı Femoria hizmet bedeli olarak kesilir. Alıcıdan ek bir hizmet bedeli alınmaz. Elden teslim edilen (platform dışı ödenen) satışlarda komisyon yoktur.`]],
      ["Örnek", [`500 TL'lik bir satışta Femoria payı ${(500 * COMMISSION_RATE).toLocaleString("tr-TR")} TL, satıcıya geçen tutar ${(500 - 500 * COMMISSION_RATE).toLocaleString("tr-TR")} TL'dir. Kupon, teklif ya da kargo bedeli varsa tutarlar sipariş özetinde ayrıca gösterilir.`]],
      ["Ödemenin satıcıya geçişi", [`Alıcı "Teslim aldım" dediğinde ya da kargoya verildikten ${CONFIRM_DAYS} gün içinde sorun bildirmediğinde tutar satıcının iyzico hesabına aktarılır. Sorun bildirimi açıksa aktarım, talep sonuçlanana kadar bekler.`]],
      ["Vergi ve fatura", ["Satıcı, satışlarından doğan vergi ve fatura/belge yükümlülüklerinden kendisi sorumludur. Femoria hizmet bedeli için aracı hizmet sağlayıcı fatura düzenler."]],
    ],
  },
  "yasakli-urunler": {
    title: "Yasaklı ve sınırlı ürünler (el emeği politikası)",
    sections: () => [
      ["Femoria'da ne satılır?", ["Femoria, kendi elinizle ürettiğiniz ya da el emeği katkısı belirgin ürünler içindir: örgü, takı, dikiş, tasarım, ahşap, seramik, ev yapımı yiyecek (mevzuata uygun) gibi."]],
      ["Kesinlikle yasak", ["Yasa dışı, çalıntı ya da sahte/taklit (marka ve telif ihlali) ürünler; silah, patlayıcı, bıçak türü kesici-delici silahlar; alkollü içki, tütün ve tütün ürünleri, sigara/elektronik sigara; uyuşturucu ve benzeri maddeler; reçeteli/reçetesiz ilaç, tıbbi cihaz, \"şifalı\" iddiasıyla satılan karışımlar ve gıda takviyeleri; canlı hayvan, nesli tükenen türlerin ürünleri; yetişkinlere yönelik içerik; kişisel veri, hesap, sahte yorum/puan satışı; endüstriyel/seri toptan ürün (el emeği olmayan)."]],
      ["Sınırlı: kanıt ve izin gerekebilir", ["Gıda: ilgili gıda mevzuatına, hijyen ve etiketleme kurallarına ve gerekli kayıt/izinlere uyum satıcının sorumluluğundadır; içerik, üretim ve son kullanma tarihi ilanda yazmalıdır. Kozmetik/sabun ve bakım ürünleri: kozmetik mevzuatı kapsamında bildirim/güvenlik gerekebilir. Bebek/çocuk ürünleri ve oyuncaklar: güvenlik standartlarına (ör. CE) uyum gerekir. Bu kategorilerde Femoria ek belge isteyebilir ya da ürünü kaldırabilir."]],
      ["Yapay zekâ ve görseller", ["Ürünün gerçek halini yansıtmayan, alıcıyı yanıltan görsel düzenleme yasaktır."]],
      ["Yaptırımlar", ["Yasaklı ürün ilanı kaldırılır; tekrarında hesap kısıtlanır, bekleyen ödeme iade edilebilir. Bir ürünün yasaklı olduğunu düşünüyorsanız ilandaki \"Şikâyet et\" bağlantısını kullanın."]],
    ],
  },
  "kargo-teslimat": {
    title: "Kargo ve teslimat politikası",
    sections: () => [
      ["Teslimat şekilleri", ["Her ilan \"kargo\" ve/veya \"elden teslim\" seçeneği sunar. Seçenekler ürün sayfasında ve sepette gösterilir."]],
      ["Gönderim süresi", [`Kargo ile satışlarda satıcı, ödeme alındıktan sonra ${SHIP_DAYS} gün içinde ürünü kargoya verir ve takip numarasını girer. Verilmezse sipariş iptal olur, ödeme iade edilir. Yasal en uzun teslim süresi sözleşme tarihinden itibaren 30 gündür.`]],
      ["Kargo bedeli", ["Aksi belirtilmedikçe kargo bedeli ürün fiyatına dahildir. Satıcı teklifte \"alıcı öder\" derse tutar sipariş özetinde ayrıca gösterilir ve ödemeye eklenir."]],
      ["Takip ve teslim", ["Siparişlerim ekranında kargo firması ve takip numarası görünür. Ürünü teslim alınca \"Teslim aldım\" düğmesine dokunun; sorun varsa \"Sorun bildir\"i kullanın. Hasarlı gelen paketi kargo görevlisi önünde tutanakla teslim almanız önerilir."]],
      ["Elden teslim", ["Buluşma yeri ve zamanı mesajla belirlenir. Güvenliğiniz için kalabalık ve aydınlık bir yer seçin. Elden teslimde online ödeme yoktur; platform dışı ödemelerde Femoria'nın emanet güvencesi geçerli değildir."]],
      ["Adres bilgisi", ["Adresiniz ve telefonunuz yalnızca kargo ile gönderilecek ürünün satıcısına gösterilir."]],
    ],
  },
  "odeme-guvenligi": {
    title: "Ödeme güvenliği bilgisi",
    sections: () => [
      ["Kart bilgileriniz", ["Kart bilgileriniz Femoria'ya ulaşmaz ve saklanmaz. Ödeme, lisanslı ödeme kuruluşu iyzico'nun güvenli sayfasında alınır. Gerekirse bankanızın 3D Secure doğrulaması istenir."]],
      ["Emanet sistemi", [`Ödediğiniz tutar, ürünü teslim aldığınızı onaylayana (ya da ${CONFIRM_DAYS} gün içinde sorun bildirmeyene) kadar satıcıya aktarılmaz. Sorun bildirirseniz aktarım beklemeye alınır.`]],
      ["Güvenli iletişim", ["Site HTTPS ile sunulur. Şifrenizi ya da kart bilginizi Femoria adına isteyen e-posta/mesajlara itibar etmeyin; ödemeyi platform dışına yönlendirmek isteyen satıcıları bildirin."]],
      ["Sorun halinde", ["Yetkisiz işlem ya da çift çekim şüphesinde hemen destek e-postasına yazın ve bankanızla görüşün."]],
    ],
  },
};
