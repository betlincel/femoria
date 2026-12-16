# Femoria

**Yapay zeka destekli, konum odaklı kadın üretici pazaryeri.**

> Evde üretim yapan bir kadın, hiç yardım almadan, telefonuyla 3 dakikada ilk ürününü satışa çıkarabilmeli.

Bu depo, *Femoria — Proje ve Ürün Taslağı* belgesinin (TÜBİTAK 2209-B) çalışan prototipidir:
mobil öncelikli web uygulaması + Supabase altyapısı + "Ayşe Abla" yapay zeka asistanı.

## İçindekiler

| Taslak bölümü | Nerede |
|---|---|
| 1.1 Tasarım ilkeleri (56 px düğme, 18 px yazı, ikon+yazı, tek sütun) | `css/styles.css` |
| 1.2 Ana ekranlar: Vitrin, Sat, Ürünler, Mesajlar, Profil | `js/views/*.js` |
| 1.3 İlk ürünü 3 adımda satışa çıkarma | `js/views/sat.js` |
| 1.4 Sohbet: hazır mesajlar, sesli mesaj, sipariş kartı, IBAN kalkanı, gece sessizliği, şikayet/engelle | `js/views/sohbet.js`, `supabase/migrations/…_functions.sql` |
| 1.5 Ölçülecek olaylar | `events` tablosu, `track()` çağrıları |
| 2 Rehber kitapçığı | `js/views/rehber.js` |
| 3 Ayşe Abla (persona, proaktif yardım, geri bildirim) | `js/assistant.js`, `supabase/functions/ayse-abla/` |
| 4 Yaratıcı dokunuşlar (Sesle Vitrin, rozetler, Mahallende Aranıyor, Güven Kalkanı, KVKK) | dağınık — bkz. [docs/mimari.md](docs/mimari.md) |

## Teknoloji

- **Ön yüz:** HTML5, CSS3, Vanilla JavaScript (ES modülleri) — derleme adımı yok.
- **Arka uç:** [Supabase](https://supabase.com) — PostgreSQL, e-posta + şifreyle giriş, dosya depolama, canlı mesajlaşma (Realtime), Edge Functions.
- **Ödeme:** iyzico Pazaryeri (emanet; `odeme`, `odeme-sonuc` Edge Function'ları). Kart bilgisi siteye gelmez.
- **Yapay zeka:** Google Gemini API (sohbet, ürün tarifi, sesli mesajı yazıya çevirme, sesli okuma); OpenAI isteğe bağlı yedek. Anahtarlar yalnızca Edge Function'da durur.
- **Harita:** OpenStreetMap + Leaflet (ücretsiz, anahtarsız).
- **Ses:** Tarayıcının kendi konuşma tanıma (tr-TR) ve sesli okuma özellikleri.

Formdaki üç tutarsızlığın nasıl çözüldüğü [docs/mimari.md](docs/mimari.md) içinde.

## Proje yapısı

```
index.html                  Uygulama kabuğu (üst çubuk, 4 sekmeli alt menü, Ayşe Abla balonu)
css/styles.css              Tasarım sistemi
js/
  config.js                 ← Supabase adresi ve anon anahtarı buraya
  supabase.js               İstemci
  store.js                  Oturum, profil, konum, ayarlar
  api.js                    Tüm veri çağrıları
  router.js, app.js         Yönlendirme ve başlatma
  assistant.js              Ayşe Abla
  components.js             Ürün kartı, kategori kutucukları, konum seçici
  views/                    Ekranlar
supabase/
  config.toml               Yerel geliştirme ayarları
  migrations/               Şema, fonksiyonlar, RLS, depolama
  seed.sql                  Kategoriler, rozetler, Trabzon pilot mahalleleri
  functions/ayse-abla/      Yapay zeka Edge Function'ı
```

## Kurulum

### 1. Supabase projesini oluşturun

1. [supabase.com](https://supabase.com) üzerinde yeni bir proje açın (bölge: Frankfurt `eu-central-1`, Türkiye'ye en yakın).
2. [Supabase CLI](https://supabase.com/docs/guides/cli)'yi kurun ve projeye bağlanın:

```bash
supabase login
```

```bash
supabase link --project-ref <PROJE-REF>
```

3. Veritabanını kurun (tablolar, RLS kuralları, depolama kovaları):

```bash
supabase db push
```

4. Başlangıç verilerini yükleyin: Dashboard → SQL Editor'de `supabase/seed.sql` içeriğini çalıştırın.

### 2. E-posta + şifre ile girişi ayarlayın

Dashboard → **Authentication → Sign In / Providers → Email**:

- **Email** sağlayıcısı açık olsun (varsayılan olarak açıktır).
- **Confirm email** açık olsun. Kullanıcı e-postasındaki bağlantıya tıklayınca hesabı açılır ve "e-postası doğrulanmış" sayılır (güvenilir alıcı ve "Doğrulanmış Komşu" rozeti bunu kullanır).
- **Minimum password length**: `8` (uygulama da 8 karakter ister).
- **Phone** sağlayıcısına artık gerek yok; kapalı kalabilir.

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: sitenin adresi (yerelde `http://localhost:5173`, yayında Vercel/Netlify adresiniz).
- **Redirect URLs**: aynı adresleri ekleyin. Onay ve "şifremi unuttum" bağlantıları buraya döner; listede olmayan adrese yönlendirme yapılmaz.

**E-posta gönderimi:** Supabase'in hazır e-posta servisi yalnızca deneme içindir ve saatte birkaç e-postayla sınırlıdır. Yayına çıkmadan önce **Authentication → Emails → SMTP Settings** bölümüne kendi SMTP sağlayıcınızı (ör. Resend, Brevo, Amazon SES) girin. Aynı sayfadaki şablonlardan onay ve şifre yenileme e-postalarını Türkçeleştirebilirsiniz.

**Üye olurken hata alırsanız:** formun altındaki kutuda "Teknik ayrıntı" yazar. Daha fazla ayrıntı için Dashboard → **Logs → Auth** bölümüne bakın.

| Teknik ayrıntı | Neden | Çözüm |
|---|---|---|
| `email_address_not_authorized` | Supabase'in hazır e-posta servisi yalnızca proje ekibindeki adreslere gönderir | Kendi SMTP sağlayıcınızı girin (**Authentication → Emails → SMTP Settings**). Yalnızca denemek için **Confirm email**'i geçici olarak kapatabilirsiniz |
| `over_email_send_rate_limit` | Hazır servis saatte yalnızca birkaç e-posta gönderir | Bekleyin ya da kendi SMTP sağlayıcınızı girin |
| `Error sending confirmation email` | SMTP bilgileri hatalı | SMTP ayarlarını (sunucu, port, kullanıcı, şifre, gönderen adresi) kontrol edin |
| `Database error saving new user` | Yeni kullanıcı profili oluşturulamadı | Tüm migration'ların sırayla uygulandığını kontrol edin (`supabase db push`) |
| `signup_disabled` | Yeni üyelik kapalı | **Authentication → Sign In / Providers**'da "Allow new users to sign up"ı açın |

### 3. Ayşe Abla'yı (yapay zeka) yayınlayın

Ayşe Abla Google Gemini ile çalışır. [Google AI Studio](https://aistudio.google.com/apikey)'dan bir API anahtarı alın ve gizli değer olarak kaydedin:

```bash
supabase secrets set GEMINI_API_KEY=...
```

```bash
supabase functions deploy ayse-abla
```

İsteğe bağlı ayarlar (varsayılanlar parantez içinde): `GEMINI_MODEL` (`gemini-3.8-flash`), `GEMINI_TTS_MODEL` (`gemini-3.8-flash-tts`), `GEMINI_TTS_VOICE` (`Sulafat`; sıcak bir kadın sesi, alternatifler `Kore`, `Aoede`, `Achernar`), `GEMINI_THINKING_LEVEL` (boş). Model adları zamanla değişir; güncel adları AI Studio'daki model listesinden kontrol edin.

Ayşe Abla'nın sesli okuması da bu fonksiyonla yapılır; her cihazda aynı kadın sesi duyulur. Sunucu sesi alınamazsa tarayıcının Türkçe sesi kullanılır (kadın sesleri tercih edilir; yalnız erkek sesi varsa ses inceltilir).

**OpenAI (isteğe bağlı yedek):** `GEMINI_API_KEY` yoksa fonksiyon eskisi gibi `OPENAI_API_KEY` ile çalışır. İkisi de tanımlıysa Gemini kullanılır; OpenAI yalnızca bir sesli mesaj Gemini'de yazıya dökülemezse devreye girer.

Anahtar tanımlı değilse uygulama çalışmaya devam eder: Ayşe Abla kurallı cevaplara, "Sesle Vitrin" de basit anahtar kelime eşleştirmeye geçer.

### 4. Ön yüzü bağlayın

`js/config.js` dosyasına Dashboard → **Project Settings → API** sayfasındaki değerleri yazın:

```js
export const SUPABASE_URL = "https://<PROJE-REF>.supabase.co";
export const SUPABASE_ANON_KEY = "<anon public key>";
```

> `anon` anahtarı tarayıcı için tasarlanmıştır; veriyi RLS kuralları korur. `service_role` anahtarını asla ön yüze koymayın.

Dashboard → **Authentication → URL Configuration** altında **Site URL**'yi yayın adresinize ayarlayın.

### 5. Çalıştırın

```bash
npm run dev
```

Tarayıcıda `http://localhost:5173` açılır. Telefonda denemek için kamera ve mikrofon HTTPS ister; yayın ortamında (Vercel/Netlify) bu kendiliğinden sağlanır.

**Değişiklikler görünmüyorsa:** önce kodun güncel olduğundan emin olun (`git checkout main` ve `git pull`), sunucuyu durdurup yeniden başlatın, sonra tarayıcıda sayfayı önbelleği atlayarak yenileyin (Windows/Linux: `Ctrl + Shift + R`, Mac: `Cmd + Shift + R`). `serve.json` dosyası tarayıcıya her açılışta güncel dosyayı kontrol etmesini söyler; yayında aynı işi `vercel.json` (Vercel) ve `_headers` (Netlify / Cloudflare Pages) yapar.

### Yerel Supabase ile (isteğe bağlı, Docker gerekir)

```bash
npm run db:start
```

Çıktıdaki `API URL` ve `anon key` değerlerini `js/config.js`'e yazın. Yerelde gönderilen onay ve şifre yenileme e-postaları gerçek adrese gitmez; `http://127.0.0.1:54324` adresindeki test gelen kutusunda (Inbucket) görünür. Yapay zekayı yerelde denemek için `supabase/.env.example` dosyasını `supabase/.env` olarak kopyalayıp `npm run functions:serve` çalıştırın.

## Online ödeme (iyzico Pazaryeri)

Femoria, Dolap/Gardrops'taki gibi **emanet** modeliyle çalışır: alıcı kartla öder, para iyzico'da bekler; alıcı ürünü teslim aldığını onaylayınca hizmet bedeli düşülerek satıcının IBAN'ına geçer. Kargodan önce iptalde para iade edilir.

1. **Test (sandbox) hesabı:** [sandbox-merchant.iyzipay.com](https://sandbox-merchant.iyzipay.com) adresinden üye olun; *Ayarlar → Firma Ayarları*'ndan **API anahtarı** ve **güvenlik anahtarını** alın. Pazaryeri özelliği sandbox hesabında açık değilse iyzico destekten açılmasını isteyin.
2. **Veritabanı:** SQL Editor'de `supabase/migrations/20261114000015_commerce.sql` dosyasını çalıştırın.
3. **Gizli değerler:**
   ```bash
   supabase secrets set IYZICO_API_KEY=sandbox-... IYZICO_SECRET_KEY=sandbox-... IYZICO_BASE_URL=https://sandbox-api.iyzipay.com PLATFORM_COMMISSION=0.10 SITE_URL=https://alanadiniz.com
   ```
   `PLATFORM_COMMISSION`: Femoria'nın her satıştan aldığı pay (0.10 = %10). `SITE_URL`: ödeme sonrası dönülecek site adresi (yedek; normalde ödemeyi başlatan sayfanın adresi kullanılır).
4. **Fonksiyonlar:**
   ```bash
   supabase functions deploy odeme
   supabase functions deploy odeme-sonuc --no-verify-jwt
   supabase functions deploy ayse-abla
   ```
5. **Deneme:** Bir hesapla *Ayarlar → Ödeme hesabım*'dan satıcı bilgilerini girin (sandbox'ta test T.C. no ve IBAN kullanılabilir), ürün ekleyin; başka bir hesapla sepete ekleyip ödeyin. Ödemede iyzico'nun **test kartlarından** birini kullanın (listesi iyzico belgelerinde "Test Kartları" başlığında; gerçek kartla sandbox'ta ödeme yapılmaz).
6. **Canlıya geçiş:** Şirket kuruluşu ve iyzico Pazaryeri sözleşmesi tamamlanınca canlı anahtarları girip `IYZICO_BASE_URL=https://api.iyzipay.com` yapmanız yeterli; kod değişmez. Tam liste: `docs/canliya-gecis-kontrol-listesi.md`.

Akış: Sepet → *Ödemeye geç* (`#/odeme`, adres) → iyzico ödeme sayfası → `odeme-sonuc` sonucu iyzico'dan yeniden sorgular → *Siparişlerim*. Satıcı kargo firması ve takip numarasını girer; alıcı *Teslim aldım* deyince `odeme` fonksiyonu iyzico'ya onay gönderir ve para satıcıya geçer. Online ödeme hesabı olmayan satıcıların ürünleri için eski "sipariş kartı + teslimde ödeme" yolu sürer.

## Zamanlayıcı: e-posta bildirimleri, otomatik onay, kargo süresi, stok

`zamanlayici` Edge Function'ı pg_cron ile 5 dakikada bir çalışır:

- **E-posta bildirimleri** ([Resend](https://resend.com) ile): yeni sipariş, kargoya verildi, ödeme onaylandı, iptal/iade, sorun bildirimi, teklifler ve yeni mesaj (sohbet başına 30 dakikada en fazla bir). Ayarlar'da "E-posta bildirimleri"ni kapatan kullanıcıya gönderilmez.
- **Kargo süresi:** ödeme alındıktan `SHIP_DAYS` (5) gün içinde kargoya verilmeyen sipariş iptal edilir, ödeme iade edilir, stok geri eklenir; bir gün önce satıcıya hatırlatma gider.
- **Otomatik onay:** kargoya verildikten `CONFIRM_DAYS` (7) gün sonra, alıcı "Sorun bildir" demediyse ödeme satıcıya aktarılır; iki gün önce alıcıya hatırlatma gider. Açık sorun bildiriminde onay yapılmaz; sorun `ADMIN_EMAIL` adresine de bildirilir.
- **Yarım kalan ödemeler:** iyzico sayfasında bırakılan ödemeler 45 dakika sonra iyzico'dan sorgulanır; ödenmediyse ayrılan stok geri eklenir.

Kurulum:

1. SQL Editor'de `supabase/migrations/20261115000016_stock_disputes_notifications.sql` dosyasını çalıştırın.
2. Resend'e üye olun, API anahtarı alın. Kendi alan adınızı doğrulayana kadar Resend yalnızca hesabınızın e-posta adresine gönderir.
3. Gizli değerler:
   ```bash
   supabase secrets set ZAMANLAYICI_SECRET=<uzun-rastgele-değer> RESEND_API_KEY=re_... MAIL_FROM="Femoria <bildirim@alanadiniz.com>" ADMIN_EMAIL=<yönetici e-postası> SITE_URL=https://alanadiniz.com SHIP_DAYS=5 CONFIRM_DAYS=7
   ```
4. Yayınlayın: `supabase functions deploy zamanlayici --no-verify-jwt` (ve güncellenen `odeme`, `odeme-sonuc`).
5. `supabase/cron/zamanlayici-schedule.sql` dosyasındaki `<...>` alanlarını doldurup SQL Editor'de bir kez çalıştırın.

Stok: her üründe "Kaç adet var?" (varsayılan 1). Online ödeme başlarken stok ayrılır; aynı son ürün iki kişiye satılamaz. Stok biterse ürün kendiliğinden "Satıldı" olur; ödeme başarısız olur ya da sipariş iptal edilirse stok geri eklenir. Satıcı ürününü "Ürünü düzenle" ile değiştirebilir.

## Kategoriler, filtre ve sıralama

**Kategoriler** iki kademelidir: 11 ana kategori (Yemek, Örgü, Takı, Ev süsü, Kurutmalık, Giyim, Bebek & Çocuk, Doğal Bakım, Hediyelik, Bahçe, Diğer) ve evde yapılan ürünlere göre 55 alt kategori (örn. Yemek → Reçel & Marmelat, Salça & Sos, Turşu & Zeytin; Örgü → Bebek Örgüleri, Örgü Çanta & File, Amigurumi). Ürün, alt kategoriye ya da (alt tür seçilmediyse) ana kategoriye bağlanır; ana kategori seçilince alt türleri de listelenir.

- **Tek kaynak:** `js/categories-data.js`. Kategori eklemek / adını değiştirmek için bu dosyayı düzenleyin, sonra `node scripts/build-categories.mjs` çalıştırın; veritabanı SQL'ini (`supabase/migrations/20261116000017_categories.sql`), `seed.sql` bloğunu ve Ayşe Abla'nın listesini (`supabase/functions/_shared/categories.ts`) o üretir. `npm run check` bu dosyaların güncel olup olmadığını denetler. Üretilen SQL'i SQL Editor'de çalıştırıp `ayse-abla` fonksiyonunu yeniden yayınlayın.
- Yapay zeka kapalıyken "sesle anlat" alt türü kelimelerden bulur (`words` listeleri).

**Ürünler sayfası** açılır kapanır bölümlerden oluşur: Kategori (onay kutulu ağaç, çoklu seçim), Konum, Fiyat (hazır aralıklar + en az/en çok), Teslimat (kargo/elden) ve Satıcı (güvenli ödeme, doğrulanmış satıcı, puan 4+). Seçilen filtreler etiket olarak listelenir ve adres çubuğuna yazılır. **Sıralama:** önerilen (satış > beğeni > yorum), en düşük / en yüksek fiyat, en yeniler, en çok satan, en favoriler, en çok değerlendirilen.

Satış/yorum/beğeni sayaçları ve satıcı süzgeçleri için SQL Editor'de `supabase/migrations/20261117000018_ranking_listing.sql` dosyasını çalıştırın (`product_listing` görünümü). Çalıştırılmadıysa site eski haliyle çalışır: yalnız "en yeniler / fiyat" sıralamaları görünür, Satıcı bölümü çıkmaz.

## Kaldırılan ürünler ve gece temizliği

"Vitrinden kaldır" denince ürün, fotoğrafları ve konumu hemen veritabanından silinir; geri alınamaz. Ürünle ilgili sohbetler ve sipariş kartları silinmez, sohbette ürünün adı ve fiyatı görünmeye devam eder. Her gece çalışan `purge-removed-photos` Edge Function'ı, silinirken kalmış olabilecek sahipsiz fotoğrafları ve sohbeti silinmiş sesli mesajları temizler.

Kurulum (bir kez):

1. Dashboard → **Database → Extensions**: `pg_cron` ve `pg_net`'i açın.
2. Gizli değeri tanımlayın (uzun, rastgele bir değer seçin):

```bash
supabase secrets set PURGE_CRON_SECRET=uzun-rastgele-bir-deger
```

3. Fonksiyonu yayınlayın:

```bash
supabase functions deploy purge-removed-photos --no-verify-jwt
```

4. `supabase/cron/purge-schedule.sql` dosyasındaki proje adresini ve gizli değeri doldurup SQL Editor'de çalıştırın (bu dosya migration değildir; depoya gizli değer yazmayın).

Elle denemek için:

```bash
curl -X POST https://<PROJE-REF>.supabase.co/functions/v1/purge-removed-photos -H "x-cron-secret: <PURGE_CRON_SECRET>"
```

## Konum verisi

Listeden konum seçimi için Türkiye'nin 81 ili, 973 ilçesi ve ~73 bin mahalle/köyü `assets/tr/` klasöründedir (kaynaklar ve lisanslar: `assets/tr/KAYNAK.md`). Veriyi güncellemek için:

```bash
npm pack turkey-neighbourhoods memleketim-tr-cities
```

Paketleri açtıktan sonra:

```bash
node scripts/build-tr-locations.mjs <turkey-neighbourhoods/package> <memleketim-tr-cities/package>
```

## Aydınlatma metni (KVKK)

Metin `js/kvkk.js` dosyasındadır. Yayına çıkmadan önce:

- `KVKK_CONTACT` alanına başvurular için bir iletişim e-posta adresi yazın.
- Metni bir hukukçuya kontrol ettirin.
- Metni her değiştirdiğinizde `KVKK_VERSION`'ı güncelleyin (ör. tarih); kullanıcının hangi sürümü onayladığı kaydedilir. Metni bir kez onaylayan kullanıcıya yeniden sorulmaz; yalnızca hiç onaylamamış (eski) hesaplara bir kez gösterilir.

## Yayınlama

Ön yüz tamamen statik dosyalardan oluşur; PHP sunucusu gerekmez. Depoyu **Vercel**, **Netlify**, **Cloudflare Pages** veya **GitHub Pages**'e bağlamanız yeterli (derleme komutu yok, çıktı klasörü: kök dizin).

## Başarı ölçütleri nasıl izlenir?

Tüm olaylar `public.events` tablosuna düşer. Örnek sorgular (SQL Editor):

```sql
-- Ürün yüklemeye başlayıp bitirenlerin oranı ve ortalama süre
select
  count(*) filter (where name = 'listing_published')::float
    / nullif(count(*) filter (where name = 'listing_started'), 0) as tamamlama_orani,
  avg((props->>'seconds')::int) filter (where name = 'listing_published') as ort_saniye,
  avg(((props->>'seconds')::int < 300)::int) filter (where name = 'listing_published') as bes_dk_alti_orani
from events where created_at > now() - interval '30 days';

-- Asistanla en az bir kez konuşan / rehberi açan kullanıcı oranı (hedef ≥ %50)
select
  count(distinct session_id) filter (where name = 'assistant_message')::float / count(distinct session_id) as asistan,
  count(distinct session_id) filter (where name = 'guide_opened')::float / count(distinct session_id) as rehber
from events where created_at > now() - interval '30 days';

-- İlk mesajdan "Anlaştık"a geçen sohbet oranı
select count(distinct o.conversation_id)::float / nullif((select count(*) from conversations), 0)
from orders o where o.status in ('anlasildi', 'teslim_edildi');
```

## Lisans

Henüz belirlenmedi.

## Yönetici paneli ve kazanç ekranı

`supabase/migrations/20261118000019_admin_earnings.sql` dosyasını SQL Editor'de (Database modu) çalıştırın.
Kendinizi yönetici yapmak için (e-postanızı yazın), aynı yerde:

```sql
insert into public.admins (user_id) select id from auth.users where email = 'siz@ornek.com';
```

Profil sayfasında **Yönetim paneli** bağlantısı çıkar (`#/yonetim`): özet, sorun bildirimleri (kapatınca iki tarafa bildirim gider),
şikayetler, ürün kaldırma ve siparişler. İade ve ödeme aktarımı iyzico panelinden yapılır. Her yönetici işlevi
yetkiyi sunucuda yeniden denetler. Satıcılar için `#/kazanc` ekranı: emanette bekleyen, aktarılan, iade edilen tutarlar.
`js/config.js` içindeki `COMMISSION_RATE`, Edge Function'daki `PLATFORM_COMMISSION` ile aynı olmalıdır.

## Ürün fotoğrafında yapay zeka (arka plan kaldır / değiştir)

Satış formunda her fotoğrafın üstündeki **"Arka plan"** düğmesi bir pencere açar: arka planı kaldırma (beyaz zemin) ya da hazır / kendi tarifiyle değiştirme. Sonuç önce satıcıya gösterilir; beğenirse kullanır, istemezse orijinale döner.

- **Zorunlu bildirim:** Düzenlenmiş fotoğraf olan her ilanın açıklamasının sonuna `Not: Bu ürünün görselleri yapay zeka ile düzenlenmiştir.` notu kaydederken **otomatik** eklenir (formda satıcıya gösterilmez, silemez; orijinale dönülürse kalkar). Ürün sayfasında görselin üstünde de etiket çıkar. Metin ve mantık `js/ai-images.js` içindedir.
- **Sunucu:** `ayse-abla` fonksiyonunun `image_edit` modu Gemini görsel modelini çağırır. Yalnız giriş yapmış kullanıcı kullanabilir; kullanıcı başına 24 saatte `AI_IMAGE_DAILY_LIMIT` (varsayılan 20) başarılı düzenleme yapılabilir. Komut, ürünün kendisine dokunulmamasını ister (renk, şekil, yazı değişmez).
- **Kurulum:**
  1. SQL Editor'de `supabase/migrations/20261120000021_ai_image_usage.sql` dosyasını çalıştırın.
  2. İsterseniz gizli değerleri ayarlayın (`GEMINI_IMAGE_MODEL`: AI Studio'da görsel düzenleyebilen güncel model; varsayılan `gemini-2.5-flash-image`):
     ```bash
     npx supabase secrets set GEMINI_IMAGE_MODEL=gemini-2.5-flash-image AI_IMAGE_DAILY_LIMIT=20 --remote=<proje-kodu>
     ```
  3. `npx supabase functions deploy ayse-abla --remote=<proje-kodu>`
- Yapay zeka sonuçları her zaman ürüne sadık olmayabilir; satıcıya "sonucu kontrol edin" uyarısı gösterilir ve kullanım koşullarına eklenmiştir.

## Arayüz (Stitch tasarımı) ve CSS derleme

Tasarım Google Stitch / AI Studio'dan (Tailwind CSS) sayfa sayfa bu düz JavaScript siteye taşınıyor. Taşınan parçalar Tailwind sınıflarıyla yazılır, eski sayfalar `css/styles.css` ile çalışmaya devam eder.

- `css/tw-input.css` kaynaktır; `css/styles.css` buna "legacy" katmanı olarak girer. **Derlenmiş çıktı `css/app.css` depoda durur** (`index.html` yalnız onu yükler).
- `css/styles.css`, `css/tw-input.css` ya da `js/` / `index.html` içindeki Tailwind sınıflarını değiştirince yeniden derleyin:
  ```bash
  npm install
  npm run build:css
  ```
- Taşınan sayfalar: başlık, alt bilgi, alt menü, ana sayfa, ürün kartı. Sırada: ürün listesi, ürün detayı, sepet, siparişler, satış formu, mesajlar, rehber, hesap sayfaları.
- Marka: renk `#6E1E39` (bordo), yazı tipleri Fraunces (başlık) ve Plus Jakarta Sans (metin). Logo dosyaları `assets/logo/`.
