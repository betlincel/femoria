# Güvenlik denetimi — 5. tur (Aralık 2026)

Kapsam: OWASP Top 10 + e-ticaret/ödeme odaklı, tüm depo (RLS, Edge Function'lar, istemci, başlıklar, bağımlılıklar).
Yöntem: kod incelemesi + **yerel PostgreSQL 16'da tüm migration'ların sırayla çalıştırılması** (Supabase `auth`/`storage` yer tutucularıyla) ve
yeni migration için yetkili/yetkisiz kullanıcı senaryo testleri; Edge Function'lar `deno check` ile tür denetiminden geçirildi; `npm audit` → 0 açık.
Önceki turlar (`docs/guvenlik-kontrol-listesi.md`, `20261121000022`, `20261122000023`) tekrar edilmedi, eksikleri arandı.

Özet: **0 Kritik · 3 Yüksek · 10 Orta · 16 Düşük/Bilgi.** Kritik (veri sızdıran RLS deliği, ödeme tutarı manipülasyonu, JWT atlatma) bulunmadı:
fiyat/komisyon sunucuda hesaplanıyor, iyzico sonucu kayıtlı token ile yeniden sorgulanıyor, tüm tablolarda RLS açık, istemcide `innerHTML` yalnız sabit SVG için kullanılıyor.

Durum: **Düzeltildi** (depoda) · **Kısmen** · **Açık** (kullanıcı eylemi / iş kararı gerekir).

## Yüksek

| # | Bulgu | Nerede | Sömürü senaryosu | Çözüm | Durum |
|---|-------|--------|------------------|-------|-------|
| Y1 | Yapay zeka maliyet kötüye kullanımı: oturumsuz çağrılarda hız sınırı `X-Forwarded-For` ilk değerine bağlıydı | `supabase/functions/ayse-abla/index.ts` `caller()` | Saldırgan her istekte başlığı değiştirip IP başına sınırı atlar; `chat`/`speak` (Gemini/OpenAI) faturası sınırsız büyür | IP için önce `cf-connecting-ip`; oturumsuz çağrılar için tüm kullanıcılara ortak üst sınır (`anon:all`: chat 60/dk-1200/sa, speak 120/dk-3000/sa, describe/bio 20/dk-300/sa); gövde boyutu artık gerçek metin uzunluğundan denetleniyor | Düzeltildi (`ayse-abla` yeniden yayınlanmalı) |
| Y2 | Ödeme hesabı (IBAN) sessizce değiştirilebiliyordu: e-posta onayı şartı, bildirim ve hız sınırı yoktu | `supabase/functions/odeme/index.ts` `payoutSetup` | Ele geçirilmiş/sahte oturum IBAN'ı kendi hesabına çevirir; sonraki "teslim onayı" ödemeleri saldırgana gider, sahibi haberdar olmaz | E-postası onaylı hesap şartı; her kurulum/güncellemede hesap sahibine bildirim (e-posta kuyruğu); 3/dk-10/sa hız sınırı | Kısmen (IBAN değişiminde yeniden şifre/OTP isteme yok → yol haritası; Supabase'te "reauthentication" açılabilir) |
| Y3 | Yarım kalan ödeme sonrası: ödeme kaydı "ödendi" işaretlenip siparişler işlenmeden çökerse para alınmış, sipariş "bekliyor" kalıyordu (ikinci çağrı erken dönüyordu) | `_shared/orders.ts` `finalizeCheckout`, `zamanlayici` | Zaman aşımı/çökme: alıcı parayı ödedi, satıcı sipariş görmez, stok ayrılı kalır | Siparişler koşullu (idempotent) güncellemeyle her çağrıda tamamlanır; zamanlayıcıya "yarım ödemeler" adımı (5 dk+ bekleyen siparişli ödenmiş sepetleri tamamlar) | Düzeltildi (`odeme-sonuc`, `zamanlayici`, `odeme` yeniden yayınlanmalı) |

## Orta

| # | Bulgu | Nerede | Senaryo | Çözüm | Durum |
|---|-------|--------|---------|-------|-------|
| O1 | `public_profiles` anonim kullanıcıya **tüm üyeleri** (alıcılar dahil: ad, biyografi, doğrulama durumu, kayıt tarihi) listeliyordu | migration `…0002/0010/0015`, görünüm | `GET /rest/v1/public_profiles?select=*` ile üye listesi toplu çekilir (KVKK / veri en aza indirme) | Görünüm yalnız kendisi, satıcılar, yorum yazan/alan, sohbet karşı tarafı ve takip edilenleri gösterir (yerelde sınandı) | Düzeltildi (`…0026`) |
| O2 | `products.voice_transcript`, `city/district/neighborhood` sınırsız; `photos[]`e dış adres / başka kullanıcının dosya yolu yazılabiliyordu; fiyat üst sınırı yok | `products` (grant insert/update) | 200 KB'lık ürün satırı kanıtlandı: herkese açık listede şişme, dış izleme pikseli, başkasının fotoğrafını kendi ilanına bağlama | `products_guard`: metin temizliği/uzunluk (2000/80), `photos` yalnız `<satıcı_id>/<dosya>` biçimi, fiyat ≤ 1.000.000 | Düzeltildi (`…0026`) |
| O3 | Bildirim e-postası (Femoria imzalı) **kullanıcının yazdığı mesaj metnini** taşıyordu | `messages_notify` (`…0016`) | Saldırgan "hesabınız askıda, şu bağlantıya girin" yazar; platform bunu resmi e-postayla iletir (oltalama); özel yazışma e-postaya da çıkar | E-posta artık yalnız "yeni mesajınız var" der | Düzeltildi (`…0026`) |
| O4 | Hesap silinince arama talepleri, geri bildirim ve ölçüm kayıtları (serbest metin) kalıyordu (FK `set null`) | `delete_my_account` | KVKK silme hakkı: telefon numarası yazılmış arama metni silinmiyor | İşlev bu kayıtları da siler | Düzeltildi (`…0026`) |
| O5 | Stok kilitleme: alıcı ödeme başlatıp bırakarak 45 dk boyunca ürünlerin stokunu tutabiliyordu | `odeme` `checkout` | Rakip satıcının ürünlerini art arda "ödeme başlat"la satılamaz hale getirme | Kullanıcı başına 6/dk-40/sa hız sınırı (+ mevcut 5 açık ödeme sınırı) | Kısmen (rezervasyon süresini kısaltmak / kimlik doğrulamalı alıcıya ürün başına sınır iş kararı) |
| O6 | `SITE_URL`/`ALLOWED_ORIGINS` tanımsızsa CORS `*`, ödeme dönüşü `return_url` herhangi bir https adresine izin veriyor | `_shared/cors.ts` | Yanlış yapılandırılmış dağıtımda açık yönlendirme / geniş CORS | Kod davranışı korundu (geriye uyum) | **Açık — kullanıcı:** `supabase secrets set SITE_URL=…` (kontrol listesinde zaten var; canlıda zorunlu) |
| O7 | Puan / satış sayacı şişirme (çok hesap veya 0 TL nakit sipariş kartı + teslim) | `propose_order`, `mark_order_delivered`, `reviews` | İki hesapla sahte "teslim edildi" siparişi → yorum + rozet + `sold_count` | Alıcı başına **ürün başına tek yorum** (tetikleyici + tekil dizin), günlük 10 yorum; satıcı kendi ürününü favorileyince sayaç artmaz; favori/takip/engel hız+toplam sınırı | Kısmen (çok hesaplı sahtecilik veritabanında kesin engellenemez; ödenmiş siparişlerde ağırlıklı puan / manuel inceleme önerilir) |
| O8 | Elden teslimde alıcı, ürünü teslim aldıktan sonra "kargoya verilmedi" diye siparişi iptal edip iade alabilir (satıcı "teslime hazır" demediyse) | `odeme` `cancel` | Elden teslim edilen ürünün parası geri alınır | — | **Açık (iş kuralı):** elden siparişte alıcı iptalini ödemeden 24 sa sonra satıcı onayına bağlamak / "teslime hazır"ı zorunlu kılmak önerilir |
| O9 | Hesap güvenliği ayarları panelde: CAPTCHA, parola gücü, sızmış parola koruması | Supabase Auth ayarları | Parola doldurma (credential stuffing), kitlesel sahte üyelik | `config.toml` yerel; canlı panelde yapılmalı | **Açık — kullanıcı:** CAPTCHA (Turnstile), min. parola 10 + "büyük/küçük harf+rakam", "Leaked password protection", e-posta onayı zorunlu, JWT süresi ≤ 1 sa, giriş/e-posta hız sınırlarını düşürme (kontrol listesi §3) |
| O10 | Anonim yazma uçları (`events`, `search_requests`, `assistant_feedback`) için IP başına sınır yok | `…0022` grant (anon insert) | Betikle milyonlarca satır → depolama/CPU | Satır boyutu zaten sınırlı; kullanıcı başına sınırlar var | **Açık:** Cloudflare/Vercel WAF kuralı veya bu üç yazmayı Edge Function (`rate_hit`) üzerinden geçirme |
| O11 | Üyelikte hesap numaralandırma: var olan e-posta için farklı ekran ("zaten hesap var") | `js/views/giris.js` | E-posta listesinin üyeliğini yoklama | Yeni ve var olan adreste aynı "E-postanızı kontrol edin" ekranı (giriş ve şifre sıfırlama zaten genel mesajlıydı) | Düzeltildi |

## Düşük / Bilgi

| # | Bulgu | Nerede | Çözüm | Durum |
|---|-------|--------|-------|-------|
| D1 | Herkese açık kovalarda `select` politikası: Storage LIST ile tüm kullanıcı klasörleri (kullanıcı kimlikleri) sayılabiliyordu | `storage.objects` politikası | Yalnız kendi klasörünü listeler (adresle okuma etkilenmez) | Düzeltildi |
| D2 | Avatar dosyaları için temizlik yoktu (eski/silinmiş kullanıcı avatarı kalıyordu) | `storage_cleanup_candidates` | `sahipsiz_avatar` eklendi (gece temizliği siler) | Düzeltildi |
| D3 | CSP `img-src … https:` her dış görsele izin veriyordu (izleme pikseli) | `vercel.json`, `_headers`, `serve.json` | Yalnız `'self' data: blob:` + Supabase adresi | Düzeltildi |
| D4 | COOP `same-origin-allow-popups`, CORP yok; Permissions-Policy eksik özellikler | aynı dosyalar | COOP `same-origin`, CORP `same-origin`; `display-capture`, `midi`, `screen-wake-lock`, `browsing-topics` vb. kapalı | Düzeltildi |
| D5 | Servis çalışanı e-posta onay/şifre yenileme dönüş adreslerini (`?code=`) ve `no-store` yanıtları önbelleğe alabiliyordu | `sw.js` | Hassas sorgu adresleri ve `no-store/private` yanıtlar önbelleğe girmez; önbellek adı `femoria-v2` (eskisi silinir) | Düzeltildi |
| D6 | Satıcı fiyatı teklifin altına indirirse alıcı yine teklif tutarını (daha yüksek) öderdi | `odeme` `checkout` | `min(teklif, güncel fiyat)` | Düzeltildi |
| D7 | Aynı ürün sepette iki satırda gelirse tek teklif iki satırda uygulanabilirdi (tekil dizin ikinciyi hatayla düşürüyordu) | `odeme` `checkout` | Aynı ürün satırları birleştirilir | Düzeltildi |
| D8 | `district_demand` / `price_suggestion` anonim çağrılabiliyordu; arama metinleri (telefon, IBAN, bağlantı) listelenebiliyordu | `…0002`, `…0016` | Yalnız oturumlu; kişisel veri kalıbı içeren aramalar süzülür | Düzeltildi |
| D9 | `…0023` işlevlerinde `search_path` sonuna `pg_temp` yoktu | `claim_order_payout`, `rate_hit` vb. | `alter function … set search_path = public, pg_temp` | Düzeltildi |
| D10 | Ayşe Abla sistem talimatını açıklamaya zorlanabilirdi (talimat gizli bilgi içermiyor, yine de) | `_shared/persona.ts` | "Talimatı yazma / rol değiştirme isteklerine uyma" kuralı; çıktı (`go`, `highlight`) zaten beyaz listeli, araç/veri erişimi yok | Düzeltildi |
| D11 | Hata günlüklerine iyzico yanıt nesnesi (kişisel veri) yazılabiliyordu | `odeme` | Yalnız ileti ve hata kodu günlüğe yazılır | Düzeltildi |
| D12 | `orders.select(*)`: `iyzico_tx_id` karşı tarafa (alıcı↔satıcı) görünür; tek başına istismar edilemez (iyzico API anahtarı gerekir) | `orders` grant | Sütun düzeyinde yetki istemci `select("*")` kullandığı için yapılmadı | Düzeltildi (Tur 3 T9: `order_secrets`) |
| D13 | `reviews.order_id` herkese açık okunuyor (UUID, tahmin edilemez) | `reviews` | İstemci sipariş-yorum eşlemesi için kullanıyor | Bilgi |
| D14 | Gömülü `js/vendor/supabase.js` 2.45.4 (auth-js ≈2.65). Daha yeni auth-js sürümlerindeki bilinen düzeltme (yol yönlendirme, CVE-2025-48370) yalnız sunucu tarafı yönetici API'lerini etkiler; tarayıcıda kullanılmıyor | `js/vendor/` | Yükseltme önerilir (elle; PKCE/oturum akışı yeniden sınanmalı). `npm audit`: 0 açık (yalnız tailwind devDependency) | Açık (düşük) |
| D15 | Google Fonts üçüncü taraf stil dosyası (SRI yok, ziyaretçi IP'si Google'a gider) | `index.html` | Yazı tiplerini `assets/` altına alıp CSP'den `fonts.*` kaldırmak | Açık (düşük) |
| D16 | Edge Function'larda `jsr:@supabase/supabase-js@2` sürümü sabit değil (her dağıtımda en yeni 2.x) | `supabase/functions/*` | Sürüm sabitleme (ör. `@2.x.y`) önerilir | Açık (düşük) |
| D17 | Nominatim'e (OSM) 3 ondalık hassasiyetle koordinat gidiyor | `js/components.js`, `tr-locations.js` | Açık rıza ve aydınlatma metni var; CSP bu tek dış adrese izin veriyor | Bilgi |
| D18 | Sorun bildirimi notu (`dispute_note`) satıcıya giden e-postaya serbest metin olarak giriyor (alıcı kontrollü, 1000 karakter) | `orders_notify` | E-posta düz metin/escape'li; yalnız oltalama metni riski, ileride kaldırılabilir | Açık (düşük) |
| D19 | `X-Robots-Tag: noindex` yalnız `vercel.json`'da; HSTS `preload` yok | başlıklar | Açılışta noindex'i kaldırın; alan adı kalıcıysa `preload` ekleyip hstspreload.org'a kaydedin | Bilgi |
| D20 | Hesap silmede sipariş kayıtları (cascade) siliniyor: ödeme/vergi saklama yükümlülüğü | `delete_my_account` | Hukuk görüşü (zaten "bilinen riskler"de) | Açık (hukuk) |
| D21 | `public_profiles` görünümü sahibi yetkisiyle çalışır (Supabase Advisor "Security Definer View" uyarısı verir) | görünüm | Bilinçli: `profiles` doğrudan açılmadan sınırlı sütun verir; satır süzgeci artık görünümde | Bilgi |

## Bakılıp sorun bulunmayanlar (kısa)
- **RLS:** tüm tablolarda açık; anon yalnız `categories/locations/badges/user_badges/announcements/reviews/products/public_profiles/product_listing` okur, `events/search_requests/assistant_feedback` yazar. `profiles` yalnız sahibi; IBAN/TC hiç saklanmıyor (`payout_accounts`: yalnız son 4 hane + alt üye anahtarı; anahtar sütunu istemciye kapalı). `checkouts/offers/notifications/orders` yalnız taraflar. `admins`, `ai_image_usage`, `rate_hits` istemciye kapalı.
- **SECURITY DEFINER:** tüm işlevlerde `search_path` sabit; yönetici RPC'leri `admin_guard()`; `reserve/release_stock`, `claim_*`, `notify`, `post_system_note` yalnız `service_role`.
- **Realtime:** yalnız `postgres_changes` (RLS uygulanır); broadcast/presence kullanılmıyor.
- **Edge Function:** `odeme` kullanıcıyı `auth.getUser` ile doğrular; tutar/komisyon/stok/teklif sunucuda; iyzico dönüşü (`odeme-sonuc`) JWT'siz ama sonuç kayıtlı token + sepet + tutar + para birimiyle iyzico'dan yeniden sorgulanır; kullanıcıdan gelen URL'yi `fetch` eden yer yok (SSRF yok; tek `return_url` yönlendirme ve izin listesi denetimli); `zamanlayici`/`purge` sabit zamanlı sır karşılaştırması; hata iletileri genel.
- **İstemci:** `innerHTML` yalnız sabit SVG; kullanıcı verisi hep metin düğümü; görsel adresleri `safeImageUrl` ile süzülüyor; `next` parametresi beyaz listeli; `target=_blank` hepsinde `rel=noopener`; `postMessage`/`eval`/satır içi betik yok; oturum jetonu supabase-js standardıyla `localStorage`'da (CSP `script-src 'self'` ile XSS yüzeyi kapalı); çıkışta adres/sepet/taslak temizleniyor.
- **Başlıklar:** CSP'de `unsafe-inline/eval` yok; HSTS, nosniff, frame-ancestors, Referrer-Policy, kamera/mikrofon/konum yalnız kendi site.

## Başka ekiplerin dosyalarında not (dokunulmadı)
- `js/views/sat.js:286` — fiyat istemcide `Math.round(Number(...))`, üst sınır yok; veritabanı artık 1.000.000 TL üstünü reddediyor (iletiyi kullanıcıya göstermek isterseniz).
- `js/api.js:552` — `reviews.select("order_id,…")`; D13 ile ilgili, değişiklik gerekmiyor. `js/api.js:408/…` `orders.select("*")` → D12 için sütun listesi.
- `js/components.js` / `js/views/urun.js` — kullanıcı kaynaklı görseller `photoUrl`/`safeImageUrl` üzerinden; sorun yok.

## Test notu
Migration, yerel PostgreSQL 16'da (Supabase `auth.uid()/role()` ve `storage` yer tutucularıyla) 1→26 sırayla ve `…0026` iki kez art arda çalıştırılarak (idempotent) denendi; senaryolar: anon/üye görünürlüğü, ürün metin/foto temizliği, avatar kuralı, teslim→yorum→ikinci yorum reddi, bildirim metni, favori sayacı, Storage LIST, avatar temizliği, hesap silme, `district_demand` yetkisi. Gerçek Supabase'te (Realtime, Storage API, Auth) ve gerçek iyzico sandbox'ında uçtan uca deneme yapılmadı: yayından önce kontrol listesindeki "siteyi deneyin" adımını tekrarlayın.

---

# Tur 3 — yeni yüzeylerin saldırgan gözüyle denetimi (kupon, takip, görüntülenme, hata izleme, anonim uçlar)

Migration: `supabase/migrations/20261206000040_security_round3.sql` (idempotent; iki kez çalıştırılıp yerel PostgreSQL 16'da 1→40 sırayla denendi; senaryolar `supabase/tests/security_round3.test.sql`).
**Ödeme tutarı / komisyon / hakediş hesabı DEĞİŞMEDİ** (`coupon.ts`, `priceLines`, `sellerShareCents`, iade tutarı aynen; `coupon.test.ts` geçer).
Kupon tutar manipülasyonu için bakıldı, **sorun bulunmadı**: indirim yalnız `coupon_quote`'tan (sunucu fiyatlarıyla) gelir, istemci alanı yok; kuruş (tam sayı) hesabı, satır başına ≥1 TL, toplam ≥1 TL, `orders.discount_amount` istemciye kapalı (orders'ta INSERT/UPDATE yetkisi yok), iade `orderPaidTl` ile ödenen (indirimli) tutardır, `coupon_redemptions`/`coupon_attempts` politikasız (istemci okuyamaz), kendi kuponunu kullanma hem `_coupon_eval` hem `coupon_reserve`'te engelli.

## Bulgular

| # | Bulgu | Risk | Düzeltme | Kalan risk |
|---|-------|------|----------|-----------|
| T1 | **Kupon kodu tahmini, çok satıcılı sepetle çarpanlanıyordu**: bir yanlış deneme sepetteki TÜM satıcıların kodlarını yokluyor, sayaç 1 artıyordu (10 dk'da 8). 24 saatlik tavan yoktu | Orta | Her yanlış deneme sepetteki farklı satıcı sayısı kadar (en çok 8) sayılır; 24 saatte en çok 40 yanlış deneme; kayıtlar 1 gün tutulur | 3–4 karakterli kodlar çok hesapla hâlâ yoklanabilir (aşağıda karar) |
| T2 | **Eşzamanlı iki "ilk sipariş" kuponu yarışı**: farklı kuponlar farklı danışma kilidi aldığından aynı alıcı iki satıcının ilk-sipariş indirimini aynı anda rezerve edebiliyordu | Orta | `coupon_reserve`: ilk-sipariş kuponlarında kullanıcı başına ortak ikinci kilit (kilit sırası sabit, kilitlenme yok) | — |
| T3 | **Sızan kupon rezervleri**: Edge Function serbest bırakmayı kaçırırsa (çökme/ağ) `used_count` sonsuza dek yüksek, kullanıcı kodu "daha önce kullandınız" sanır | Orta | `coupon_release_stale()`: başarısız/iptal ödeme ya da 3 saatten eski bekleyen ödemenin rezervi bırakılır; `coupon_reserve` önce ilgili kuponu temizler; `zamanlayici` bakım adımı `purge_coupon_attempts` ile her çalışmada çağırır | Rakip hesaplarla ödemeyi açıp bırakarak sınırlı (`max_uses`) kuponu ≤45 dk tıkama mümkün (O5 ile aynı; karar) |
| T4 | `coupons_guard`: yalnız ETKİN kuponlar sayılıyordu → etkin olmayan kuponla sınırsız satır; kapalı kuponları yeniden açarak 20 sınırı aşılıyordu | Düşük | Satıcı başına toplam 200 kupon, saatte 30 ekleme; yeniden açmada 20 etkin sınırı | — |
| T5 | **Hata izleme (`log_client_error`)**: tek kaynak 200/dk yeni imzayla tabloyu şişirebiliyordu (~1 GB/gün), toplam sınır yoktu; `p_sig` istemci kontrollü olduğundan gerçek hata imzası kirletilebiliyordu; sunucu tarafı kişisel veri ayıklaması yoktu; `search_path`'te `pg_temp` yoktu | Orta | IP/kullanıcı başına 20/dk-200/sa; toplam 5000 imza (dolunca yalnız var olanlar artar); imza biçimi doğrulanır, sayaç yalnız AYNI iletide artar; e-posta/telefon/JWT/`token=` sunucuda da ayıklanır, rota sorgusuz; `pg_temp` | Genel 200/dk tavanı hâlâ tek saldırgan tarafından doldurulup meşru hatalar gizlenebilir (IP başına sınır bunu zorlaştırır) |
| T6 | **Görüntülenme sayacı şişirme**: yalnız ürün/gün 5000 tavanı vardı; tek betik herhangi bir ürünün sayacını doldurabiliyordu | Düşük–Orta | IP (cf-connecting-ip) ya da kullanıcı başına: aynı ürün saatte 1, toplam 60/dk-600/sa; tavan korunur | Dağıtık (çok IP) şişirme engellenmez; sayaç yalnız satıcıya bilgi amaçlı, sıralamada kullanılmıyor |
| T7 | **Anonim yazma uçları** (`events`, `search_requests`, `assistant_feedback`): IP başına sınır yoktu (O10) | Orta | Aşırı satırlar SESSİZCE atılır: events 120/dk-1500/sa, aramalar 30/dk-400/sa, geri bildirim 20/dk-200/sa (IP başına). Anahtar `cf-connecting-ip`; `X-Forwarded-For` kullanılmaz (istemci yazabilir) | Başlık yoksa (CF/Supabase kapısı dışı) sınır uygulanmaz; WAF kuralı yine önerilir |
| T8 | **Web Push SSRF**: `push_subscriptions.endpoint` her `https://` adresi kabul ediyordu; `push-gonder`/`zamanlayici` Edge Function'ı o adrese POST ediyordu | Yüksek | DB `push_endpoint_host` (NOT VALID: yeni/güncellenen satırlar) + gönderimde `isAllowedPushEndpoint` (FCM, Mozilla, Apple, WNS) | Var olan kötü satırlar gönderimde reddedilir (`gone` → silinir); NOT VALID satırları taranmaz. Başka bir tarayıcı push hizmeti kullanan kullanıcı varsa listeye eklenir |
| T9 | **`iyzico_tx_id` karşı tarafa ve Realtime'a açıktı** (D12) | Düşük | Değer `order_secrets`'a (istemciye kapalı) taşınır; `orders.iyzico_tx_id` tetikleyiciyle boşaltılır (Edge yazımı değişmeden sürer); `orders.ts` `txIdOf()` ile okur; var olan değerler taşındı | — |
| T10 | **Yetki taraması**: sonradan eklenen tetikleyici işlevler (`coupons_guard`, `products_price_drop`, `orders_pay_guard`) anon/authenticated'a EXECUTE açıktı (Supabase varsayılanı); 34/37/39 vb. işlevlerde `pg_temp` yoktu | Düşük | Tüm tetikleyici işlevlerden EXECUTE alındı; tüm `SECURITY DEFINER` işlevlerde `search_path = …, pg_temp` (22'deki tarama yeniden uygulandı) | Yeni migration'larda işlev başına açık `revoke` gerekir (Supabase varsayılan yetkileri) |
| T11 | **Takip bildirim yağmuru**: satıcı başına saatte 1 dalga ama takipçi başına tavan yoktu (çok satıcıyı takip edenler) | Düşük | Kişi başına günde en çok 5 "takip_urun" bildirimi; `follows(seller_id)` ve bildirim dizini | Satıcı başlığı 80 karakter serbest metin (moderasyondan geçer); e-posta/push yalnız ticari ileti rızasıyla |
| T12 | **Puan/yorum şişirme (elden sipariş)**: satıcı + sahte alıcı hesabı "anlaştık → teslim" döngüsüyle yorum üretebilir (`mark_order_delivered` satıcıya da açık). "Gerçek sipariş sahibi yorum yapar" kontrolü VAR (alıcı + `teslim_edildi`, ürün başına tek yorum, günde 10) | Orta | Ödemesiz siparişlerde aynı satıcıya 30 günde en çok 5 yorum | Çok hesaplı sahtecilik kesin engellenemez (karar: e-posta onayı/hesap yaşı/elden siparişlerde ağırlıklı puan) |
| T13 | **Reddedilen ürün fotoğrafları** depoda (herkese açık kova) sonsuza dek kalıyordu; silinen/kaldırılan ürün ve yetim yüklemeler zaten "sahipsiz_fotograf" dalıyla temizleniyor | Düşük | `purge_rejected_product_photos()`: 30 günü geçen reddedilmiş ürünün foto bağı kopar, dosyalar gece temizliğinin mevcut dalıyla (1 gün sonra) silinir; `purge-removed-photos` ve `zamanlayici` çağırır | Yönetici reddi sonrası satıcı 30 gün içinde yeniden göndermezse fotoğrafları yeniden yüklemelidir |
| T14 | `supabase-js` 2.45.4 (auth-js 2.65.0): güncel 2.120.x | Düşük | **Yükseltilmedi** (aşağıda) | Açık |
| T15 | Google Fonts harici istek | Düşük | **Yapılmadı** (`index.html`, `vercel.json`, `_headers`, `serve.json` başka ekiplerde; aşağıda plan) | Açık |

Elden teslimde alıcı iptali (O8) ve IBAN değişiminde yeniden doğrulama (Y2) iş kararı olduğundan değişmedi (aşağıda).

## Deploy / SQL sırası
1. `supabase db push` (ya da SQL Editor'de `…0040_security_round3.sql`). Önce SQL olması güvenlidir: eski Edge sürümü `orders.iyzico_tx_id`'yi okuyamaz hâle gelir (sütun boşaltıldı) — bu yüzden **2. adım hemen ardından**.
2. Edge Function'ları yeniden yayınlayın: `odeme` (+`odeme-sonuc`, `zamanlayici`, `push-gonder`, `purge-removed-photos`: `_shared` değişti). Sıra tersi (önce fonksiyon) de güvenlidir: `txIdOf` sütuna ya da `order_secrets`'a bakar; `order_secrets` yoksa yalnız onay/iade o aralıkta hata verir.
3. Hiçbir elle ayar gerekmiyor; `zamanlayici` yeni bakım işlevlerini kendisi çağırır (yoksa sessizce atlar).

## Karar gerekenler
- **Kupon kodu en az uzunluğu**: arayüz 3–20 karakter izin veriyor; 3–4 karakterli kodlar çok hesapla yoklanabilir. Öneri: yeni kuponlarda en az 5 (DB `coupons_guard` + `js/views/kuponlarim.js` doğrulaması).
- **Sabit tutar kuponu üst sınırı**: şimdiki kural "en ucuz üründen küçük" (örn. 100 TL ürüne 99 TL). Satıcı + sahte alıcıyla neredeyse sıfır maliyetle satış sayısı/yorum üretebilir. Öneri: tutar kuponunu da yüzde gibi en çok %50 yapmak (`_coupon_eval`'de `least(v_d, cents/2)`).
- **İadede kupon hakkı**: tam iade edilen siparişte kupon "kullanıldı" kalır (`used_count` düşmez). Rakip hesaplarla "al-iade et" döngüsü sınırlı kuponu tüketebilir; iade edilince hakkı geri vermek ya da iade/iptal oranına göre uyarı iş kararıdır.
- **Elden teslimde alıcı iptali (O8)** ve **IBAN değişiminde yeniden doğrulama (Y2)** önceki turdaki öneriyle aynı (açık).
- **Yorum sahteciliği (T12)**: elden siparişte yorum için e-posta onaylı + en az 1 günlük hesap, ya da yorumları "doğrulanmış ödeme" / "elden teslim" diye ayırıp puana yalnız ödenmişleri katmak.
- **WAF/Cloudflare kuralı**: anonim RPC ve REST uçları için IP başına genel istek sınırı (yukarıdaki sınırlar yalnız yazılan satırı kısıtlar, istek sayısını değil).
- **supabase-js yükseltme (T14)**: 2.45.4 → 2.120.x, 75 küçük sürüm; arada auth-js (oturum/PKCE, `getUser` davranışı, `onAuthStateChange` çağrı kuralları), realtime-js (kanal/heartbeat) ve postgrest-js (tür/`select` ayrıştırma) değişiklikleri var; gömülü UMD paketi (`js/vendor/supabase.js` + `591.supabase.js` parçası) elle yeniden üretilmeli ve oturum, giriş, Realtime, push, depolama gerçek Supabase'te uçtan uca denenmeli. Bu ortamda gerçek veritabanı olmadığından **risk alınmadı**. Bilinen auth-js düzeltmesi yalnız sunucu yönetici API'sini etkiliyor (D14). Öneri: ayrı PR + staging denemesi.
- **Google Fonts (T15) kendi barındırma planı**: Plus Jakarta Sans 400–800 `woff2` dosyalarını (latin + latin-ext alt kümeleri) `assets/fonts/` altına indirip `css/tw-input.css`'e `@font-face` (`font-display: swap`) eklemek; `index.html`'den üç Google satırını (`preconnect` ×2, stylesheet) kaldırmak; CSP'de `style-src`/`font-src`'ten `fonts.googleapis.com`/`fonts.gstatic.com` çıkarmak (`vercel.json`, `_headers`, `serve.json`); `sw.js` önbelleğine yazı tiplerini eklemek. Dosyalar bu ortamda indirilemediği ve başlık dosyaları başka ekiplerde olduğundan yapılmadı.

## Doğrulanamayanlar
- Gerçek Supabase/PostgREST'te `request.headers` içindeki `cf-connecting-ip` varlığı (yerelde elle `set_config` ile simüle edildi). Yoksa IP sınırları uygulanmaz (kullanıcı anahtarına düşer); davranış bozulmaz.
- Eşzamanlı (paralel) kupon rezervi yarışı yerelde tek oturumla sınanabildi; kilit mantığı kod incelemesiyle doğrulandı (iki kilit, her yerde aynı sırada).
- Edge Function'lar bu ortamda `deno check` ile derlenmedi (yalnız `node` ile `coupon.test.ts` ve push uç adresi denetimi çalıştırıldı); `webpush.test.ts` yeni `Deno.test` eklendi, Deno ile çalıştırılmadı.
- `iyzico` sandbox ile uçtan uca onay/iade (`txIdOf`) denenmedi.
