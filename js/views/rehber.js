// "Femoria'yı Nasıl Kullanırım?" rehberi — kullanıcıya yazılmış, komşu diliyle.
// Yapı: Başlangıç → Alışveriş yapıyorum → Satış yapıyorum → Güvenlik → Sık sorulan sorular.
// Eski bağlantılar için #satmak, #bulmak ve #mesajlasmak çapaları korunur.
import { h, icon, speak, withIcon, canSpeak, stopSpeaking } from "../ui.js";
import { iconSVG } from "../icons.js";
import { pageTitle } from "../components.js";
import { docLayout } from "./aydinlatma.js";
import { track } from "../api.js";
import { articleCard } from "./yazilar.js";
import { bySlug } from "../yazilar-data.js";
import { assistantEvent } from "../assistant.js";
import { COMMISSION_RATE } from "../config.js";

const PCT = Math.round(COMMISSION_RATE * 100);
const EX_PRICE = 200;                                   // örnek: 200 TL
const EX_FEE = Math.round(EX_PRICE * COMMISSION_RATE * 100) / 100;
const EX_NET = Math.round((EX_PRICE - EX_FEE) * 100) / 100;
const tl = (n) => `${String(n).replace(".", ",")} TL`;

const tip = (text) => `<div class="tip">${iconSVG("sparkles")}<p><strong>Ayşe Abla'dan ipucu:</strong> ${text}</p></div>`;
const go = (href, label) => `<a class="btn btn-secondary guide-go" href="${href}">${label}</a>`;
const head = (ico, title) => `<div class="section-head"><div class="feature-ico">${iconSVG(ico)}</div><h2>${title}</h2></div>`;

const GUIDE = `
<h2>Hoş geldiniz!</h2>
<p>Sevgili komşumuz, ellerinizle yaptığınız her şeyin bir değeri var. Reçeliniz, örgünüz, mantınız, takınız… Femoria, bunları yakınınızdaki insanlarla buluşturmak için var.</p>
<p>Burada her şey telefonunuzdan, birkaç dokunuşla olur. Takıldığınız her an sağ alttaki <strong>Ayşe Abla</strong>'ya dokunun; "ürün satmak istiyorum" ya da "siparişlerime git" deyin, sizi o sayfaya götürür. Yanlış bir şeye basmaktan korkmayın: Çoğu şey geri alınabilir.</p>

<section id="katilmak">
${head("user", "Başlangıç: Femoria'ya nasıl katılırım?")}
<p>Katılmak için bir e-posta adresi ve kendinize seçeceğiniz bir şifre yeter. Tek hesapla hem alışveriş yapar hem satış yaparsınız; ayrı bir dükkân açmanıza gerek yok.</p>
<ol>
  <li><strong>"Giriş"</strong>e dokunun, sonra <strong>"Üye ol"</strong>u seçin. Bir şey satmak ya da almak istediğinizde de karşınıza çıkar.</li>
  <li><strong>Adınızı, e-postanızı ve şifrenizi yazın.</strong> Şifre en az 8 karakter olmalı. <strong>"Göster"</strong>e dokunarak yazdığınızı görebilirsiniz.</li>
  <li><strong>E-postanızı onaylayın.</strong> Gelen kutunuza bir e-posta gelir; içindeki bağlantıya tıklayın. Gelmezse "Gereksiz" klasörüne bakın ya da <strong>"Tekrar gönder"</strong>e dokunun.</li>
  <li><strong>Size nasıl hitap edelim?</strong> sorusunu yanıtlayın. Konumunuz profilinize kaydedilmez.</li>
</ol>
<p>Şifrenizi unutursanız giriş ekranındaki <strong>"Şifremi unuttum"</strong>a dokunun; yenileme bağlantısı e-postanıza gelir.</p>
${tip("Üye olmadan da etrafa bakabilirsiniz. Üyelik ancak bir şey satmak ya da almak istediğinizde sorulur.")}
</section>

<section id="alisveris">
${head("bag", "Alışveriş yapıyorum")}
<p>El emeği ürünler bir dokunuş uzağınızda. Üstteki <strong>"Tüm Kategoriler"</strong> düğmesinden ya da ana sayfadaki renkli kategorilerden başlayabilirsiniz.</p>

<h3 id="bulmak">Ürünü nasıl bulurum?</h3>
<ol>
  <li>Üstteki arama kutusuna yazın: "mantı", "patik", "reçel". Ürünün adında ve açıklamasında arar.</li>
  <li><strong>"Ürünler"</strong> sayfasında soldaki bölümlerle daraltın: <strong>Kategori</strong> (örneğin Yemek, sonra Reçel & Marmelat), <strong>Konum</strong> (il, ilçe ya da "Mevcut konumumu kullan"), <strong>Fiyat</strong>, <strong>Teslimat</strong> (kargo ya da elden) ve <strong>Satıcı</strong> (güvenli ödeme alan, doğrulanmış, puanı 4 ve üstü). Telefonda bunlar <strong>"Filtrele"</strong> düğmesinde.</li>
  <li>Sağ üstteki <strong>"Sırala"</strong> ile sıralayın: önerilen, en düşük fiyat, en yüksek fiyat, en yeniler, en çok satan, en çok favorilenen, en çok değerlendirilen.</li>
  <li>Seçtiğiniz filtreler listenin üstünde etiket olarak durur; dokunarak tek tek kaldırırsınız.</li>
</ol>
${tip("Aradığınızı bulamazsanız bana söyleyin: \"Ev mantısı var mı?\" Ben sizin için bakarım. Ana sayfada gezdiklerinize göre \"Sana özel ürünler\" de çıkar.")}

<h3>Beğendiğimi nasıl ayırırım?</h3>
<ul>
  <li><strong>Kalp:</strong> Ürünün köşesindeki kalba dokunursanız <strong>"Favoriler"</strong>e eklenir. Başlıktaki kalp simgesinden açarsınız.</li>
  <li><strong>"Sepete ekle":</strong> Birkaç ürünü birlikte alacaksanız sepete atın. Sepet bu cihazda saklanır.</li>
  <li><strong>"Paylaş":</strong> Ürünün bağlantısını sevdiklerinize gönderirsiniz.</li>
</ul>

<h3>Pazarlık edebilir miyim?</h3>
<p>Evet. Ürünün sayfasında <strong>"Teklif ver"</strong>e dokunun, bir tutar yazın (ürün fiyatının en az yarısı). Satıcı kabul eder, reddeder ya da <strong>karşı teklif</strong> verir. Kabul edilirse <strong>"Teklifler"</strong> sekmesinde <strong>"Bu fiyattan satın al"</strong> düğmesi çıkar.</p>
${go("#/siparislerim?sekme=teklifler", "Tekliflerime bak")}

<h3>Kartla nasıl öderim? Param güvende mi?</h3>
<p>Satıcı online ödeme alıyorsa ürünün sayfasında <strong>"Kartla güvenli ödeme"</strong> yazar. O zaman:</p>
<ol>
  <li><strong>Sepete ekleyin</strong>, sağ üstteki sepet simgesine dokunun, <strong>"Ödemeye geç"</strong>e basın.</li>
  <li><strong>Ad, soyad, cep telefonu ve adresinizi</strong> yazın. Ödeme sayfasının altındaki sözleşme ve iade koşulları kutusunu işaretleyin.</li>
  <li><strong>"iyzico ile güvenli öde"</strong>ye dokunun. Kart bilgilerinizi <strong>Femoria'ya değil</strong>, iyzico'nun güvenli sayfasına yazarsınız.</li>
  <li>Ödeme alınınca <strong>"Siparişlerim"</strong> sayfasına dönersiniz.</li>
</ol>
<p><strong>Paranız emanette bekler.</strong> Siz ürünü teslim aldığınızı söyleyene kadar satıcıya geçmez. Ürün size gelmezse paranız size iade edilir.</p>
<p>Satıcı online ödeme almıyorsa sepetten <strong>"Siparişi satıcıya gönder"</strong>e basarsınız; satıcıyla konuşup anlaşır, ödemeyi teslimde yaparsınız.</p>

<h3>Siparişimi nasıl takip ederim?</h3>
<p><strong>Profil → "Siparişlerim ve tekliflerim"</strong> sayfasında <strong>"Alışlarım"</strong>'a bakın. Her siparişte üç adımlı bir çubuk görürsünüz: <strong>Ödendi → Teslime hazır → Teslim alındı</strong>. Kargoyla gelecekse kargo firması ve takip numarası da orada yazar.</p>
<ul>
  <li><strong>"Teslim aldım":</strong> Ürün elinize ulaşınca ve sorun yoksa dokunun. Paranız o zaman satıcıya geçer. Dokunmazsanız ve sorun da bildirmezseniz, kargoya verildikten <strong>7 gün sonra</strong> sipariş kendiliğinden onaylanır.</li>
  <li><strong>"Sorun bildir":</strong> Ürün tarifinden farklıysa, hasarlıysa ya da eksikse dokunun, bir sebep seçin. Sorun çözülene kadar <strong>ödeme satıcıya aktarılmaz</strong>; ekibimiz de haberdar olur. Satıcıyla sohbetten de konuşabilirsiniz.</li>
  <li><strong>"Siparişi iptal et":</strong> Satıcı kargoya vermeden önce dilediğiniz an iptal edersiniz; ödemeniz iade edilir. Satıcı ödeme alındıktan sonra <strong>5 gün</strong> içinde göndermezse sipariş kendiliğinden iptal olur ve paranız iade edilir.</li>
  <li><strong>"Satıcıyı puanla":</strong> Teslim aldıktan sonra yıldız verip kısa bir yorum yazabilirsiniz. Diğer alıcılara yardımcı olur.</li>
</ul>
${go("#/siparislerim", "Siparişlerime git")}
<p class="small">Cayma ve iade haklarınızın ayrıntısı için <a href="#/yasal/iade-politikasi">İade ve iptal</a> sayfasına bakın. Ev yapımı gıda gibi bazı ürünlerde cayma hakkı yoktur; ürün sayfasında belirtilir.</p>
</section>

<section id="satmak">
${head("camera", "Satış yapıyorum")}
<p>Ürününüzü beş kısa adımda vitrine çıkarırsınız. Ortalama 3 dakika sürer. Her adım saklanır; yarım kalırsa kaldığınız yerden devam edersiniz.</p>

<h3>Ürünümü nasıl satışa çıkarırım?</h3>
<p>Üstteki ya da alttaki <strong>"Sat"</strong> düğmesine dokunun.</p>
<ol>
  <li><strong>Fotoğraf.</strong> En az 1, en çok 4 fotoğraf ekleyin; ilk fotoğraf vitrinde görünür. Ürünü pencere kenarına, gün ışığına koyun. Femoria fotoğrafınızı kendiliğinden güzelleştirir. Arka planı dağınıksa fotoğrafın üzerindeki <strong>"Arka plan"</strong> düğmesiyle <strong>yapay zeka</strong> arka planı kaldırır ya da değiştirir (beyaz zemin, ahşap masa, mermer…). Ürününüzün kendisi değişmemeli; sonucu beğenmezseniz kullanmayın ya da orijinale dönün. Düzenlenen fotoğrafların olduğu ilanda açıklamanın sonuna <strong>"Bu ürünün görselleri yapay zeka ile düzenlenmiştir"</strong> notu <strong>kendiliğinden</strong> eklenir; alıcılar bunu görür.</li>
  <li><strong>Ürün bilgisi.</strong> Yazmakla uğraşmayın, mikrofon düğmesine basıp ürününüzü bir komşunuza anlatır gibi anlatın: <em>"Bu ev yapımı vişne reçeli. Bahçemizin vişnesinden, şekeri az. Kavanozu 400 gram."</em> Ayşe Abla ürüne bir ad koyar, açıklama yazar ve türünü seçer. Doğruysa devam edin, değilse düzeltin. Adı ve açıklamayı elle de yazabilirsiniz; baş harfleri sizin için düzeltiriz. Sonra <strong>"Ne satıyorsunuz?"</strong> altından ana türü, ardından tam olarak ne olduğunu seçin (örneğin Yemek → Reçel & Marmelat).</li>
  <li><strong>Fiyat ve stok.</strong> Ayşe Abla benzer ürünlerin kaça satıldığını söyler; fiyatı siz belirlersiniz. <strong>"Kaç adet var?"</strong> bölümüne stoğunuzu yazın. Stok bitince ürün kendiliğinden <strong>"Satıldı"</strong> olur.</li>
  <li><strong>Teslimat ve konum.</strong> <strong>Elden teslim</strong> (mahallede buluşursunuz), <strong>kargo</strong> ya da <strong>ikisi de</strong>. Sonra <strong>"Ürün nerede?"</strong> bölümünde il, ilçe ve mahalleyi seçin. Alıcılar yalnızca mahallenin adını görür; ev adresiniz paylaşılmaz.</li>
  <li><strong>Özet.</strong> Her şeyi bir bakışta görürsünüz; yanlış bir yer varsa yanındaki <strong>"Düzenle"</strong>ye dokunun.</li>
</ol>
<p>Son olarak <strong>"Satışa çıkar"</strong>a dokunun. Tebrikler, ürününüz vitrinde!</p>
${go("#/sat", "Ürün ekle")}
${tip("Ürününüzü sonra değiştirmek için sayfasında <strong>\"Ürünü düzenle\"</strong>ye dokunun: fotoğraf, ad, açıklama, fiyat, adet ve teslimat değişir. Satılan ürünü <strong>\"Satıldı olarak işaretle\"</strong>, istemediğinizi <strong>\"Vitrinden kaldır\"</strong> ile kaldırırsınız.")}

<h3 id="komisyon">Ne kadar kazanırım? Komisyon nasıl işliyor?</h3>
<p>Kartla (online) yapılan satışlarda Femoria satış fiyatının <strong>%${PCT}</strong>'ini hizmet bedeli olarak keser; kalanı sizin olur. Bunu ürünü eklerken <strong>Fiyat</strong> adımında hemen görürsünüz: fiyatı yazdığınız anda <em>satış fiyatı, komisyon ve kazancınız</em> altında çıkar.</p>
<div class="guide-example">
  <div><span>Satış fiyatı</span><strong>${tl(EX_PRICE)}</strong></div>
  <div><span>Femoria komisyonu (%${PCT})</span><strong>− ${tl(EX_FEE)}</strong></div>
  <div class="net"><span>Kazancınız</span><strong>${tl(EX_NET)}</strong></div>
</div>
<p>Yani ürününüzü ${tl(EX_PRICE)}'ye koyarsanız hesabınıza <strong>${tl(EX_NET)}</strong> geçer. Kendi kazancınızı bilerek fiyat belirleyin; isterseniz komisyonu fiyata ekleyebilirsiniz.</p>
<ul>
  <li><strong>Elden teslimde komisyon yoktur.</strong> Parayı alıcıdan elden alırsanız para sistemden geçmez, tamamı sizin kalır.</li>
  <li>Alıcının teklifini kabul ederseniz kazancınız teklif edilen tutardan hesaplanır.</li>
  <li>Ürünün kendi sayfasında da <strong>"Kartla satışta kazancınız …"</strong> satırı durur.</li>
</ul>

<h3 id="odeme-hesabi">Kartla satış için ne yapmalıyım?</h3>
<p>Alıcılardan kartla ödeme alabilmek için bir kez <strong>ödeme hesabınızı</strong> açarsınız: <strong>Profil → "Ödeme hesabım (online satış)"</strong>.</p>
<ul>
  <li>Adınızı, soyadınızı, cep telefonunuzu, adresinizi, <strong>kendi adınıza</strong> açılmış bir <strong>IBAN</strong>'ı ve T.C. kimlik numaranızı yazarsınız.</li>
  <li>T.C. kimlik numaranız ve tam IBAN'ınız Femoria'da saklanmaz; ödeme kuruluşu iyzico'ya iletilir. Ekranda yalnızca IBAN'ınızın son 4 hanesi görünür.</li>
  <li>Kayıt tamamlanınca <strong>"Online ödeme alabiliyorsunuz"</strong> yazar. Bundan sonra ürünlerinizde <strong>"Kartla güvenli ödeme"</strong> çıkar.</li>
</ul>
${go("#/odeme-hesabi", "Ödeme hesabımı aç")}

<h3>Sipariş gelince ne yaparım?</h3>
<ol>
  <li>Yeni sipariş geldiğinde <strong>"Mesajlar"</strong> simgesinin üstünde bir sayı belirir; ödeme alındığı sohbette de yazar.</li>
  <li><strong>Profil → "Siparişlerim ve tekliflerim" → "Satışlarım"</strong> sayfasında alıcının adını ve (kargo ise) adresini görürsünüz.</li>
  <li><strong>Kargoyla gönderiyorsanız:</strong> ürünü kargoya verin, <strong>kargo firmasını seçip takip numarasını yazın</strong> ve <strong>"Kargoya verdim"</strong>e dokunun. <strong>Elden teslimse</strong> <strong>"Teslime hazır"</strong>a dokunun, alıcıyla buluşacağınız yeri mesajla konuşun.</li>
  <li><strong>Ödeme alındıktan sonra 5 gün</strong> içinde göndermezseniz sipariş iptal olur ve alıcıya iade edilir. Bir gün önce hatırlatma alırsınız.</li>
</ol>
<p>Alıcı <strong>"Teslim aldım"</strong> deyince ya da kargoya verdikten <strong>7 gün sonra</strong> (alıcı sorun bildirmediyse) ödeme size aktarılır. Alıcı bir sorun bildirirse ekibimiz bakar; çözülene kadar ödeme bekler. Önce alıcıyla sohbetten konuşmak çoğu zaman en hızlı çözümdür.</p>
${go("#/siparislerim?sekme=satislarim", "Satışlarıma bak")}

<h3>Paramı nereden görürüm?</h3>
<p><strong>Profil → "Kazancım ve ödemelerim"</strong> sayfasında şunları görürsünüz:</p>
<ul>
  <li><strong>Emanette bekleyen:</strong> Ödeme alındı, alıcı henüz teslim aldığını onaylamadı. Komisyon düşülmüş tahmini tutardır.</li>
  <li><strong>Hesabınıza aktarılan:</strong> Size geçen tutar.</li>
  <li><strong>Elden satışlar</strong> ve <strong>iade edilen</strong> tutarlar.</li>
  <li>Her siparişin altında durumu: "Ödendi · kargoya verin", "Hesabınıza aktarıldı", "İade edildi" gibi.</li>
</ul>
<p>Tutarlar tahminidir; kesin tutar ödeme kuruluşunun kaydındadır. Paranın bankanıza geçme süresi bankanıza da bağlıdır.</p>
${go("#/kazanclarim", "Kazancıma bak")}

<h3>Teklifleri nasıl yanıtlarım?</h3>
<p>Alıcılar fiyatınız için teklif verebilir. <strong>"Siparişlerim ve tekliflerim" → "Teklifler"</strong> sayfasında <strong>"Kabul et"</strong>, <strong>"Reddet"</strong> ya da <strong>"Karşı teklif ver"</strong> diyebilirsiniz. Kabul etmek zorunda değilsiniz.</p>

<h3>Mağazam</h3>
<p>Her satıcının bir <strong>mağaza sayfası</strong> vardır: kısa tanıtım yazınız, puanınız, alıcı yorumları, takipçileriniz ve ürünleriniz. <strong>Ayarlar → "Mağazam"</strong> bölümünde kendinizi birkaç kelimeyle anlatın; Ayşe Abla güzel bir tanıtım yazısına çevirir. Alıcılar sizi <strong>"Takip et"</strong> derse yeni ürünleriniz onların ana sayfasında çıkar.</p>
${go("#/ayarlar?bolum=magaza", "Mağazamı düzenle")}
</section>

<section id="mesajlasmak">
${head("shield-check", "Güvenlik ve mesajlaşma")}
<p>Femoria'da mesajlaşmak, telefonunuzdaki mesajlaşma uygulamaları kadar kolaydır.</p>
<h3>Alıcıysanız</h3>
<ol>
  <li>Ürünün sayfasında <strong>"Satıcıya yaz"</strong>a dokunun.</li>
  <li>Ekranın altında hazır cümleler çıkar: <strong>"Hâlâ var mı?"</strong>, <strong>"Elden teslim olur mu?"</strong>, <strong>"Fiyatta pazarlık var mı?"</strong> Birine dokunmanız yeterli.</li>
  <li>Yazmak yerine mikrofona dokunup sesinizi de gönderebilirsiniz.</li>
</ol>
<h3>Satıcıysanız</h3>
<ol>
  <li><strong>"Mesajlar"</strong> simgesinin üstündeki sayı, okumadığınız sohbetlerin sayısıdır. Dokunun.</li>
  <li>Konuşmanın en üstünde hangi ürün için yazıldığı görünür.</li>
  <li>Hazır cevaplardan birini seçebilirsiniz: <strong>"Evet, hazır"</strong>, <strong>"2 günde hazırlarım"</strong>, <strong>"Kargoya verdim"</strong>.</li>
  <li>Elden satışta alıcıyla anlaştığınızda <strong>"Anlaştık"</strong>a dokunun; adet, fiyat ve teslim günü tek bir kartta yazılır.</li>
</ol>
<h3>Kendinizi korumak için</h3>
<ul>
  <li><strong>Ödemeyi Femoria içinde yapın.</strong> "Kapora gönder", "IBAN'a at" diyenlere uymayın; kartla ödemede paranız emanette korunur.</li>
  <li>Ev adresinizi, banka bilgilerinizi ya da şifrelerinizi mesajda yazmayın. Yazarsanız Femoria size nazikçe hatırlatır.</li>
  <li>Elden teslimde kalabalık bir yerde buluşun: market önü, muhtarlık, cami avlusu gibi.</li>
  <li>Sizi rahatsız eden biri olursa sohbetin sağ üstündeki <strong>kalkan</strong> işaretine dokunun. <strong>"Engelle"</strong> derseniz bu kişi size bir daha yazamaz; açıklama yapmak zorunda değilsiniz.</li>
</ul>
</section>

<section id="sss">
${head("book", "Sık sorulan sorular")}
<details><summary>Param satıcıya ne zaman geçer?</summary><p>Siz <strong>"Teslim aldım"</strong> dediğinizde. Demezseniz ve sorun bildirmezseniz kargoya verildikten 7 gün sonra kendiliğinden. O zamana kadar paranız emanette bekler.</p></details>
<details><summary>Ürün hiç gelmezse ne olur?</summary><p>Satıcı ödeme alındıktan sonra 5 gün içinde kargoya vermezse sipariş iptal olur, paranız iade edilir. Kargoya verildi ama ürün gelmediyse <strong>"Sorun bildir"</strong>e dokunun; sorun çözülene kadar ödeme satıcıya aktarılmaz.</p></details>
<details><summary>Ürün tarif edilenden farklı çıkarsa?</summary><p>Teslim aldım demeden önce <strong>"Sorun bildir"</strong>e dokunun, sebebi seçin. Satıcıyla sohbetten de konuşun. Ekibimiz durumu inceler.</p></details>
<details><summary>Komisyon ne kadar? Alıcıdan da kesilir mi?</summary><p>Yalnızca kartla yapılan satışlarda ve yalnızca satıcıdan, satış fiyatının %${PCT}'i kesilir. Alıcı ürünün gördüğü fiyatı öder; ek bir ücret ödemez. Elden satışta komisyon yoktur.</p></details>
<details><summary>Üyelik ya da ürün eklemek ücretli mi?</summary><p>Hayır. Üye olmak ve ürün koymak ücretsizdir. Yalnızca kartla gerçekleşen satışlardan komisyon kesilir.</p></details>
<details><summary>Fiyatı ya da ürünü sonradan değiştirebilir miyim?</summary><p>Evet. Ürünün sayfasında <strong>"Ürünü düzenle"</strong>ye dokunun.</p></details>
<details><summary>Hesabımı nasıl silerim ya da çıkış yaparım?</summary><p><strong>Ayarlar</strong> sayfasındaki <strong>"Hesap"</strong> bölümünde <strong>"Çıkış yap"</strong> ve <strong>"Hesabımı ve verilerimi sil"</strong> var. Silme geri alınamaz.</p></details>
<details><summary>Kişisel verilerim nasıl korunuyor?</summary><p>Konumunuz hep kaydırılarak saklanır, ev adresiniz kimseyle paylaşılmaz. Ayrıntılar için <a href="#/aydinlatma">Aydınlatma metni</a>ne bakın.</p></details>
</section>

<h2>Unutmayın</h2>
<p>Her büyük iş küçük bir adımla başlar. İlk ürününüzü bugün çekin; gerisini birlikte hallederiz. Takıldığınız her an Ayşe Abla burada.</p>
`;

const NAV = [
  ["katilmak", "user", "Başlangıç"],
  ["alisveris", "bag", "Alışveriş yapıyorum"],
  ["satmak", "camera", "Satış yapıyorum"],
  ["mesajlasmak", "shield-check", "Güvenlik"],
  ["sss", "book", "Sık sorulanlar"],
];

// Okunur tipografi: ~60 karakterlik satır, 16px yazı, rahat satır aralığı (eski .guide biçimlerinin üstüne)
const ARTICLE = "guide mx-auto lg:mx-0 lg:max-w-[68ch] text-base leading-7 text-ink [&_h2]:leading-tight [&_h3]:mb-1.5 [&_h3]:mt-7 [&_h3]:text-[1.1rem] [&_h3]:font-bold [&_h3]:leading-snug [&_h3]:text-wine [&_li]:leading-7 [&_p]:my-3 [&_a:not(.btn)]:font-semibold [&_a:not(.btn)]:text-wine [&_a:not(.btn)]:underline [&_details]:rounded-xl [&_details]:overflow-hidden [&_section]:mt-8 [&_section]:border-t [&_section]:border-line [&_section]:pt-2 [&_.tip]:rounded-2xl";

// Satmak isteyenler için yazılar: ana sayfadaki bant buraya taşındı
const PICKS = ["el-isi-urun-fiyati-nasil-hesaplanir", "evde-urun-fotografi-nasil-cekilir", "evde-el-isi-satmaya-nereden-baslanir"];
function articlesSection() {
  const picks = PICKS.map(bySlug).filter(Boolean);
  if (!picks.length) return null;
  return h("section", { class: "tw-scope mx-auto my-5 max-w-[60ch] lg:mx-0 lg:max-w-none", "aria-labelledby": "rehber-yazilar" },
    h("div", { class: "mb-3 flex items-end justify-between gap-3" },
      h("div", { class: "min-w-0" },
        h("h2", { id: "rehber-yazilar", class: "font-display text-xl font-semibold text-ink" }, "Yazılar ve ipuçları"),
        h("p", { class: "mt-1 text-sm text-muted" }, "Fiyat, fotoğraf ve güvenli satış üzerine kısa yazılar")),
      h("a", { href: "#/yazilar", class: "inline-flex min-h-[44px] shrink-0 items-center gap-0.5 whitespace-nowrap text-sm font-semibold text-wine hover:underline" }, "Tüm yazılar", icon("chevron-right", 16))),
    h("div", { class: "grid grid-cols-1 gap-3 md:grid-cols-2" }, picks.map((a) => articleCard(a))),
    h("a", { href: "#/fiyat-hesaplayici", class: "mt-2 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-wine" }, "Fiyat hesaplayıcıyı dene", icon("chevron-right", 16)));
}

export default async function render(root) {
  track("guide_opened");
  const article = h("article", { class: ARTICLE, html: GUIDE });
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  root.append(docLayout(root, article, {
    head: [
      pageTitle("Femoria'yı Nasıl Kullanırım?", { back: true }),
      h("p", { class: "lead" }, "Katılmayı, alışveriş yapmayı, satmayı ve kendinizi korumayı anlatıyoruz. Size uyan bölüme dokunun."),
      h("nav", { class: "guide-nav no-scrollbar mx-auto flex max-w-[60ch] flex-nowrap gap-2 overflow-x-auto pb-1 lg:hidden", "aria-label": "Rehber bölümleri" },
        NAV.map(([id, ico, label]) => h("button", { type: "button", class: "guide-chip shrink-0 whitespace-nowrap", onclick: () => jump(id) }, ...withIcon(ico, label)))),
      canSpeak ? h("button", { class: "btn btn-secondary my-3", onclick: () => speak(article.innerText, { force: true }) }, withIcon("volume", "Sesli dinle")) : null,
      articlesSection(),
    ],
    tail: [h("div", { class: "mt-8 grid max-w-[60ch] gap-3 md:grid-cols-2" },
      h("a", { class: "btn btn-primary btn-xl", href: "#/sat" }, withIcon("camera", "İlk ürünümü koyayım")),
      h("a", { class: "btn btn-secondary btn-xl", href: "#/urunler" }, withIcon("bag", "Ürünlere göz atayım")))],
  }));

  const anchor = location.hash.split("#")[2];
  if (anchor) setTimeout(() => jump(anchor), 100);

  const openedAt = Date.now();
  return () => {
    stopSpeaking();
    if (Date.now() - openedAt > 20000) assistantEvent("guide_read");
  };
}
