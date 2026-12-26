# Canvas görüntü dizisi

İçindekiler: Neden pencere · Kare sayısı ve boyut · Dosya düzeni · Kullanım · Boyutlandırma · Çözme · Yükleme sırası · LCP devri · Hata tablosu · Kaynaklar

## Neden pencere
Sıkıştırılmış WebP 25 KB'dır, çözülmüş hâli **genişlik × yükseklik × 4** bayt. 720×900 kare 2,5 MB; 96 karenin hepsi çözülürse ~250 MB. Telefonda sekme kapanır. Bu yüzden `Blob`'lar bellekte, `ImageBitmap`'ler yalnızca başlığın çevresinde.

| | Kare | Pencere | Çözülmüş |
|---|---|---|---|
| Telefon 720×900 | 60 | 10 | 25 MB |
| Masaüstü 1280×800 | 90 | 14 | 55 MB |

Yalnız çalışma bitmap'leri sayılır; tarayıcının kendi görsel önbelleği ayrıdır.

## Kare sayısı ve boyut
- Kare sayısı ≈ kaydırma pikseli ÷ 12–16. 260svh sahnede, 900 px ekranda hareket 1440 px → 90–120 kare. Sınır 90: az gelirse kare ekleme, **hareketi yavaşlat**.
- Ardışık iki karede en hızlı öğe, genişliğin %2,5'inden fazla kaymasın; aşarsa kaydırma basamaklı görünür.
- Kareleri zamana göre **eşit** aralıklı üret. Yumuşatmayı GSAP verir.
- Ortalama kare: telefonda ≤ 25 KB, masaüstünde ≤ 45 KB. Tutmuyorsa sırayla: zemini saydam yap, kareyi özneye kırp, kaliteyi düşür (60'a kadar), en son boyutu.

## Dosya düzeni
```
public/dizi-acilis-mobil/001.webp … 060.webp
public/dizi-acilis-masaustu/001.webp … 090.webp
```
`public/` kullan: 150 dosyayı `import.meta.glob` ile pakete almak giriş JS'ine yüzlerce URL ekler. Adlar değişmediğinden, içerik değişince klasör adını sürümle (`dizi-acilis2-mobil`). `butce.mjs` bu ad düzenini arar.

## Kullanım
```ts
const dizi = new KareDizisi({
  canvas, adet: 60, pencere: 10, sigdir: "contain",
  url: (i) => `${import.meta.env.BASE_URL}dizi-acilis-mobil/${String(i + 1).padStart(3, "0")}.webp`,
  hazir: () => canvas.setAttribute("data-hazir", ""),
});
void dizi.yukle();      // sahneye bir ekran kala
dizi.git(0.42);         // kaydırma ilerlemesi
dizi.yokEt();           // sökülürken: indirmeyi keser, bitmap'leri kapatır
```
Dizi kaydırmayı bilmez. ScrollTrigger, sürgü ya da test, `git()`'i herkes çağırabilir.

## Boyutlandırma
- CSS boyutu düzenden, `canvas.width/height` piksel boyutundan gelir; oran tavanı 2.
- Canvas boyutu değişince içeriği silinir: `ResizeObserver` sonrası yeniden çiz.
- Çizim koordinatlarını tam sayıya yuvarla. Kaynağı canvas'tan çok büyük tutma; `drawImage` her karede ölçekler.
- iOS'ta canvas tavanı MDN'e göre 4096×4096.

## Çözme
- `createImageBitmap(blob)` ana iş parçacığını bloklamadan çözer. Chrome 50, Firefox 42, Safari 15.
- İşin bitince `close()`: çöp toplayıcı bekletir. Kapatılmış bitmap çizilemez, bu yüzden çizilen kare pencereden çıkarılmaz.
- `<img>` + `drawImage` **kullanma**: çözme, çizim anına kalır ve kare düşer.
- `ImageDecoder` (WebCodecs) hareketli tek dosyadan kare alır: Chrome 94, Firefox 133, Safari 27.3. Şimdilik gerekmiyor.

## Yükleme sırası
0, son, sonra her 8., 4., 2., 1. kare. Yavaş ağda sahne önce kaba, sonra akıcı oynar. Sınıf bunu yapar (`KareDizisi.siralama`). Aynı anda 4 istek: daha fazlası takvim ve yazı tipiyle yarışır.

## LCP devri
```html
<img src="/dizi-acilis-mobil/001.webp" fetchpriority="high" alt="">  <!-- görünen ilk şey -->
<canvas aria-hidden="true"></canvas>                                  <!-- üstünde, saydam -->
```
```css
.sahne:has(canvas[data-hazir]) .sahne-ic > img { visibility: hidden; }
```
Saydam karede `<img>` gizlenmezse iki görüntü üst üste biner. `:has()`: Chrome 105, Firefox 121, Safari 15.4.
Masaüstü ve telefonun ilk karesi farklıysa `<picture>`; biri boşuna inmesin.

## Hata tablosu
| Belirti | Neden |
|---|---|
| Kaydırırken eski kare | Pencere küçük ya da çözme yetişmiyor: kare boyutunu küçült |
| Telefonda sekme yenileniyor | Pencere yok, bütün kareler çözülmüş |
| İlk çizimde sıçrama | `<img>` ve canvas farklı `object-fit` ya da farklı kare |
| Kenarda beyaz hale | Saydam kare, beyaz zemin üstünde çözülüp sıkıştırılmış; RGBA WebP üret |
| Tek dosya çıktı | ffmpeg `%03d.webp` adını hareketli WebP sayar: `-f image2` ver |

Kaynaklar: https://github.com/mdn/content (createImageBitmap, ImageBitmap, canvas) · https://github.com/mdn/browser-compat-data · bu depoda 60 kareyle tarayıcı sınaması.
