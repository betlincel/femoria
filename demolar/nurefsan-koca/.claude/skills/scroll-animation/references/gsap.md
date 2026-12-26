# GSAP 3.15 ve ScrollTrigger başvurusu

İçindekiler: Lisans · Konumlar · scrub ve toggleActions · pin · Yenileme · Telefon · useGSAP · matchMedia · Dönüşümler · Sık hatalar · Resmî metindeki tutarsızlıklar · Kaynaklar

## Lisans
npm `license` alanı: "Standard 'no charge' license: https://gsap.com/standard-license". MIT değildir. Lisans metni bu ortamdan okunamadı; kurulumdan önce oku.

Boyut (Vite, gzip, ölçüldü): çekirdek 26,8 KB, ScrollTrigger ile 43,4 KB.

## Konumlar
`start: "<öğenin noktası> <ekranın noktası>"`.
- Varsayılan `start: "top bottom"` (pin varsa `"top top"`), `end: "bottom top"`.
- `"+=600"`: başlangıçtan 600 px sonra. `clamp(top bottom)`: sayfa başına ve sonuna taşmayı engeller (3.12+). İlk ekrandaki öğe için kullan, yoksa animasyon yarıdan başlar.
- Sticky sahne: `trigger: .sahne, start: "top top", end: "bottom bottom"` → ilerleme 0–1, tam yapışık kaldığı süre.

## scrub ve toggleActions
- `scrub: true` doğrudan bağlar, sayı saniye cinsinden yetişme süresidir.
- İkisi birlikte verilirse `scrub` kazanır, `toggleActions` işlemez.
- ScrollTrigger yalnızca **en üstteki** tween ya da zaman çizelgesine konur, çizelgenin içindeki tween'e değil.
- `scrub`'lı çizelgede `duration` süre değil **orandır**.
- `once: true`: bir kez çalışıp kendini kaldırır.

## pin
Bu projede sticky tercih edilir: yükseklik CSS'ten gelir, JS gecikse de düzen aynıdır. Yine de pin gerekirse:
- Sabitlenen öğenin kendisini canlandırma, çocuklarını canlandır.
- `pinSpacing` varsayılan açık; araya boşluk ekler ve alttaki `#randevu`'nun yerini değiştirir.
- `anticipatePin: 1`, hızlı kaydırmadaki sıçramayı azaltır (varsayılan 0).
- `containerAnimation` (yatay bölüm): ana tween `ease: "none"` olmalı; içindeki tetikleyicilerde pin ve snap çalışmaz.

## Yenileme
- Boyut değişince kendiliğinden, 200 ms bekleyerek hesaplar.
- Yazı tipi, görsel, tembel bileşen geldikten sonra elle: `ScrollTrigger.refresh()`.
- Tetikleyiciler sayfadaki **yukarıdan aşağı** sırayla yaratılmalı. Olmuyorsa `refreshPriority`: **büyük sayı önce** yenilenir.

## Telefon
- `ignoreMobileResize` dokunmatik cihazda varsayılan açık: genişlik aynıyken %25'e kadar yükseklik değişimi (adres çubuğu) yenileme tetiklemez.
- `fastScrollEnd: true`: 2500 px/sn üstünde bölümden çıkınca animasyonu bitirir.
- `normalizeScroll` kaydırmayı ana iş parçacığına alır. Kullanma: yavaş telefonda kaydırmanın kendisi takılır.

## useGSAP
```ts
gsap.registerPlugin(useGSAP, ScrollTrigger);            // modül düzeyinde, bir kez
const { contextSafe } = useGSAP(() => { /* … */ }, { scope: kok, dependencies: [x], revertOnUpdate: true });
const tikla = contextSafe(() => gsap.to(".tirnak", { y: -8 })); // sonradan çalışan kod da temizlenir
```
Bileşen sökülünce içeride yaratılan her şey geri alınır. Seçici dizeleri `scope` içinde aranır.

## matchMedia
```ts
const mm = gsap.matchMedia();
mm.add({ genis: "(min-width: 900px)", dar: "(max-width: 899px)", hareket: "(prefers-reduced-motion: no-preference)" }, (c) => {
  const { genis, hareket } = c.conditions as Record<string, boolean>;
  // …
  return () => { /* GSAP dışı temizlik */ };
});
```
- Nesnedeki sorgulardan **en az biri** tutarsa çalışır, biri değişince geri alıp yeniden kurar. `genis` + `dar` birlikte verilirse her ekranda çalışır.
- İçine ayrıca `gsap.context()` koyma.

## Dönüşümler
- `x, y, xPercent, yPercent, scale, rotation, autoAlpha` kullan. `autoAlpha: 0` → `visibility: hidden`, odaklanmayı da engeller.
- GSAP bir öğenin dönüşümünü alınca CSS `translate`, `rotate`, `scale` özelliklerini satır içi `none` yapar ve değerlerini kendi `transform`'una katar.
- İşaretçi izleme: `gsap.quickTo(el, "x", { duration: .4 })`. Her olayda yeni `gsap.to` yaratma.
- `from()` ve `fromTo()` ilk değeri **hemen** uygular (`immediateRender`). Çizelgede aynı özelliği iki kez `from` ile verirsen ikincisine `immediateRender: false`.
- `lagSmoothing` varsayılan 500/33: sekme arkadayken biriken süre atlanır.

## Sık hatalar
| Hata | Doğrusu |
|---|---|
| Her kart için ayrı ScrollTrigger | `ScrollTrigger.batch` ya da IntersectionObserver |
| `onUpdate` içinde `setState` | Doğrudan DOM veya canvas; React'e yalnızca eşik geçişini bildir |
| `onUpdate` içinde `getBoundingClientRect` | Kurulumda ölç, `onRefresh`'te yenile |
| CSS'te `transition: transform` + GSAP | Birini kaldır |
| İlk ekrandaki LCP öğesine `from({ autoAlpha: 0 })` | LCP gecikir; görünür başlat |

## Resmî metindeki tutarsızlıklar
- GreenSock'un kendi skill metni `refreshPriority` için "küçük olan önce" der. ScrollTrigger 3.15.1 kaynağı `refreshPriority * -1e6` ile artan sıralar, yani **büyük olan önce**. Kaynağa uyuldu.
- Aynı metnin bir örneğinde `Max.max` yazım hatası var. Kopyalama.

## Kaynaklar
- https://github.com/greensock/GSAP (3.15.1 `src/`, `types/`)
- https://github.com/greensock/gsap-skills (MIT) · https://github.com/greensock/react
- gsap.com bu ortamdan açılamadı.
