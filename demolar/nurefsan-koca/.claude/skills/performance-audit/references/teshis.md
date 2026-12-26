# Teşhis

İçindekiler: Eşikler · Kare bütçesi · LCP · CLS · Uzun iş · Bellek · Sızıntı sınaması · Kaynaklar

## Eşikler (iyi / kötü)
| LCP | INP | CLS | FCP | TTFB |
|---|---|---|---|---|
| 2,5 / 4 sn | 200 / 500 ms | 0,1 / 0,25 | 1,8 / 3 sn | 0,8 / 1,8 sn |

Saha değerlendirmesi ziyaretlerin %75'lik dilimine bakar. 50 ms üstü iş "uzun iştir".

## Kare bütçesi
60 Hz'de 16,7 ms; tarayıcının payı düşünce sana ~10 ms. 120 Hz ekranda yarısı. Kaydırma karesinde yapılabilecek: bir `drawImage` ya da birkaç `transform`.

## LCP
- Aday: `<img>`, video posteri, arka plan görseli, metin bloğu. Görünmez (`opacity: 0`) öğe sayılmaz; canvas aday listesinde geçmiyor. İlk kareyi `<img>` yapmanın nedeni bu.
- Şu an öğe bir Hero tırnağı (telefonda `t-aura0`, masaüstünde `t-krom0`).
- `fetchpriority="high"` en çok 1–2 görselde. `loading="lazy"` asla LCP'de.
- React'in bastığı görsel HTML'de yoktur, geç bulunur: gerekirse `index.html`'e `<link rel="preload" as="image">`.
- Açılış animasyonu LCP öğesini saydam başlatıyorsa LCP, animasyon kadar gecikir.

## CLS
- `transform` kayma sayılmaz; `top`, `height`, `margin` sayılır.
- Kullanıcı girişinden sonraki 500 ms sayılmaz.
- Görselde `width`/`height` ya da `aspect-ratio`. Tembel bölümde sabit yükseklikli yer tutucu.

## Uzun iş
- Okuma sonra yazma: döngüde `getBoundingClientRect` + stil yazımı düzeni her turda yeniden hesaplatır.
- Bölmek için `scheduler.yield()` (Chrome 129, Firefox 142; Safari yok) ya da `setTimeout(0)`.
- `will-change` son çaredir; her katman ekran boyutu × 4 bayt bellek ister.
- `content-visibility: auto` alttaki bölümlerde boyamayı erteler (Chrome 85, Firefox 125, Safari 26), ama tahmini yükseklik ScrollTrigger konumlarını kaydırır: sinematik sahnenin **üstünde** kullanma.

## Bellek
Çözülmüş kare = en × boy × 4. Canvas da aynı hesap: 1290×2796 tam ekran canvas 14 MB.
WebGL: `renderer.info.memory`. Bitmap: `KareDizisi.durum().cozulmus`.

## Sızıntı sınaması
Ana sayfa `#/hesabim`'da sökülür; en kolay sızıntı buradadır.
```js
// Playwright: 10 kez git-dön, düğüm ve dinleyici sayısı artmamalı
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
const say = async () => {
  await cdp.send("HeapProfiler.collectGarbage");
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.filter((m) => ["Nodes", "JSEventListeners", "JSHeapUsedSize"].includes(m.name)).map((m) => [m.name, m.value]));
};
const gez = async (n) => { for (let i = 0; i < n; i++) for (const h of ["#/hesabim", ""]) { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(250); } };
await gez(2); const once = await say();   // ilk turlar önbelleği ısıtır
await gez(10); const sonra = await say();
console.log(once, sonra);
```
Kabul: dinleyici sayısı aynı, düğüm ±%5. ImageBitmap ve GPU belleği bu ölçüde **görünmez**: `createImageBitmap` ve `close` çağrılarını sayan bir sarmalayıcıyla ölç.

Kaynaklar: https://github.com/GoogleChrome/web-vitals · https://github.com/mdn/content · https://github.com/mdn/browser-compat-data. web.dev metinleri depo kopyasından okundu (2023); siteden doğrulanmadı.
