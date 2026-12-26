# Mikro etkileşim kalıpları

İçindekiler: 1 Işık süpürme · 2 Basma · 3 Eğim · 4 Kedi gözü · 5 Oje sürme · 6 Sıvı birleşme · 7 Eşleşen geçiş · 8 Gün seçimi · 9 Sürükleme ve düğme · 10 Yükleniyor · Sınama

Hepsi bağımlılıksızdır. Sınıf adları örnektir.

## 1. Krom ışık süpürmesi
Kutu durur, ışık geçer. `background-position` her karede boyar; küçük yüzeyde (düğme, rozet) sorun değildir, tam genişlikte kullanma.
```css
.krom { background: var(--krom) 0 0 / 220% 100%; transition: background-position .7s var(--out); }
@media (hover: hover) { .krom:hover { background-position: 100% 0; } }
```

## 2. Basma
```css
.btn { transition: scale .12s var(--out); }
.btn:active { scale: .97; }
```
Tıklama işi animasyonu **beklemez**.

## 3. İşaretçiyi izleyen eğim
Yalnızca ince işaretçi. Olay başına iş yok; kare başına bir yazma.
```ts
export function egim(el: HTMLElement, derece = 8) {
  if (!matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return () => {};
  const c = new AbortController(); let x = 0, y = 0, raf = 0;
  const yaz = () => { raf = 0; el.style.setProperty("--rx", `${-y * derece}deg`); el.style.setProperty("--ry", `${x * derece}deg`); };
  const iste = () => { raf ||= requestAnimationFrame(yaz); };
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect(); // kare başına bir okuma yeterli değilse girişte sakla
    x = (e.clientX - r.left) / r.width - .5; y = (e.clientY - r.top) / r.height - .5; iste();
  }, { signal: c.signal });
  el.addEventListener("pointerleave", () => { x = y = 0; iste(); }, { signal: c.signal });
  return () => { c.abort(); cancelAnimationFrame(raf); };
}
```
```css
.egim { perspective: 700px; }
.egim > img { transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); transition: transform .35s var(--out); }
```
`perspective` üst öğede: eğilen öğe algılama alanını değiştirmez, titreme olmaz.

## 4. Kedi gözü: mıknatısı gezdir
Nail art'a özgü an: gerçekte mıknatısla yapılan ışık bandı, parmağı izler. Tırnağın maskesi, kendi görselinin alfa kanalıdır.
```css
.kedi { position: relative; }
.kedi::after { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(105deg, transparent 38%, #ffffffb3 50%, transparent 62%) calc(var(--x, .5) * 100%) 0 / 260% 100%;
  mask: var(--gorsel) center / contain no-repeat; mix-blend-mode: soft-light; }
```
`--x`'i pointermove (fare) ya da yatay sürükleme (dokunmatik, `touch-action: pan-y`) yazar. Klavyede odaklanınca bir kez soldan sağa geçer.
Engel: `t-kedi*` görsellerinde bant zaten işlenmiştir, gezen bant ikinci bir bant olur. Önce bantsız bir taban görsel üretilmeli (`nlib.py`; render onayı ister).

## 5. Oje sürme
Renk seçilince yeni renk tırnağın dibinden ucuna sürülür.
```css
.renk { clip-path: inset(100% 0 0 0); transition: clip-path .55s var(--inout); }
.renk[data-surulu] { clip-path: inset(0); }
```
Üstteki katman bitince alttaki kaldırılır; aksi hâlde katman birikir.

## 6. Sıvı birleşme (metaball görünümü)
Yalnızca düz renkli, **küçük** (≤ 300×300 px) alan. SVG filtresi her karede yeniden hesaplanır; krom yansıma vermez. Gerçek sıvı krom için görüntü dizisi.
```html
<svg width="0" height="0" aria-hidden="true"><filter id="sivi">
  <feGaussianBlur in="SourceGraphic" stdDeviation="8"/>
  <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"/>
</filter></svg>
```

## 7. Eşleşen geçiş: seçilen tırnak takvime gider
```ts
export function gecis(degistir: () => void) {
  const az = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (az || !("startViewTransition" in document)) return degistir();
  document.startViewTransition(() => flushSync(degistir)); // react-dom: DOM aynı anda güncellensin
}
```
- `view-transition-name` aynı anda **tek** görünür öğede olur; iki öğede varsa geçiş atlanır.
- `goBook` kaydırma yapar. Geçiş ve yumuşak kaydırma aynı anda çalışırsa kayar: geçiş yalnızca aynı ekrandaki değişim için.

## 8. Gün seçimi
Mevcut: `src/lib/dust.ts`, `puff()`. 26 parçacık, 750 ms, yalnızca seçimde. İkinci bir kutlama efekti ekleme. Seçim durumu renk **ve** biçimle belli olur, efekt yalnızca süstür.

## 9. Sürükleme ve düğme
Sürüklenen her şeyin düğmesi vardır (WCAG 2.5.7): 3B tırnağın altında "sola çevir / sağa çevir", karşılaştırma sürgüsünde `<input type="range">`.

## 10. Yükleniyor
300 ms'den kısa sürüyorsa hiçbir şey gösterme. Uzunsa ilk karenin kendisi durur; dönen halka yok. Kare dizisi inmeden kullanıcı kaydırırsa inen en yakın kare çizilir.

## Sınama
| Dene | Beklenen |
|---|---|
| 1 sn'de 5 kez gir-çık | Son konumdan devam, birikme yok |
| Dokunup sayfayı kaydır | Hover takılı kalmaz, sayfa kayar |
| Tab ile gez | Aynı geri bildirim, sıra mantıklı |
| Azaltılmış hareket | Kayma yok, seçim belli |
| Hesap sayfasına git, dön | Dinleyici sızmaz (3 numaralı kalıbın dönüşünü çağır) |

## Tarayıcı desteği (browser-compat-data, Aralık 2026)
| Özellik | Chrome | Firefox | Safari |
|---|---|---|---|
| `document.startViewTransition` | 111 | 144 | 18 |
| `linear()` | 113 | 112 | 17.2 |
| `mask` (öneksiz) | 120 | 53 | 15.4 |
| `@starting-style` | 117 | 129 | 17.5 |
| ayrı `translate/rotate/scale` | 104 | 72 | 14.1 |
