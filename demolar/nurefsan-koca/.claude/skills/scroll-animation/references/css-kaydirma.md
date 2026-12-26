# CSS ile kaydırma: sticky ve scroll-driven animations

## Sticky
Çalışması için:
- Yapıştığı üst öğe daha uzun olmalı; sahne kadar değil, **kaydırma mesafesi** kadar.
- Aradaki hiçbir üst öğede `overflow: hidden | auto | scroll` olmamalı: sticky en yakın kaydırma kabına yapışır. `overflow: clip` kaydırma kabı değildir, bozmaz (Chrome 90, Firefox 81, Safari 16).
- Izgara çocuğuysa `align-self: start`.

```css
.sahne { height: 260svh; }
.sahne-ic { position: sticky; top: 0; height: 100svh; overflow: clip; }
```
`svh`: adres çubuğu açıkken görünen yükseklik; çubuk kapanınca sıçramaz (Chrome 108, Firefox 101, Safari 15.4). `vh` = `lvh`.

## Kaydırmaya bağlı CSS animasyonu
Ana iş parçacığı meşgulken de akar (yalnızca `transform` ve `opacity`), kitaplık istemez. Destek: Chrome 115, Safari 26, Firefox 159 (Ekim 2026). Yeni yaygınlaştığı için **ek güzellik** olarak yaz; yokluğunda içerik görünür kalmalı.

```css
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    .tirnak {
      animation: sun linear both;
      animation-timeline: view();              /* animation kısaltmasından SONRA yaz; kısaltma sıfırlar */
      animation-range: entry 10% cover 40%;
    }
  }
}
@keyframes sun { from { opacity: 0; transform: translateY(24px) rotate(-4deg); } }
```

- `scroll()` bütün kabın ilerlemesi, `view()` öğenin ekrandan geçişi.
- `entry` girerken, `exit` çıkarken, `cover` ilk pikselden son piksele, `contain` tamamen görünürken.
- Üst sahneyi alt öğelere bağlamak: `.sahne { view-timeline: --sahne; }` → çocukta `animation-timeline: --sahne; animation-range: contain 0% contain 100%`.
- `animation-duration` anlamsızdır ama `auto` dışında bir şey yazma.

## GSAP mi CSS mi
| | CSS | GSAP |
|---|---|---|
| Canvas karesi | Hayır | Evet |
| Yetişme (`scrub: 0.6`) | Hayır | Evet |
| Boyut | 0 KB | 43 KB |
| Birden çok öğe, tek çizelge | Zor | Kolay |

Aynı öğeyi ikisine birden verme.

## Görününce bir kez
```ts
export function gorununce(kok: ParentNode, secici: string) {
  const io = new IntersectionObserver((l) => l.forEach((e) => {
    if (e.isIntersecting) { e.target.setAttribute("data-gorundu", ""); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -12% 0px" });
  kok.querySelectorAll(secici).forEach((el) => io.observe(el));
  return () => io.disconnect();
}
```
Gizleme kuralını yalnızca JS çalışıyorsa uygula (`html[data-js]`); betik yüklenmezse içerik kaybolmasın.

Kaynaklar: https://github.com/mdn/content · https://github.com/mdn/browser-compat-data (Aralık 2026)
