# Nurefşan Koca Beauty: demo site

İzmit'teki bir nail art salonu için hazırlanmış satış teklifi. Canlı: https://nurefsan-koca-demo.netlify.app
Kullanıcı Türkçe yazar; arayüz metni, kod yorumu ve commit Türkçedir.

## Kapsam
- Yalnızca `demolar/nurefsan-koca/` içinde çalış. Depo kökündeki Femoria uygulaması ayrı bir üründür: dosyasını, bağımlılığını, ayarını değiştirme.
- **Kapsam (2026-12-26).** Bu bir satış demosu: müşteriye teklif sunmak için. Tam üretim kalitesi hedef değil; yüksek çözünürlüklü final render alınmaz, yeni özellik ve gereksiz revizyon eklenmez.
- **Açılış sahnesi kuruldu.** `src/components/Acilis.tsx`: "Öbür Yüz" kareleri GSAP ScrollTrigger ile kaydırmaya bağlı, altında gerçek açılış durur. Başlık, menü ve düğmeler görüntüye gömülmez. Canlı siteyi (`nurefsan-koca-demo`) güncellemek ayrıca onay ister.

## Mimari
Vite 8 + React 19 + TypeScript (strict). Sunucu yok; veri `localStorage` `nk-demo-v2` anahtarında. Animasyon kitaplığı yok.

| Yer | İş |
|---|---|
| `src/config.ts` | Salon bilgisi, tasarımlar, işler, çalışma saatleri. Fiyat, süre ve puanlar örnektir |
| `src/App.tsx` | Sayfa sırası, hash yönlendirme, `goBook` |
| `src/lib/` | `store` (hesap, randevu), `availability` (boş saat), `time`, `links`, `dust` (gün seçince sim) |
| `src/components/` | Hero → Works `#isler` → Designs `#tasarimlar` → Booking `#randevu` → Before → Visit `#iletisim` → Footer |
| `src/styles.css` | Bütün stil ve değişkenler tek dosyada |
| `uretim/` | Görselleri üreten Blender betikleri; `uretim/README.md` |

- `#/hesabim` açılınca ana sayfa **DOM'dan kalkar**. Kaydırma tetikleyicisi, dinleyici ve canvas burada temizlenmezse sızar.
- `npm run build` → `dist/`. `npm run build:tek` → tek dosyalık sürüm; kare dizisi taşıyamaz, orada sabit görsel gösterilir.

## Marka
- Pembe, krom, beyaz, siyah. Zemin beyaz. Kullanıcı ilk sürüm için "çok pembe olmuş" dedi: pembe yalnızca bant, vurgu ve seçili durumdur, sayfa zemini olmaz. Makyaj yok, yalnızca nail art.
- Değişkenler: `--ink #000` `--soft #5c5c63` `--line #d9d9de` `--cam #f2f2f4` `--pembe #dd8ba2` `--pembe-koyu #a83a5b` `--krom` (gradyan) `--out cubic-bezier(.16,1,.3,1)`. Yeni renk ekleme, bunları kullan.
- Pembe üstüne siyah yazı (beyaz kontrastı geçmez). Krom nötr gridir: mavi ya da mor parıltı katma.
- Yazı "Mona" (genişlik 75–125, kalınlık 200–900), logo "Puf". `tabular-nums` kullanma: Mona'da sıfırlar çizgili çıkıyor.
- Yapma: büyük harfli küçük üst başlık, "A · B · C" satırı, düğme sonuna ok, her bölüme aynı alttan-belirme, mor-mavi gradyan.
- `w-*` görselleri salonun kendi paylaşımlarıdır: üretken yapayla değiştirme, 3B'ye çevirme. Gerçek yayından önce salonun yazılı izni gerekir.

## Korunacaklar
Görsel iş bunların **davranışını** değiştirmez: `src/lib/{store,availability,time,links}.ts`, `Account.tsx`, `AuthDialog.tsx`, `Booking.tsx` içindeki seçim ve onay akışı. Değişiklik gerekiyorsa önce sor.

### Randevu sözleşmesi
- Her "saat seç" düğmesi `onBook(patch)` çağırır: `goBook(patch: Partial<Draft>)`, `Draft = { treatmentId, day, time, moveId }`. Yeni sahne de bunu çağırır, takvime kendi yolunu açmaz.
- `goBook` gün, saat ve moveId'yi sıfırlar, sonra `#randevu`'ya kayar (hesap sayfasındaysa önce hash'i değiştirir).
- "Randevu al" sinematik bölümü **beklemeden** `#randevu`'ya atlar. Skip bağlantısı da oraya gider.
- `#randevu` sabitlenmez (pin), kaydırma hızı değiştirilmez, içinde scrub kullanılmaz.
- Üstteki sahnenin yüksekliği CSS'te baştan bellidir; sonradan yüklenen içerik `#randevu`'nun yerini kaydırmaz.

## Performans bütçesi
Taban, 2026-12: telefon taklidi (Pixel 7, 4× yavaş işlemci, 1,6 Mbps) LCP 1,9–2,3 sn, CLS 0,001, ilk yük ≈320 KB. **Gerçek telefonda ölçülmedi.**

| Ölçü | Sınır |
|---|---|
| LCP / CLS / INP | < 2,5 sn / < 0,1 (hedef 0,01) / < 200 ms |
| Giriş JS, gzip | 125 KB (şu an 79). GSAP + ScrollTrigger 43 KB ekler: sahne bileşenini GSAP ile birlikte tembel yükle |
| Tembel JS, gzip | 190 KB (Three.js izleyici ≈168) |
| CSS, gzip | 15 KB |
| Kare dizisi, telefon | 60 kare, 1,5 MB, çözülmüş en çok 10 kare (açılış sahnesi bilerek aşar: 75 kare, 1,9 MB, 8 çözülmüş) |
| Kare dizisi, masaüstü | 90 kare, 4 MB, çözülmüş en çok 14 kare |
| GLB | 600 KB, 12 bin üçgen |

Bütçe betikte de yazılı: `performance-audit/scripts/butce.mjs`. Sınır değişecekse ikisini birlikte değiştir.

## Geliştirme standartları
- Mevcut hover'lar ayrı `translate / rotate / scale` özelliklerini kullanır. GSAP bir öğeyi oynatınca bunları satır içi `none` yapar: GSAP'a **dış sarmalayıcı** ver, hover içeride kalsın.
- `html { scroll-behavior: smooth }` ScrollTrigger ile çakışır; `.hero { overflow: hidden }` içindeki `sticky`'yi bozar (`clip` bozmaz). `Acilis` bunu `.acilis .hero` kuralında `clip` ile çözer; yumuşak kaydırma açık kaldı, sınandı.
- Yalnızca `transform` ve `opacity` canlandır. `will-change` yalnızca hareket sürerken.
- `prefers-reduced-motion` ayrı bir tasarımdır: sahne tek kareye iner, içerik tam görünür, kare indirilmez.
- Hover `@media (hover: hover)` içinde. Dokunma hedefi en az 44 px, klavye odağı görünür.
- Yeni bağımlılık: önce kullanıcı onayı, sonra lisans ve boyut kontrolü. GSAP MIT değildir ("no charge" lisansı).
- Bitirmeden: `npm run build`, randevu akışını tarayıcıda baştan sona dene, `performance-audit` çalıştır.

## Skill'ler
Klasör: `.claude/skills/`. Bir karar çelişirse sıra: **kullanıcı → bu dosya → proje skill'leri → `frontend-design` → `ui-ux-pro-max`**.

| İş | Skill |
|---|---|
| Fikir, hikâye, çekim listesi, ışık ve renk yönü | `visual-director` |
| Bir sahnenin baştan sona kurulması, canvas dizisi, 3B izleyici | `cinematic-web` |
| Süre, eğri, mikro etkileşim, geçiş | `motion-design` |
| GSAP, ScrollTrigger, sticky, CSS kaydırma animasyonu | `scroll-animation` |
| Blender sahnesi, sıvı krom, GLB | `blender-product-animation` |
| Yapay zekâ video istemi, videodan kare | `video-prompt` |
| Ölçüm, bellek, telefon, yayın öncesi denetim | `performance-audit` |
| Genel UX araması (ikinci görüş) | `ui-ux-pro-max` |

Yeni sahne sırası: visual-director → motion-design → (blender-product-animation veya video-prompt) → cinematic-web + scroll-animation → performance-audit.

`ui-ux-pro-max` bu markayı bilmez: "beauty" önerisi pembe zemin (#FDF2F8) ve sıcak pembedir. Renk ve yazı önerilerini uygulama; `--persist` ve `--output-dir` kullanma. Üçüncü taraftır, bkz. `.claude/skills/ui-ux-pro-max/KAYNAK.md`.
