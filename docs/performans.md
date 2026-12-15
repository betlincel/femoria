# Hız ve performans notları

## Yapılanlar
| Değişiklik | Dosya | Etki |
|---|---|---|
| Eski `css/styles.css` içinden hiçbir yerde kullanılmayan 699 kural ayıklandı (`hm-*`, `pcard-*`, `cart-*`, `wiz-*` … eski sınıflar). Araç: `node scripts/prune-css.mjs [--write]` (js/ ve index.html'de HİÇ geçmeyen sınıf içeren seçiciler silinir; `:not/:is/:where/:has` içerenlere ve `@keyframes` / `@font-face`'e dokunulmaz) | `css/styles.css` → `css/app.css` | `app.css` 185 KB → 131 KB (gzip 34,8 KB → 24,7 KB). 20 sayfa × 2 genişlikte (390 / 1280) önce–sonra ekran görüntüsü piksel karşılaştırması: fark yalnız canlı animasyon (Ayşe Abla düğmesi nabzı) |
| Alt bilgi (footer) ilk ekranda görünüp içerik gelince aşağı kayıyordu (CLS ≈ 0,8). `.app` ve yüklenirken `#app[aria-busy]` için `min-height: calc(100svh - 76px)` | `css/styles.css` | CLS: Ana sayfa 0,83 → 0,31 · Ürünler 0,82 → 0,08 · Ürün 0,53 → 0,015 |
| Ürün kartı görseli: `width/height` (400×500, kutu zaten 4:5), `decoding=async`, isteğe bağlı `srcset/sizes` | `js/components.js` | Yer ayrılmış, kayma yok |
| Ürün detayında ilk fotoğraf `loading=eager` + `fetchpriority=high` (diğerleri lazy) | `js/views/urun.js` | LCP görseli öne alınır |
| Görsel küçültme altyapısı (KAPALI): `IMAGE_TRANSFORM` bayrağı, `photoThumb()` / `photoSrcset()` | `js/config.js`, `js/api.js` | Pro plana geçince tek satırla açılır (aşağıda) |
| Servis çalışanı: ağ-önce + 4 sn zaman aşımı, `assets/` için stale-while-revalidate, `/api /p/ /m/ /sitemap.xml /robots.txt` önbelleğe alınmaz, `femoria-v3` | `sw.js` | Yavaş ağda sayfa 4 sn sonra son kopyadan açılır |

Zaten iyi olanlar (değiştirilmedi): sayfa görünümleri rota başına `import()` ile tembel yüklenir (`js/app.js`); Google Fonts için `preconnect` + `display=swap` var; `index.html`'de render'ı bloklayan tek CSS `css/app.css` (gerekli) ve Google Fonts CSS'i; betikler sayfa sonunda (`type=module` ertelenmiş). Font CSS'ini asenkron yüklemek `onload` satır içi işleyicisi gerektirir; CSP `script-src 'self'` bunu engellediği için yapılmadı. Yazı tipini kendi alanımızdan (`/assets/fonts`, woff2) sunmak hem CSP'yi (font-src/style-src dış alan adı) hem bir ağ bağlantısını azaltır: sonraki adım olarak önerilir.

## Supabase görsel dönüştürme (srcset) — Pro plan gerekir
Supabase Storage `render/image` (genişlik parametreli küçük resim) yalnızca Pro ve üstü planlarda çalışır; ücretsiz planda 4xx döner. Bu yüzden `IMAGE_TRANSFORM = false`. Açmak için: Supabase planını yükseltin → `js/config.js` içinde `IMAGE_TRANSFORM = true`. Kartlar `…/storage/v1/render/image/public/product-photos/…?width=240|400|640&quality=70` adreslerini `srcset` ile ister; paylaşım önizlemesi (`api/urun.js`) 1200 px kullanır. CSP `img-src` zaten aynı Supabase alanını kapsar (ek ayar gerekmez). Yüklemede istemci görseli zaten küçültüyorsa (js/api.js yükleme akışı) kazanç daha çok mobilde görülür; doğrulama için açtıktan sonra Ağ sekmesinde kart görsellerinin boyutuna bakın.

## Servis çalışanı riski
* Dosya adları sürüm eki taşımıyor (`js/app.js`, `js/api.js` …). "Önbellek önce" kullanılsaydı eski bir modül yeni bir modülle karışıp içe aktarma adı uyuşmazlığıyla sitenin açılmasını engelleyebilirdi; bu yüzden kod/sayfa **ağ-önce**.
* Sürüm yenileme: `CACHE` adını değiştirmek eski önbelleği `activate`te siler; `skipWaiting()` + `clients.claim()` yeni çalışanı hemen devreye alır. Önbelleğe alınan yanıtlar `no-store/private` ise saklanmaz.
* Hâlâ geçerli risk: ağ var ama çok yavaşken 4 sn sonra eski kopya gösterilir (bir sonraki yenilemede güncellenir).

## Ölçüm (scripts/mobil-test/performans.cjs)
Koşul: 390 px, Playwright Chromium, 150 ms gecikme, 1,6 Mbps indirme, soğuk bağlam, her sayfa 3 tekrarın ortancası. Supabase sahte veriyle (harness) yanıtlanır, Google Fonts dışarıda. Statik sunucu `python3 -m http.server` **sıkıştırmasız** sunar; Vercel brotli/gzip kullandığı için gerçek aktarım daha düşüktür (CSS gzip farkı yukarıda).

| Sayfa | Aktarım (KB) önce → sonra | FCP (ms) önce → sonra | LCP (ms) | CLS önce → sonra |
|---|---|---|---|---|
| Ana sayfa | 798 → 747 | 1920 → 1656 | 4192 → 4208 | 0,830 → 0,308 |
| Ürünler | 783 → 732 | 1908 → 1660 | 4568 → 4372 | 0,822 → 0,080 |
| Ürün | 794 → 744 | 1920 → 1660 | 4984 → 4772 | 0,526 → 0,015 |

Okuma: CSS küçülmesi FCP'yi ~250 ms erkene aldı; LCP sahte (düz renkli) görsellerle ölçüldüğünden değişmedi — gerçek fotoğraflarda kazanç görsel boyutuna bağlıdır (Pro + `IMAGE_TRANSFORM`). Ana sayfada kalan CLS, vitrin bölümlerinin veri gelince iskeletten büyümesidir (`js/views/vitrin.js`: iskelet yüksekliklerini gerçek bölümlere yaklaştırmak sonraki iş).

Yeniden çalıştırma: `python3 -m http.server 5199 &` → `node scripts/mobil-test/performans.cjs ETİKET`.
