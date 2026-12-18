// Yazılar / Rehber — evde el işi üretip satmak isteyenler için kısa, dürüst yazılar.
// Yeni yazı eklemek için ARTICLES listesine bir satır ekleyin. Gövde, blok listesidir; ekranda DOM elemanı olarak çizilir (HTML basılmaz).
// Bloklar: p (paragraf) · h (ara başlık) · ul / ol (liste) · tip (ipucu kutusu) · note (uyarı notu) · faq (kısa soru-cevap) · go (düğme bağlantısı)
// NOT: Bu dosyadaki Femoria'ya özgü bilgiler (komisyon, emanet süreleri, adımlar) js/config.js, js/views/sat.js ve js/views/rehber.js ile uyumludur.
import { COMMISSION_RATE } from "./config.js";

export const PCT = Math.round(COMMISSION_RATE * 100);

const p = (x) => ({ t: "p", x });
const h = (x) => ({ t: "h", x });
const ul = (...items) => ({ t: "ul", items });
const ol = (...items) => ({ t: "ol", items });
const tip = (x, title = "Küçük bir ipucu") => ({ t: "tip", x, title });
const note = (x) => ({ t: "note", x });
const faq = (...items) => ({ t: "faq", items });
const go = (href, label) => ({ t: "go", href, label });

const GENEL = "Bu yazı genel bilgi içindir; mevzuat zamanla değişir. Güncel ve size özel durum için vergi dairenize ya da bir mali müşavire danışın.";

// Fiyat yazısındaki örnek hesap (komisyon oranı config'ten gelir, rakamlar hep tutarlı kalır)
const tl = (n) => `${Math.round(n).toLocaleString("tr-TR")} TL`;
const EX = (() => {
  const material = 80, hours = 3, rate = 100, pack = 30, margin = 0.2;
  const labor = hours * rate;
  const cost = material + labor + pack;
  const target = cost * (1 + margin);
  const price = Math.ceil(target / (1 - COMMISSION_RATE));
  return { material, hours, rate, pack, labor, cost, target, price, fee: price * COMMISSION_RATE, net: price * (1 - COMMISSION_RATE) };
})();

export const CATEGORIES = ["Başlangıç", "Fiyatlandırma", "Fotoğraf ve paketleme", "Güvenli satış", "Hukuk ve vergi", "Femoria"];

export const ARTICLES = [
  {
    slug: "evde-el-isi-satmaya-nereden-baslanir",
    title: "Evde el işi satmaya nereden başlanır?",
    summary: "Ürününüz hazır ama ilk adımı nereden atacağınızı bilmiyorsanız: küçük başlamanın, denemenin ve işi sindire sindire büyütmenin yolu.",
    category: "Başlangıç",
    minutes: 5,
    published: "2026-10-04",
    updated: "2026-12-02",
    featured: false,
    body: [
      p("Çoğumuz işe aynı yerden takılıyoruz: ürünler güzel, ama kim alacak, kaça satacağım, ya beğenmezlerse. Bu soruların hepsi yerinde. Ama hepsini baştan çözmeniz gerekmiyor. İş, küçük bir deneme olarak başlayıp yavaş yavaş oturur."),
      h("Önce tek bir ürünle başlayın"),
      p("On çeşit ürünle çıkmak yerine, en iyi yaptığınız ve kolay tekrarlayabildiğiniz tek ürünü seçin. Bir iki tane yaptığınızda aynı kalitede üçüncüyü, dördüncüyü de yapabiliyor musunuz? Sipariş geldiğinde elinizin altındaki malzemeyle yetişebiliyor musunuz? Bunlara evet diyorsanız doğru üründür."),
      h("Ürünün size gerçekte neye mal olduğunu bulun"),
      p("Satış fiyatını konuşmadan önce maliyeti bilmek gerekir: malzeme, harcadığınız saat, ambalaj, kargo. Kâğıt kalemle bile olur; isterseniz sitedeki fiyat hesaplayıcıyı kullanın. Maliyeti bilmeden konulan fiyat, ilk siparişlerde sizi sessizce zarara sokabilir."),
      go("#/fiyat-hesaplayici", "Fiyat hesaplayıcıyı aç"),
      h("Yakınınızdan, tanıdığınızdan deneme yapın"),
      p("İlk iki üç siparişi komşuya, akrabaya, arkadaşa satmak çok işe yarar. Fiyatı nasıl karşıladıklarını, paketi nasıl bulduklarını, neyi eksik gördüklerini söylerler. Bu geri bildirim, hiç tanımadığınız birinden gelecek yorumdan daha nazik ve daha öğreticidir."),
      h("İyi bir fotoğraf, iyi bir ilan"),
      p("İnsanlar ürününüzü elleriyle tutamadığı için önce fotoğrafa bakar. Gün ışığında çekilmiş birkaç net fotoğraf, çoğu zaman süslü bir anlatımdan daha çok iş görür. Açıklamada malzemeyi, ölçüyü, ne kadar sürede hazırlayacağınızı açıkça yazın."),
      go("#/yazilar/evde-urun-fotografi-nasil-cekilir", "Fotoğraf çekme rehberi"),
      h("Sözünüzü tutabileceğiniz bir süre verin"),
      p("\"Üç günde hazırlarım\" deyip beş günde teslim etmek, \"bir haftada hazırlarım\" deyip dördüncü günde teslim etmekten çok daha kötü bir izlenim bırakır. Süreyi biraz geniş tutun, erken yetiştirdiğinizde müşteri sevinir."),
      h("Ödeme ve teslimatı baştan netleştirin"),
      ul(
        "Ödemeyi nasıl alacaksınız? Güvenli yöntemleri seçin; ayrıntı için güvenli ödeme yazımıza bakabilirsiniz.",
        "Elden mi, kargoyla mı teslim edeceksiniz? İkisini de sunabilirsiniz.",
        "Ürün size ya da alıcıya ulaşmazsa ya da beklenenden farklı çıkarsa ne yapılacağını önceden bilin.",
      ),
      tip("İlk ayın hedefi çok kazanmak olmasın. Hedef, birkaç siparişi sorunsuz tamamlamak ve neyin işe yaradığını görmek olsun. Para, bunun arkasından gelir."),
      faq(
        ["Çok az ürünüm var, yine de başlayabilir miyim?", "Evet. Tek bir ürün, birkaç adet stokla da yola çıkabilirsiniz. Stok bitince ürün zaten \"satıldı\" olur."],
        ["Her şeyi ayrı ayrı mı öğrenmem gerekiyor?", "Hayır. Bir iş yaparken öğrenirsiniz. Önemli olan ilk siparişi sakin, sözünüzü tutarak tamamlamak."],
      ),
    ],
  },
  {
    slug: "el-isi-urun-fiyati-nasil-hesaplanir",
    title: "El işi ürünün fiyatı nasıl hesaplanır?",
    summary: "Malzeme, emek, ambalaj, kargo, komisyon ve kâr: hepsini hesaba katan sade bir yöntem ve örnek bir hesap.",
    category: "Fiyatlandırma",
    minutes: 6,
    published: "2026-10-09",
    updated: "2026-12-05",
    featured: true,
    body: [
      p("Evde üretenlerin en sık yaptığı hata, emeği hesaba katmamaktır. \"Malzemesi 80 lira tuttu, 120'ye satayım\" demek kolay. Ama o ürüne üç saat harcadıysanız, ortada kazanç yok, yalnızca bedava çalışma var."),
      h("Fiyatın beş parçası"),
      ol(
        "Malzeme: ürüne giren her şey. İp, boncuk, balmumu, kumaş, hatta kullandığınız elektrik ya da doğalgazın küçük payı.",
        "Emek: harcadığınız saat çarpı saatlik beklentiniz. Saatlik ücreti kendi ihtiyacınıza ve işinizin inceliğine göre siz belirlersiniz.",
        "Ambalaj ve kargo: kutu, koli bandı, seloteyp, kartvizit, kargo ücreti. Küçük kalemler birikince ciddi bir tutar eder.",
        `Komisyon: Femoria'da kartla yapılan satışlarda satış fiyatının %${PCT}'i düşer. Elden teslimde komisyon yoktur.`,
        "Kâr: işinizi büyütmek, yeni malzeme almak, riski karşılamak için maliyetin üstüne koyduğunuz pay.",
      ),
      h("Hesap nasıl yapılır?"),
      p("Önce malzeme, emek ve ambalaj-kargoyu toplayarak ürünün maliyetini bulun. Üstüne istediğiniz kâr yüzdesini ekleyin. Komisyon satış fiyatından kesildiği için, eline geçmesini istediğiniz tutarı komisyon düştükten sonra kalan orana bölmeniz gerekir (yüzde 10 için 0,90). Komisyonu maliyete toplamak yetmez, çünkü o da fiyatla birlikte büyür."),
      note(`Örnek: malzeme ${tl(EX.material)}, emek ${EX.hours} saat x ${tl(EX.rate)} = ${tl(EX.labor)}, ambalaj ve kargo ${tl(EX.pack)}. Maliyet ${tl(EX.cost)}. %20 kâr eklenince ${tl(EX.target)} eline geçmesi gerekir. Komisyon (%${PCT}) düşüldükten sonra bu tutarı bulmak için satış fiyatı yaklaşık ${tl(EX.price)} olmalı. Bu fiyatta komisyon ${tl(EX.fee)}, eline geçen ${tl(EX.net)} olur.`),
      p("Bu hesabı elle yapmak zorunda değilsiniz. Fiyat hesaplayıcıya rakamlarınızı yazarsanız aynısını sizin yerinize yapar."),
      go("#/fiyat-hesaplayici", "Fiyat hesaplayıcıyı aç"),
      h("Çıkan fiyat çok yüksek geldiyse"),
      p("Üç şeyden birine bakın: emek saatini kısaltabilir misiniz (örneğin aynı ürünü seri üretirseniz), malzemeyi daha uygun almanın yolu var mı, ya da ürünü biraz daha özel göstererek (daha iyi fotoğraf, hikâye, hediye paketi) daha yüksek fiyatı hak eder hale getirebilir misiniz. Fiyatı hesap tutmuyor diye sessizce düşürmeyin; çünkü düşük fiyat bir süre sonra sizi yorar."),
      h("Piyasayı da bir kez kontrol edin"),
      p("Hesabınızdan çıkan rakamı, benzer ürünlerin sitedeki fiyatlarıyla karşılaştırın. Femoria'da ürün eklerken benzer ürünlerin kaça satıldığı da gösterilir. Aradaki fark çok büyükse sebebini bulun; belki ürününüz daha özeldir, belki de fiyatı biraz ayarlamak gerekir."),
      tip("İlk satışlar için küçük bir indirim yapabilirsiniz, ama maliyetin altına inmeyin. İndirim yapmak ile zarar etmek aynı şey değildir."),
      faq(
        ["Saatlik ücreti nasıl belirleyeceğim?", "Kendinize \"bu işi bir başkası yapsa ne kadar öderdim?\" diye sorun. Başlangıçta düşük tutmak sorun değil, ama sıfır yazmayın."],
        ["Kargoyu müşteriye ayrıca yansıtmalı mıyım?", "Femoria'nın mesafeli satış metninde kargo bedeli aksi belirtilmedikçe fiyata dahil sayılır. Kargoyu fiyata kattığınızdan emin olun."],
        ["KDV ve vergi bu hesapta var mı?", "Hesaplayıcıda yok, sade bıraktık. Vergi durumunuz kişiye göre değişir; vergi yazımıza bakın ve gerekirse mali müşavire danışın."],
      ),
    ],
  },
  {
    slug: "evde-urun-fotografi-nasil-cekilir",
    title: "Evde ürün fotoğrafı nasıl çekilir?",
    summary: "Pahalı ekipman yok: bir pencere, bir fon ve biraz sabırla satış getiren fotoğraflar çekmenin pratik yolları.",
    category: "Fotoğraf ve paketleme",
    minutes: 5,
    published: "2026-10-14",
    updated: "2026-11-20",
    featured: false,
    body: [
      p("İyi bir fotoğraf için stüdyo gerekmez. Telefonunuzun kamerası, bir pencere ve düzgün bir zemin yeterli. Fark, ışığı ve arka planı nasıl seçtiğinizde ortaya çıkıyor."),
      h("Işık: pencereyi kullanın"),
      ul(
        "Ürünü pencerenin yanına, ışığın yandan geldiği bir yere koyun. Sabah ya da öğleden sonra yumuşak ışık en iyisidir.",
        "Doğrudan güneş sert gölge yapar. Perde ya da ince bir tül varsa ışığı yumuşatır.",
        "Flaşı kullanmayın. Parlama yapar, renkleri bozar. Sarı ev lambasıyla karışık ışık da rengi kaydırır; mümkünse yalnız gün ışığı olsun.",
        "Gölge çok koyuysa karşı tarafa beyaz bir karton ya da katlanmış bir çarşaf tutun; ışık geri yansıyıp gölgeyi açar.",
      ),
      h("Fon: sade olsun"),
      p("Ürünün dikkat çekmesi için arkası sakin olmalı. Açık renk bir masa, düz bir kumaş, büyük bir beyaz karton işinizi görür. Koyu renk bir ürün çekiyorsanız açık bir fon, açık renk bir ürün çekiyorsanız biraz daha koyu ya da dokulu bir fon deneyin. Arkada çamaşır makinesi, dağınık raf, kablo görünmesin."),
      h("Yakın çekim ve açılar"),
      ul(
        "İlk fotoğraf ürünü bütün hâliyle ve ortada göstersin. Vitrinde ilk o görünür.",
        "Sonra yakın çekim: dokuyu, dikişi, ilmeği, boncuğu gösterin. El emeğinin farkı yakından görünür.",
        "Ölçüyü anlatan bir fotoğraf ekleyin: elde tutulmuş, bir yüzüğün yanında, bir cetvelle.",
        "Telefonu dik tutun, ürünü çerçevenin kenarlarından kesmeyin. Ekranı iki parmakla büyütmek yerine telefonu yaklaştırın; yakınlaştırma görüntüyü bozar.",
      ),
      h("Gerçeğe yakın olsun"),
      p("Renk ve boyut konusunda gerçekçi olun. Fotoğrafı fazla parlatmak ya da rengini değiştirmek kısa vadede güzel görünür ama alıcı paketi açınca hayal kırıklığı yaşar, iade ve kötü yorum geri gelir. Temiz, net, tarife uygun fotoğraf en iyi fotoğraftır."),
      tip("Femoria'da en çok dört fotoğraf ekleyebilirsiniz ve ilki vitrinde görünür. Bütün ürün, yakın çekim, ölçü, kullanım sırası güzel bir sıradır. Femoria fotoğrafı kendiliğinden hafifçe düzeltir; arka planı çok dağınıksa ilan ekranındaki arka plan düğmesini de deneyebilirsiniz. Düzenlenen fotoğraflı ilanlarda açıklamaya bu bilgi eklenir."),
      faq(
        ["Akşam çekmek zorundaysam?", "Pencerenin yanı yine en iyisi. Gece lambası kullanacaksanız beyaz bir ışık seçin ve ürünü ışığa çok yaklaştırmayın."],
        ["Fotoğraflar bulanık çıkıyor.", "Ürünü sabit bir yere koyun, telefonu iki elle tutun ya da bir kitap yığınına dayayın. Kamera merceğini silmeyi de unutmayın."],
      ),
    ],
  },
  {
    slug: "kisiye-ozel-urunlerde-iade-ve-cayma",
    title: "Kişiye özel üründe iade ve cayma nasıl işler?",
    summary: "İsim yazdırılan, ölçüsü ya da rengi isteğe göre hazırlanan ürünlerde iade konusunu anlamak ve alıcıyla baştan netleşmek için genel bilgi.",
    category: "Hukuk ve vergi",
    minutes: 5,
    published: "2026-10-21",
    updated: "2026-12-06",
    featured: false,
    body: [
      note(GENEL),
      p("Bir alıcı sizden adını yazdığınız bir bebek battaniyesi, seçtiği renkte bir bileklik ya da kendi ölçüsüne göre bir şal istedi diyelim. Üretim bittikten sonra \"vazgeçtim\" derse ne olur? Bu soru, kişiye özel üretim yapan herkesin bir noktada karşılaştığı bir durum."),
      h("Genel çerçeve"),
      p("Mesafeli satışlarda (internetten, telefondan satışlar) alıcının, ürünü teslim aldıktan sonra belirli bir süre içinde gerekçe göstermeden cayma hakkı olması genel kuraldır. Ancak mevzuatta bazı istisnalar sayılır; bunlardan biri, alıcının istekleri ya da kişisel ihtiyaçları doğrultusunda hazırlanan, kişiye özel ürünlerdir. Bu tür ürünlerde cayma hakkı genellikle kullanılamaz. Femoria'nın kendi İade ve iptal sayfasında da bu istisna anlatılır."),
      h("Cayma hakkı yok demek, her şey serbest demek değildir"),
      ul(
        "Ürün kusurlu, hasarlı, eksik ya da anlaştığınızdan farklı çıkarsa alıcının itiraz hakkı sürer. Cayma hakkının olmaması bunu ortadan kaldırmaz.",
        "Ürünü gerçekten kişiye özel hazırladığınızı gösterebilmelisiniz. Standart bir ürüne sırf isim eklemek, her durumda istisna sayılmayabilir. Şüphe varsa ürün sayfasında neyin kişiye özel olduğunu açıkça yazın.",
        "Alıcının bilgilendirilmiş olması önemlidir. Cayma hakkının olmadığını sipariş öncesinde söylemek hem dürüstlüğün hem de sorun çıkmamasının en kolay yoludur.",
      ),
      h("Kendinizi ve alıcıyı korumanın pratik yolu"),
      ol(
        "Ürün sayfasında \"Bu ürün sipariş üzerine, size özel hazırlanır\" diye yazın ve iade koşulunu belirtin.",
        "Detayları (isim yazımı, renk, ölçü, tarih) mesajlaşırken yazılı olarak teyit edin. \"Adın Elif, e ile mi i ile mi?\" gibi bir soru, sonradan çıkabilecek sorunu önler.",
        "Mümkünse üretime başlamadan önce küçük bir ön görüntü ya da fotoğraf gönderin; onay alın.",
        "Hazır olduğunda net bir fotoğraf paylaşın, ardından kargolayın.",
      ),
      tip("Yazılı konuşma bir güvence. Siparişi Femoria sohbetinde konuşun; ayrıntılar kayıtlı kalır, anlaşmazlık olursa iki taraf için de referans olur."),
      faq(
        ["Alıcı sipariş vermeden önce vazgeçerse?", "Henüz ödeme alınmadıysa ve üretime başlamadıysanız sorun yoktur. Üretime başlandıysa, yapılmış işi nazikçe anlatıp ortak çözüm bulmak en sağlıklısıdır."],
        ["Ne zaman bir uzmana danışmalıyım?", "Yüksek tutarlı bir siparişte anlaşmazlık çıktıysa ya da alıcı resmî bir yola başvurduysa bir avukata veya tüketici hakem heyetinin yönlendirmesine bakın."],
      ),
      go("#/yasal/iade-politikasi", "Femoria İade ve iptal sayfası"),
    ],
  },
  {
    slug: "el-yapimi-urunu-kargoya-guvenli-paketleme",
    title: "El yapımı ürünü kargoya güvenle paketlemek",
    summary: "Kırılgan, kolay ezilen ya da kokusu geçen el yapımı ürünler için evdeki malzemelerle yapabileceğiniz paketleme önerileri.",
    category: "Fotoğraf ve paketleme",
    minutes: 5,
    published: "2026-10-27",
    updated: "2026-11-18",
    featured: false,
    body: [
      p("Ürün güzel çıktı, fotoğraf güzel çıktı, alıcı da heyecanlı. Sıra kargoda. Pakette bir hasar çıkarsa hem ürün hem güven kaybolur. Doğru paketleme için pahalı malzeme gerekmiyor, düzen gerekiyor."),
      h("Üç katmanlı düşünün"),
      ol(
        "İç koruma: ürünün kendisini saran katman. Örgü ve kumaş için temiz bir poşet ya da kâğıt, takı için küçük bir kutu, mum ve sabun için streç film.",
        "Dolgu: ürünün kutuda oynamasını engelleyen katman. Buruşturulmuş kâğıt, kâğıt kırpıntısı, baloncuklu naylon, hatta temiz gazete.",
        "Dış kutu: darbeyi karşılayan, sağlam ve ürüne göre bir iki parmak büyük koli.",
      ),
      h("Ürüne göre ipuçları"),
      ul(
        "Örgü ve tığ işi: Nemden korumak için önce bir poşete koyun, sonra kutuya yerleştirin. Amigurumi gibi şekilli işlerde ezilmesin diye ağız kısmını doldurmayın, kutuya sıkıştırmayın.",
        "Takı: Her parçayı ayrı küçük bir poşette ya da kutuda gönderin; kolyeler birbirine dolanır. Kırılgan boncuklu işlerde kutuyu dolgularla sabitleyin.",
        "Mum: Cam kavanozlu mumlar için bir sağlam kutu ve iyi bir dolgu şart. Kapağı kapalıyken kavanozun yanlardan çarpmasını önleyin. Yaz sıcağında mumların yumuşayabileceğini unutmayın.",
        "Sabun: Nemden korumak için tek tek streçleyin ya da kâğıda sarın; sıkı bir kutuda gönderin. Yan yana duran sabunlar birbirine kokusunu verebilir.",
        "Cam, seramik, kırılgan ürünler: Kutuyu iki kat düşünün, kutuyu başka bir kutuya yerleştirin; aradaki boşluğu dolgu ile doldurun. Üstüne \"kırılır\" yazmak yetmez; içeriği gerçekten korumak gerekir.",
      ),
      h("Dışarıdan ve içeriden küçük dokunuşlar"),
      p("Pakete elle yazılmış küçük bir teşekkür notu koyun. Bir kartvizit ya da mağaza adınızın yazılı olduğu küçük bir etiket de kolayca tanıtım olur. Ama süsleme için dolgu ya da koruma malzemesinden ödün vermeyin; önce koruma, sonra güzellik."),
      h("Kargo öncesi küçük kontrol"),
      ul(
        "Koliyi hafifçe sallayın. İçinde bir şey oynuyorsa dolgu yetersiz.",
        "Paketin üstüne Femoria sipariş numarasını (FM- ile başlar) kalın harflerle yazdınız mı? Alıcının adresini siz yazmazsınız; adresi Femoria kargo firmasına iletir.",
        "Paketin fotoğrafını çekin. Sorun çıkarsa kanıt olur.",
        "Şubede paketi teslim ederken gönderi kodunu söyleyin ve makbuzu ya da fişi saklayın.",
      ),
      h("Femoria'da kargo nasıl çalışır?"),
      ol(
        "Sipariş ödenince Siparişlerim → Satışlarım sayfasında sipariş numarasını (FM-…) görürsünüz. Alıcının adresi güvenliği için sizinle paylaşılmaz.",
        "Ürünü yukarıdaki gibi paketleyin, paketin üstüne sipariş numarasını yazın ve \"Paketi hazırladım\" düğmesine dokunun.",
        "Femoria ekibi kargo firmasında gönderiyi oluşturur ve size bir gönderi kodu bildirir. Bildirim gelince kodu uygulamada görürsünüz.",
        "Paketi, kodda yazan kargo firmasının şubesine götürün ve kodu söyleyin. Bıraktıktan sonra \"Şubeye bıraktım\" düğmesine dokunun; alıcıya kargoya verildiği bildirilir.",
        "Takip numarasını Femoria ekibi ekler; alıcı da siz de siparişin takip sayfasından izlersiniz.",
      ),
      tip("Paketi hazırlayıp bildirmek için ödemeden sonra 5 gününüz var. Süre dolarsa sipariş iptal edilip alıcıya iade edilir; gönderi koduyla vakit kaybetmemek için paketi hemen hazırlayın."),
      tip("Kargo firması fark etmeksizin, ürünün değerini ve kırılganlığını kargo görevlisine söyleyin; kimi şubeler ek güvence ya da özel etiket sunabilir."),
      faq(
        ["Kargo ücretini nasıl hesaba katarım?", "Kargo bedeli Femoria'da aksi belirtilmedikçe fiyata dahil sayılır. Satış fiyatını belirlerken ambalaj ve kargo maliyetini fiyatın içine koyun."],
        ["Alıcının adresini neden göremiyorum?", "Alıcının güvenliği ve kişisel verilerinin korunması için adres yalnızca Femoria ekibine ve alıcıya görünür. Gönderiyi Femoria açar; siz sipariş numarası ve gönderi koduyla şubeye bırakırsınız."],
        ["Paket hasarlı ulaşırsa?", "Alıcı teslim almadan önce \"Sorun bildir\"e dokunabilir. Çözülene kadar ödeme size aktarılmaz; önce alıcıyla konuşup kargo firmasına tutanak tutturmak çoğunlukla işe yarar."],
      ),
    ],
  },
  {
    slug: "instagram-dan-satis-yapanlar-icin-guvenli-odeme",
    title: "Instagram'dan satış yapanlar için güvenli ödeme",
    summary: "DM'den IBAN paylaşmak neden risk taşır ve hem sizi hem alıcıyı korumak için neler yapabilirsiniz?",
    category: "Güvenli satış",
    minutes: 4,
    published: "2026-11-02",
    updated: "2026-11-28",
    featured: false,
    body: [
      p("Birçok kadın üretici işe Instagram'da başlıyor: fotoğraf paylaşılıyor, mesaj geliyor, IBAN gönderiliyor, para yatıyor. Hızlı ve kolay görünüyor. Ama bu düzenin iki tarafı da zorlayan yanları var."),
      h("Mesajdan ödeme neden sorun çıkarır?"),
      ul(
        "Alıcı açısından: Para yattıktan sonra ürün gelmezse elinde yalnızca bir ekran görüntüsü kalır. Hiç tanımadığı birine para gönderme kaygısı yüzünden birçok kişi sipariş vermekten vazgeçer.",
        "Satıcı açısından: \"Ödeme yaptım\" diye sahte dekont gönderen, ya da sonradan itiraz eden kişilerle karşılaşabilirsiniz. Ürün gittikten sonra para yoksa işin tamamı sizin üzerinizde kalır.",
        "Kişisel bilgi açısından: IBAN'ınızı, ad soyadınızı, telefon numaranızı herkese paylaşırsınız. Dolandırıcılar da tam olarak bu bilgilerden yararlanır.",
      ),
      h("Kendinizi korumak için"),
      ol(
        "Dekontu gördüğünüzde kargoya vermeyin; para hesabınıza gerçekten geçti mi, bankanızın uygulamasından kontrol edin.",
        "Ürün gitmeden önce adresi ve ürünü yazılı olarak teyit edin.",
        "Tutarı yüksek ya da kişiye özel siparişlerde kısmi kapora isteyebilirsiniz; ama bunu da baştan açıkça yazın.",
        "Kişisel hesap bilgilerinizi sürekli herkese göndermek yerine, tek bir güvenilir ödeme yolunda toplayın.",
      ),
      h("Emanetli sistem ne sağlar?"),
      p("Femoria'da kartla ödeme yapıldığında para hemen size geçmez; alıcı ürünü teslim aldığını onaylayana ya da kargoya verildikten 7 gün sonra otomatik onay oluşana kadar emanette bekler. Bu, alıcıya \"param güvende\" demek, size de \"ödeme sahte olabilir mi\" kaygısından kurtulmak demektir. Ayrıntısını emanet yazısında anlattık."),
      go("#/yazilar/odemenin-emanette-tutulmasi", "Emanet nasıl işler?"),
      tip("Instagram'da tanıtım yapmaya devam edebilirsiniz. Her gönderinin altına ürün bağlantınızı koyup alıcıyı ödemeyi Femoria üzerinden yapmaya yönlendirmek, hem sizi hem alıcıyı rahatlatır."),
      faq(
        ["IBAN ile ödeme almam yasak mı?", "Hayır, kendi hesabınıza havale almak tek başına yasak değil. Burada söylediğimiz, bu yolun güvenlik açısından zayıf kalması. Vergi açısından düzen konusunda ise vergi yazımıza bakın."],
      ),
    ],
  },
  {
    slug: "odemenin-emanette-tutulmasi",
    title: "Sipariş tesliminde ödeme emanette nasıl tutulur?",
    summary: "Femoria'da kartla yapılan ödeme, ürün teslim edilene kadar satıcıya geçmez. Süreç adım adım ve alıcı ile satıcı için ne anlama geldiği.",
    category: "Femoria",
    minutes: 4,
    published: "2026-11-06",
    updated: "2026-12-08",
    featured: false,
    body: [
      p("Emanet, iki tarafı da rahatlatan basit bir fikir: alıcı parayı öder, ama para ürün eline ulaşana kadar bir kenarda bekler. Ürün gelirse satıcıya geçer, gelmezse alıcıya iade edilir."),
      h("Adım adım nasıl işliyor?"),
      ol(
        "Alıcı ürünü seçer ve kartla öder. Kart bilgileri Femoria'ya değil, ödeme kuruluşu iyzico'nun güvenli sayfasına yazılır.",
        "Ödeme alınınca satıcıya haber gider. Para bu aşamada satıcıya geçmez.",
        "Satıcı ürünü hazırlar. Kargoyla gönderecekse kargo firmasını seçip takip numarasını yazarak \"Kargoya verdim\"e dokunur; elden teslimse \"Teslime hazır\" der.",
        "Alıcı ürünü teslim alınca \"Teslim aldım\"a dokunur. Para o zaman satıcıya aktarılır.",
      ),
      h("Süreler"),
      ul(
        "Satıcı, ödeme alındıktan sonra 5 gün içinde göndermezse sipariş kendiliğinden iptal olur ve alıcıya iade edilir. Bir gün önce satıcıya hatırlatma gider.",
        "Alıcı \"Teslim aldım\" demezse ve sorun da bildirmezse, kargoya verildikten 7 gün sonra sipariş kendiliğinden onaylanır.",
        "Alıcı \"Sorun bildir\" derse, sorun çözülene kadar ödeme satıcıya aktarılmaz; ekip haberdar olur.",
      ),
      h("Satıcı için ne demek?"),
      p("Paranın gerçekten ödendiğinden emin olarak ürünü hazırlarsınız; sahte dekont ya da \"yarın yatırırım\" gibi bir belirsizlik yoktur. Karşılığında, ürünü tarife uygun ve zamanında göndermeniz beklenir. Para ürün tesliminden sonra gelir; bunu kendi nakit planınızda hesaba katın."),
      h("Alıcı için ne demek?"),
      p("Ürün gelmezse ya da tarif edilenden farklı çıkarsa parayı geri almanın bir yolu vardır. Bu yüzden hiç tanımadığı bir kişiden de rahatça sipariş verebilir."),
      h("Elden teslimde ne oluyor?"),
      p("Elden teslimde parayı alıcıdan elden alırsanız para Femoria'dan geçmez; emanet de, komisyon da yoktur. Bu durumda buluşma yerini kalabalık seçmek, ürünü teslim anında göstermek sizin sorumluluğunuzdadır."),
      note("Paranın bankanıza geçme süresi bankanıza da bağlıdır. Kazancım sayfasındaki tutarlar tahminidir; kesin kayıt ödeme kuruluşundadır."),
      go("#/yazilar/femoria-da-magaza-nasil-acilir", "Femoria'da mağaza nasıl açılır?"),
    ],
  },
  {
    slug: "orgu-ve-amigurumi-fiyatlandirma",
    title: "Örgü ve amigurumi fiyatlandırma ipuçları",
    summary: "İp maliyeti, ilmek sayısı, saat ve karmaşıklık: örgü işlerini daha adil fiyatlamak için kısa bir rehber.",
    category: "Fiyatlandırma",
    minutes: 4,
    published: "2026-11-09",
    updated: "2026-11-30",
    featured: false,
    body: [
      p("Örgü işinde en çok emek harcanan şey zamandır ve en az hesaba katılan şey de odur. Bir patik iki saatte biter gibi gelir, oysa desen çözmek, ip seçmek, hata sökmek, bitirmek, tüm bunlar sayılmaz."),
      h("Neleri saymalısınız?"),
      ul(
        "İpin kendisi: Kaç yumak gitti, yumağın fiyatı ne? Artan ip bir sonraki işe kalsa bile ilkine ait payı yazın.",
        "İğne, şiş, dolgu, göz, düğme, fermuar gibi küçük kalemler. Amigurumide göz ve dolgu hesapta unutulur.",
        "Saat: ilk kez yaptığınız modelle yüzüncüyü bir tutmayın. Deseni ilk kez çözerken harcadığınız zamanı da ilk birkaç ürüne yayın.",
        "Ambalaj ve kargo.",
      ),
      h("Zorluğa göre pay verin"),
      p("Düz bir atkıyla incecik iplikle işlenmiş bir bebek battaniyesi aynı saatlik ücrete tabi değil. İnce ip, küçük ilmek ve karmaşık desen çok daha fazla dikkat ve zaman ister. Böyle işlerde saatlik ücretinizi biraz daha yukarıda tutmak haksızlık değil."),
      h("Modeli çoğaltın"),
      p("Aynı amigurumiyi on kez yaptığınızda her seferinde biraz hızlanırsınız. Bu kazancı fiyata yansıtmak ya da yüksek bir saat ücretiyle kendinize bırakmak sizin elinizde. Ama ilk iki üç ürünü yaparken fiyatı \"ben yavaşım\" diye düşük tutmayın."),
      tip("Çok kişiye özel sipariş alıyorsanız (isimli battaniye, istenen renkte atkı), standart ürünün üstüne bir kişiselleştirme payı ekleyin. Bu, hem zaman hem de ek planlama demek."),
      go("#/fiyat-hesaplayici", "Rakamlarınızla deneyin"),
    ],
  },
  {
    slug: "taki-fiyatlandirma",
    title: "El yapımı takı fiyatlandırma ipuçları",
    summary: "Boncuk, taş, tel ve zincir kalemlerini unutmadan; saat ve tasarım emeğini de hesaba katarak takı fiyatlamak.",
    category: "Fiyatlandırma",
    minutes: 4,
    published: "2026-11-12",
    updated: "2026-11-30",
    featured: false,
    body: [
      p("Takıda malzeme küçük, emek büyüktür. Bu yüzden iki hata sık yapılır: ya malzeme parasını bile çıkarmayacak kadar düşük fiyat konur, ya da emek hiç hesaplanmaz."),
      h("Malzemeyi parça parça yazın"),
      ul(
        "Taş, boncuk, inci: yalnızca kullandığınız adedin değeri; kalan malzeme sonraki işte kullanılacaksa o kadarını yazın.",
        "Tel, zincir, kopça, küpe kancası, halka: tek tek küçük, toplamda belirgin.",
        "Kutu, kese, kart: Hediye olarak gönderiyorsanız bunların maliyeti satışa dahil.",
        "Kırılan ya da bozulan malzeme payı. Bazı boncuk ve taşlar iş sırasında çatlar; bunu da küçük bir pay olarak hesaba katın.",
      ),
      h("Tasarımın da bir değeri var"),
      p("Elinizden çıkan model size aitse, yani başka bir yerde aynısını bulamıyorsanız, bu bir değer. Seri üretim bir takıyla farkınız bu. Fiyata yalnız saat değil, bu özgünlüğü de dahil edin."),
      h("Fiyat basamakları"),
      p("Aynı koleksiyonda bir iki ucuz parça (küpe, yüzük) ile bir iki daha özel parça (kolye, set) bulundurun. Küçük parçalar ilk alışverişi kolaylaştırır, özel parçalar işin gerçek değerini yansıtır."),
      tip("Takıda ürünün ölçüsü, nasıl takıldığı ve neyden yapıldığı açıkça yazılmalı. Hassasiyeti olan alıcılar için metal cinsini belirtin."),
      go("#/fiyat-hesaplayici", "Fiyat hesaplayıcıyı aç"),
    ],
  },
  {
    slug: "mum-fiyatlandirma",
    title: "El yapımı mum fiyatlandırma ipuçları",
    summary: "Balmumu, koku, fitil, kavanoz ve dinlenme süresi: mum yapanlar için maliyeti doğru görmenin yolu.",
    category: "Fiyatlandırma",
    minutes: 4,
    published: "2026-11-15",
    updated: "2026-11-30",
    featured: false,
    body: [
      p("Mum yapımı dışarıdan basit görünür: erit, kokuyu kat, dök. Ama maliyet kalemleri çoktur ve çoğu kolay gözden kaçar."),
      h("Kalemler"),
      ul(
        "Mumun ana malzemesi: balmumu, soya, parafin ya da karışım. Alım fiyatını kiloya göre bilin, kullanılan miktarı gram gram hesaplayın.",
        "Koku ve boya: Küçük bir şişe pahalı olabilir ama bir mumda çok az kullanılır; yine de bunu hesaba katın.",
        "Fitil, kavanoz ya da kalıp, kapak, etiket.",
        "Deneme-yanılma: Fitil boyunu ve yanma kalitesini test etmek için yapılan mumlar da bir maliyet.",
        "Zaman: Eritme, karıştırma, dökme, bekletme ve temizlik. Mumun dinlenmesini beklemek aktif emek değil, ama planlamayı etkiler.",
      ),
      h("Güvenlik de ürünün parçası"),
      p("Mum, yanan bir üründür. Etikete ya da ilana nasıl yakılacağını yazın: yanarken yalnız bırakılmaması, kavanozun yanında yanıcı malzeme olmaması, fitilin kısaltılması gibi. Bu hem alıcıya hem size bir güvencedir."),
      h("Mevsime göre"),
      p("Yılbaşı, anneler günü ya da sevgililer günü gibi hediye dönemlerinde mum çok satar. Bu dönemler için erken hazırlık yapın; son hafta yetiştirmeye çalışmak kaliteyi düşürür."),
      tip("Kokulu mumlarda koku tarifini açıkça yazın (örneğin lavanta, vanilya). Alerjisi olan alıcılar bunu bilmek ister."),
      go("#/fiyat-hesaplayici", "Kendi rakamlarınızla hesaplayın"),
    ],
  },
  {
    slug: "sabun-fiyatlandirma",
    title: "El yapımı sabun fiyatlandırma ipuçları",
    summary: "Yağ, esans, kalıp ve olgunlaşma süresi: doğal sabun yapanlar için hem fiyatlama hem de dikkat edilecek noktalar.",
    category: "Fiyatlandırma",
    minutes: 4,
    published: "2026-11-18",
    updated: "2026-12-01",
    featured: false,
    body: [
      p("Doğal sabun, zamana yayılan bir iş. Yapıldığı gün hazır olmaz; olgunlaşması için bekletmek gerekir. Bu bekleme süresi fiyatlamayı da etkiler."),
      h("Neler maliyete girer?"),
      ul(
        "Yağlar (zeytinyağı, hindistan cevizi yağı, shea gibi) ve diğer ham maddeler. Miktarı partiye göre değil, sabun başına düşünün.",
        "Esans, kurutulmuş bitki, kil, renk veren ürünler.",
        "Kalıp, kesim, kurutma rafı, ambalaj kâğıdı ve etiket.",
        "Zaman: Üretim günü, kesme, bekletme sırasında kontrol ve ambalaj.",
        "Deneme ve fire: Bazı partiler beklediğiniz gibi çıkmaz. Bunu da küçük bir pay olarak katın.",
      ),
      h("Olgunlaşma süresi bir stok planıdır"),
      p("Soğuk yöntemle yapılan sabunlar genellikle birkaç hafta bekletilir. Bu yüzden bugün yaptığınız sabunu yarın satamazsınız. Sezonluk talebe (yaz, yılbaşı) göre önceden üretmeniz gerekir. Bekleyen sabun, sermayenizin bir kısmını bağlı tutar; bunu da hesaba katın."),
      h("Etiket ve bilgilendirme"),
      p("İlanda içerik listesini, ağırlığı ve kullanım notunu yazın. Hassas ciltler için içerik bilgisi önemlidir. Sabunu bir cilt bakım ürünü olarak satacaksanız, kozmetik ürünler için ilgili kurumların aradığı kurallar olabilir; bu konuda güncel bilgiyi ilgili kurumdan ya da bir uzmandan alın."),
      tip("Dörtlü ya da altılı setler hediye olarak iyi satar. Set fiyatını tek sabunun fiyatından biraz daha uygun tutmak, alıcıyı da memnun eder."),
      go("#/fiyat-hesaplayici", "Fiyat hesaplayıcıyı aç"),
    ],
  },
  {
    slug: "makrome-fiyatlandirma",
    title: "Makrome fiyatlandırma ipuçları",
    summary: "İp metrajı, düğüm sayısı, boyut ve montaj: makrome işlerinde fiyatı daha sağlam kurmak.",
    category: "Fiyatlandırma",
    minutes: 3,
    published: "2026-11-21",
    updated: "2026-11-30",
    featured: false,
    body: [
      p("Makromede ip miktarını tahmin etmek zordur, çünkü düğümler ipi kısaltır. Birçok kişi ilk işlerinde ipin ne kadar gittiğini sonradan öğrenir. Bunu bir kereye mahsus kayıt altına alırsanız, sonrası çok kolaylaşır."),
      h("Hesaplamak için"),
      ul(
        "İp: toplam metrajı ve fiyatını yazın. Bir ürüne kaç metre gittiğini ilk işte not edin, sonraki işlerde aynı ölçüyü kullanın.",
        "Askı için ahşap çubuk, halka, boncuk gibi eklemeler.",
        "Zaman: Düğüm sayısı fazla, desen karmaşık ya da boyut büyükse saati ona göre artırın.",
        "Taraklama ve düzeltme: Saçak taramak, kesip düzeltmek sandığınızdan uzun sürer; saate katın.",
        "Ambalaj: Büyük duvar süsleri hacimli olduğu için kargosu da pahalı olabilir. Kargo hesabını önceden yapın.",
      ),
      h("Boyut arttıkça fiyat orantılı değil"),
      p("İki kat büyük bir duvar süsü iki kat değil, genelde daha fazla zaman ve ip ister. Boyutu ikiye katladığınızda fiyatı da yalnız ikiye katlamayın; gerçek maliyeti yeniden hesaplayın."),
      tip("Boyut seçeneği sunmak (küçük, orta, büyük) hem alıcıya seçenek verir hem de her boyutun fiyatını ayrı ayrı net tutar."),
      go("#/fiyat-hesaplayici", "Fiyat hesaplayıcıyı aç"),
    ],
  },
  {
    slug: "el-yapimi-hediye-secimi-rehberi",
    title: "Hediye alırken el yapımı ürün seçmek",
    summary: "Yılbaşı, anneler günü, doğum günü ya da hamilelik hediyesi için el yapımı ürün seçerken nelere bakmalı?",
    category: "Başlangıç",
    minutes: 4,
    published: "2026-11-24",
    updated: "2026-12-10",
    featured: false,
    body: [
      p("El yapımı bir hediye, mağazadan alınmış bir ürünün veremeyeceği bir şeyi taşır: birinin bu iş için zaman ayırdığını. Ama seçmek biraz daha dikkat ister, çünkü her şey rafta durmuyor, bazıları sipariş üzerine hazırlanıyor."),
      h("Önce zamanı hesaplayın"),
      p("El yapımı ürünler çoğunlukla sipariş üzerine hazırlanır. Yılbaşı, anneler günü ya da bayram öncesi herkes aynı anda sipariş verince yoğunluk olur. Hediyenin gününden en az iki hafta önce sipariş verin; kişiye özel bir şeyse daha da erken."),
      h("Alıcıyı düşünün"),
      ul(
        "Yaşı, zevki, evi, kullanım biçimi: bir örgü atkı kışlık güzeldir, ama kişi atkı sevmiyorsa sevimli bir mum ya da sabun seti daha doğru olabilir.",
        "Alerji ve hassasiyet: Kokulu ürünlerde ve ciltle temas eden işlerde içeriği sorun.",
        "Ölçü ve beden: Giyilen ya da takılan şeylerde ölçüyü satıcıya sorun; mümkünse değiştirme koşulunu öğrenin.",
      ),
      h("Satıcıya soru sormaktan çekinmeyin"),
      ul(
        "Ürünü ne kadar sürede hazırlıyorsunuz?",
        "Hediye paketi yapabilir misiniz? Not ekleyebilir misiniz?",
        "Kişiye özel hazırlanacaksa iade koşulu nedir?",
        "Kargo mu, elden teslim mi? Yoksa ikisi de olur mu?",
      ),
      p("Femoria'da satıcıyla doğrudan mesajlaşabilirsiniz. Hazır cümlelerle (\"Elden teslim olur mu?\", \"Fiyatta pazarlık var mı?\") hızlıca sorabilirsiniz."),
      h("Ödemeyi güvenle yapın"),
      p("Kartla ödediğinizde paranız, siz ürünü teslim aldığınızı söyleyene kadar emanette bekler. Hediye yoluna çıkmadan ödeme güvencede olur."),
      go("#/urunler?kategori=hediyelik", "Hediyelik ürünlere bak"),
      tip("Küçük bir not ya da elle yazılmış kart, hediyeyi bir adım daha özel yapar. Satıcıya mesajda kart metnini yazarak iletebilirsiniz."),
    ],
  },
  {
    slug: "evde-uretip-satanlar-icin-vergi-genel-bilgi",
    title: "Evde üretip satanlar için vergi: genel bilgi",
    summary: "Esnaf muafiyeti, gelir vergisi istisnası, vergi dairesi ve mali müşavir: kavramların ne anlama geldiğini genel çerçevede anlatan bir yazı. Kesin rakam ve limit içermez.",
    category: "Hukuk ve vergi",
    minutes: 5,
    published: "2026-12-01",
    updated: "2026-12-09",
    featured: false,
    body: [
      note(GENEL),
      p("Bu yazının amacı size vergi yükümlülüğünüz konusunda karar vermek değil; sadece sorunun ne olduğunu ve kime soracağınızı bilmenizi sağlamak. Rakamlar, limitler ve oranlar sık sık değişir; burada özellikle yazmıyoruz. Güncel bilgi için vergi dairenize ya da bir mali müşavire danışın."),
      h("Temel soru: bu bir hobi mi, bir iş mi?"),
      p("Ara sıra, kendi kullanımınız için yaptığınız bir şeyi bir arkadaşınıza satmak ile düzenli olarak ürün üretip internetten satmak aynı değerlendirilmeyebilir. Ürünü ne sıklıkta, ne miktarda ve ne kazançla sattığınız, vergi açısından yükümlülüğünüzün olup olmadığını etkileyebilir."),
      h("Sık duyduğunuz kavramlar"),
      ul(
        "Esnaf muafiyeti: Küçük ölçekli esnaf için bazı vergi yükümlülüklerini hafifleten ya da kaldıran düzenlemelerden genel olarak söz edilir. Kimin kapsamda olduğu, mevzuat ve işinizin niteliğine göre değişir.",
        "Gelir vergisi istisnası: Bazı el emeği faaliyetleri için bazı koşullarda geçerli olabilen düzenlemelerden genel olarak söz edilir. Hangi faaliyetin ve hangi koşulun bu kapsamda olduğunu kendi başınıza tahmin etmeyin.",
        "Vergi dairesi: Faaliyetinizi bildirmek, mükellefiyet açmak ya da bir muafiyet için başvurmak gibi işlemler burada yapılır. Telefonla ya da şubeye giderek sorabilirsiniz.",
        "Mali müşavir: Vergi, defter ve beyanname işlerine bakan uzmandır. İlk görüşme için çoğunlukla kısa bir bilgilendirme yeterli olur.",
      ),
      h("Kayıt tutmak her durumda işinize yarar"),
      ul(
        "Ne sattınız, ne kadara sattınız, malzemeye ne harcadınız: basit bir not defteri ya da tablo bile yeterli.",
        "Banka hesabınıza gelen tutarları ve ödeme kuruluşu kayıtlarını saklayın.",
        "Karışık kişisel harcamalarla işi karıştırmamak, ilerde sormak ya da düzenlemek istediğinizde çok kolaylık sağlar.",
      ),
      h("Bir mali müşavire giderken"),
      ol(
        "Ne ürettiğinizi, nasıl sattığınızı (internet, elden) ve yaklaşık ne sıklıkla sattığınızı anlatın.",
        "Ödemeleri nasıl aldığınızı belirtin (kartla, havale, elden).",
        "Yükümlülüğünüz olup olmadığını, varsa nasıl başlayacağınızı sorun.",
        "Sormaktan çekinmeyin; amacınız mevzuata uygun, huzurlu bir işe sahip olmak.",
      ),
      tip("Ödeme hesabınız için kendi adınıza açılmış bir IBAN gerekir. Femoria'da bu bilgi ödeme kuruluşuna iletilir; Femoria'nın bir vergi danışmanlığı sunmadığını unutmayın."),
      faq(
        ["Femoria vergi ya da muafiyetle ilgili bir şey yapıyor mu?", "Bu yazı yalnızca genel bilgi sunar. Vergi işlemleriniz sizin sorumluluğunuzdadır; emin değilseniz vergi dairenize ya da mali müşavire danışın."],
        ["Yazıdaki bilgiler güncel mi?", "Mevzuat değişebilir; bu yüzden özellikle rakam, oran ve limit vermedik. Güncel durum için resmî kurumlara başvurun."],
      ),
    ],
  },
  {
    slug: "femoria-da-magaza-nasil-acilir",
    title: "Femoria'da mağaza nasıl açılır, ilk ürün nasıl yüklenir?",
    summary: "Üye olmaktan ilk ürününüzü vitrine çıkarmaya kadar adım adım; Ayşe Abla ile sesle ürün doldurma dahil.",
    category: "Femoria",
    minutes: 5,
    published: "2026-12-03",
    updated: "2026-12-11",
    featured: false,
    body: [
      p("Femoria'da ayrı bir dükkân açmanız gerekmiyor. Tek hesapla hem alışveriş yaparsınız, hem satış. Ürününüzü ekledikçe mağaza sayfanız kendiliğinden oluşur."),
      h("1. Üye olun"),
      ol(
        "\"Giriş\"e dokunun, sonra \"Üye ol\"u seçin. Bir şey satmak istediğinizde de karşınıza çıkar.",
        "Adınızı, e-postanızı ve en az 8 karakterli bir şifre yazın.",
        "Gelen kutunuza bir e-posta gelir; içindeki bağlantıyla e-postanızı onaylayın. Gelmediyse gereksiz klasörüne bakın ya da tekrar gönderin.",
      ),
      h("2. Ürününüzü ekleyin"),
      p("Üstteki ya da alttaki \"Sat\" düğmesine dokunun. Beş kısa adım var, her adım saklanır; yarım kalırsa kaldığınız yerden devam edersiniz."),
      ol(
        "Fotoğraf: en az 1, en çok 4 fotoğraf ekleyin. İlki vitrinde görünür.",
        "Ürün bilgisi: adı, açıklaması ve türü. Yazmak istemezseniz mikrofona basıp ürününüzü anlatın; Ayşe Abla adı, açıklamayı ve türü sizin yerinize doldurur. Doğruysa devam edin, değilse düzeltin.",
        "Fiyat ve stok: Ayşe Abla benzer ürünlerin kaça satıldığını gösterir, fiyatı siz belirlersiniz. Fiyatı yazınca komisyon ve eline geçecek tutar altında görünür.",
        "Teslimat ve konum: elden teslim, kargo ya da ikisi birden. Konum olarak il, ilçe ve mahalle seçersiniz; alıcılar yalnızca mahalle adını görür, ev adresiniz paylaşılmaz.",
        "Özet: her şeyi bir bakışta görürsünüz; yanlışı \"Düzenle\" ile düzeltirsiniz. Sonunda \"Satışa çıkar\"a dokunun.",
      ),
      go("#/sat", "Ürün ekle"),
      h("3. Kartla ödeme almak için ödeme hesabınızı açın"),
      p(`Alıcılardan kartla ödeme alabilmek için Profil sayfasındaki "Ödeme hesabım" bölümünde bir kez bilgilerinizi girersiniz: kendi adınıza açılmış bir IBAN dahil. Bu bilgiler ödeme kuruluşuna iletilir. Kartla satışlarda satış fiyatının %${PCT}'i komisyon olarak düşer; elden teslimde komisyon yoktur. Üyelik ve ürün eklemek ücretsizdir.`),
      go("#/odeme-hesabi", "Ödeme hesabımı aç"),
      h("4. Mağazanızı tanıtın"),
      p("Ayarlar sayfasındaki \"Mağazam\" bölümünde kendinizi birkaç kelimeyle anlatın. İsterseniz Ayşe Abla bunu güzel bir tanıtım yazısına çevirir. Alıcılar sizi takip ederse yeni ürünleriniz onların ana sayfasında çıkar."),
      go("#/ayarlar?bolum=magaza", "Mağazamı düzenle"),
      tip("Ürününüzü sonradan değiştirmek istediğinizde ürün sayfasındaki \"Ürünü düzenle\"ye dokunun: fotoğraf, ad, açıklama, fiyat, adet ve teslimat değişir."),
      faq(
        ["Üye olmak ya da ürün eklemek ücretli mi?", "Hayır. Yalnızca kartla gerçekleşen satışlardan komisyon düşer."],
        ["Telefondan mı yoksa bilgisayardan mı?", "İkisinden de olur. Telefonda çok daha rahat; fotoğrafı da oradan çekersiniz."],
      ),
    ],
  },
];

export const bySlug = (slug) => ARTICLES.find((a) => a.slug === slug) || null;

/** Aynı kategorideki yazılar önde olmak üzere ilgili yazılar. */
export function relatedTo(article, n = 3) {
  const others = ARTICLES.filter((a) => a.slug !== article.slug);
  const same = others.filter((a) => a.category === article.category);
  const rest = others.filter((a) => a.category !== article.category);
  return [...same, ...rest].slice(0, n);
}

export const dateTr = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
