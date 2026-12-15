# SEO ve paylaşım: yayın listesi

Şu an site **bilerek arama motorlarına kapalı** (`vercel.json` → `X-Robots-Tag: noindex, nofollow`; `api/_lib.js` → `INDEXABLE = false` sayfalara `<meta name="robots" content="noindex, nofollow">` ekler). Hazırlık bitti; aşağıdaki adımlar canlıya geçişte yapılır.

## Hazır olanlar
| Parça | Dosya |
|---|---|
| Ürün paylaşım sayfası `/p/<id>` (og:title/description/image, twitter:card, JSON-LD `Product`, canonical) | `api/urun.js`, `vercel.json` rewrites |
| Mağaza `/m/<id>`, kategori `/k/<slug>` paylaşım sayfaları | `api/urun.js` |
| `/sitemap.xml` (ana sayfa, kategoriler, yayındaki ürünler, mağazalar; en çok 5000 adres; CDN önbelleği 1 saat) | `api/sitemap.js` |
| `robots.txt` (şimdilik `Allow: /`, noindex başlığı engeller; Sitemap satırı yorumda) | `robots.txt` |
| Ana sayfa: canonical, title, description, Open Graph, Organization JSON-LD | `index.html` |
| Paylaş düğmeleri `/p/<id>` ve `/m/<id>` adresini paylaşır | `js/views/urun.js`, `js/views/magaza.js` |

Neden `Disallow: /` yok: WhatsApp/Facebook botları `robots.txt`e uyar; engellersek önizleme bozulur. Ayrıca arama botu robots.txt ile engellenirse sayfadaki noindex'i hiç göremez.

## Canlıya geçişte noindex'i kaldırma (sırayla)
1. **Alan adı**: özel alan adı bağlandıysa Vercel → Settings → Environment Variables → `SITE_URL=https://alanadiniz.com` (api/ tüm mutlak adresleri buradan üretir). `index.html` içindeki 5 `https://femoriacom.vercel.app` geçişini (canonical, og:url, og:image, twitter:image, JSON-LD url/logo) yeni adresle değiştirin. `robots.txt` Sitemap satırını güncelleyin. Supabase Auth Site URL / Redirect URLs, `SITE_URL` gizli değeri ve iyzico dönüş adresi de güncellenir (docs/yayin-vercel.md).
2. `vercel.json` → ilk `headers` bloğundan `X-Robots-Tag: noindex, nofollow` girdisini silin.
3. `api/_lib.js` → `INDEXABLE = true`.
4. `robots.txt` → `# Sitemap:` satırının başındaki `# `'i kaldırın.
5. İşletme bilgileri (`js/config.js` LEGAL) ve yasal sayfalar dolu mu kontrol edin; hash sayfaları (`/#/…`) dizine girmez, indekslenecek olanlar `/p/`, `/m/`, `/k/` ve ana sayfadır.
6. Deploy edin ve doğrulayın: `curl -sI https://alanadiniz.com/p/<id>` → `x-robots-tag` yok; `curl -s https://alanadiniz.com/p/<id> | grep robots` → boş.

## Search Console
1. https://search.google.com/search-console → **Alan adı** (DNS TXT ile) ya da **URL öneki** mülkü ekleyin.
2. **Sitemaps** → `sitemap.xml` gönderin; "Başarılı" ve keşfedilen URL sayısını görün.
3. **URL denetimi** ile bir `/p/<id>` adresini test edin → "Dizine eklenebilir" olmalı; **Canlı URL'yi test et** ile yönlendirmenin (meta refresh) sorun çıkarmadığını ve yapılandırılmış veride `Product`'ı doğrulayın.
4. Zengin sonuç testi: https://search.google.com/test/rich-results (Product; fiyat TRY, stok durumu).
5. Bing Webmaster Tools'a Search Console'dan içe aktarım yapılabilir.

Bilinen sınırlar: ürün sayfaları arama motoruna, SPA'ya yönlendiren ince bir sayfa olarak görünür (başlık, açıklama, fiyat, görsel, JSON-LD var; gövde metni yok). Gerçek "sunucu tarafı render" gerekirse `/p/<id>` yanıtının gövdesine ürün metni eklenebilir; ilk sürüm için yeterli kabul edildi.

## Paylaşım önizlemesini deploy sonrası sınama
1. Tarayıcıda `https://…/p/<gerçek-ürün-id>` açın → anında `/#/urun/<id>`'e geçmeli.
2. `curl -s https://…/p/<id> | grep og:` → başlık, fiyat, görsel adresi.
3. Facebook Sharing Debugger (https://developers.facebook.com/tools/debug/) → adresi yapıştırın, **Scrape Again**; başlık/fiyat/görsel görünmeli. Önbellek sorununda yine "Scrape Again".
4. WhatsApp: adresi kendinize yollayın (önizleme birkaç dakika gecikebilir; WhatsApp önbelleği uzundur, yeni bir ürünle deneyin).
5. X Card Validator yerine adresi bir gönderi taslağına yapıştırın; Telegram'a yapıştırıp görsel kartı görün.
6. Ürün sayfasında **Paylaş** düğmesi telefonda paylaşım menüsünü, masaüstünde "Bağlantı kopyalandı" bildirimini göstermeli; paylaşılan adres `/p/<id>`.
7. Yayında olmayan/olmayan id: `https://…/p/123e4567-e89b-42d3-a456-426614174000` → 404 + ana sayfaya yönlendirme.

## Sorun giderme
* Önizlemede eski görsel: sayfa CDN'de 5 dk (`s-maxage=300`) tutulur; ardından platformun kendi önbelleğini sıfırlayın (Facebook debugger).
* `/p/` 404 (Vercel sayfası): `vercel.json` rewrites deploy edilmemiş ya da `api/` klasörü çıktıya girmemiştir (Project Settings → Root Directory = depo kökü).
* 502: Supabase'e ulaşılamadı; fonksiyon günlüklerine (Vercel → Logs) bakın. Anon anahtar `js/config.js`ten okunur.
