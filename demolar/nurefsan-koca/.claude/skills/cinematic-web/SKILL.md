---
name: cinematic-web
description: Builds complete cinematic scenes for the Nurefşan Koca Beauty site and coordinates the other project skills - choosing between image sequence, live 3D, video and CSS; canvas image sequence player; lazy Three.js nail viewer; scene-to-scene transitions; mobile and still-image fallbacks; booking integration. Use when the user asks to build or fix a "sinematik sahne", "sıvı krom sahnesi", "Apple tarzı kaydırma", "image sequence", "görüntü dizisi", "canvas", "3D tırnak", "Three.js", "GLB", "tırnağı döndür", or an immersive hero or transition. Start here when a task spans design, rendering and code.
---

# Sinematik sahne kurulumu

Bir sahneyi fikirden çalışan bileşene götürür. Uzmanlık işini ilgili skill'e bırakır, parçaları birleştirir.

**Önce denetle:** CLAUDE.md "Bekleyen onaylar". Kod, paket ve render ayrı ayrı onay ister. Onay yoksa çıktı bir plandır.

## 1. Tekniği seç
| Soru | Cevap evetse |
|---|---|
| Kullanıcı nesneyi **kendisi** çeviriyor mu? | Canlı Three.js. Sayfada yalnızca bir yerde |
| Işık, yansıma, sıvı gerçekçi mi olmalı ve kaydırmaya mı bağlı? | Canvas görüntü dizisi |
| Kaydırmadan bağımsız, kendi oynayan kısa döngü mü? | `<video muted playsinline loop>`, ≤ 5 sn ya da durdurma düğmesi |
| Yalnızca konum, saydamlık, kırpma mı? | CSS veya GSAP; görsel üretme |

Neden sıvı krom canlı 3B değil: akan metalde topoloji değişir ve yakın öğeler birbirini yansıtır. Tarayıcıda ortam haritası kendini yansıtmaz; telefonda pahalıdır.
Neden `video.currentTime` değil: kaydırmayla ileri geri sarma anahtar karelere takılır; kare dizisi her karede bellidir.

## 2. İş akışı
```
[ ] visual-director     çekim listesi, kullanıcı onayı
[ ] motion-design       kaydırma aralıkları, kademe
[ ] blender-product-animation | video-prompt   önce 5 kareyle küçük deneme, sonra tam dizi
[ ] cinematic-web       bu dosya: kare dizisi / 3B / yedekler
[ ] scroll-animation    kaydırma bağı
[ ] performance-audit   butce.mjs + olc.cjs
[ ] randevu akışı       sahnenin her noktasından "Randevu al"
```
Küçük deneme şarttır: kareler tarayıcıda, gerçek boyutta kaydırılmadan tam dizi üretilmez.

## 3. Parçalar
- **Kare dizisi:** [assets/kare-dizisi.ts](assets/kare-dizisi.ts), bağımlılıksız, 60 kare ile sınandı (çözülmüş kare sayısı hiç 15'i aşmadı, sökülünce sıfırlandı). Kullanım, kare sayısı hesabı, dosya düzeni: [references/canvas-kare-dizisi.md](references/canvas-kare-dizisi.md).
- **3B tırnak izleyici:** [assets/tirnak-izleyici.ts](assets/tirnak-izleyici.ts) + [assets/krom-studyo.ts](assets/krom-studyo.ts), three r188 ile sınandı. Kurallar, bellek, WebGPU kararı: [references/threejs.md](references/threejs.md). 3B'ye dokunmadan önce oku.
- **Kaydırma bağı:** `scroll-animation/assets/SinematikSahne.tsx`.
- **Sahneler arası geçiş, sayfa ritmi:** [references/gecis-ve-anlati.md](references/gecis-ve-anlati.md).

`assets/` dosyaları kaynaktır: `src/`'ye **kopyala**, sonra uyarla. `src/`'den skill klasörüne import yapma.

## 4. Katmanlı yedek
Her sahne aşağıdan yukarı kurulur; üst katman yoksa alttaki eksiksiz çalışır.
1. HTML: başlık, düğme, ilk kare `<img>`. JS yokken tam.
2. Azaltılmış hareket, `build:tek`: aynı şey, normal yükseklik.
3. Telefon: kısa dizi (≤ 60 kare), 720 px.
4. Masaüstü: uzun dizi (≤ 90 kare), 1280 px.
5. İsteğe bağlı 3B: düğmeye basınca yüklenir. WebGL yoksa ya da bağlam kaybolursa sabit görsele döner.

`navigator.connection.saveData` ve `deviceMemory` yalnızca Chrome'da var: varsa dizi yerine 2. katmanı seçmek için kullan, yokluğuna anlam yükleme.

## 5. Bu projenin kuralları
- Sahnedeki her tırnak gerçek bir `treatmentId` taşır ve `onBook({ treatmentId })` çağırır. Canvas `aria-hidden`; tıklanan şey üstündeki gerçek `<button>`'dır.
- LCP öğesi ilk kare `<img>`'dir, canvas değil. `loading="lazy"` verme.
- Canvas ve `<img>` aynı kutu ve aynı `object-fit`; geçişte 1 px bile kayma görünür.
- Bölüm `React.lazy` ile gelirse yer tutucu **aynı yükseklikte**.
- `w-*` fotoğrafları doku veya kare kaynağı olmaz; yalnızca 2B maske, kırpma, kaydırma.

## Kabul ölçütleri
- [ ] JS kapalı, azaltılmış hareket, WebGL kapalı: üçünde de içerik ve randevu çalışıyor
- [ ] İlk kare ile canvas'ın ilk çizimi arasında görünür sıçrama yok
- [ ] `durum().cozulmus` pencere sınırını aşmıyor; `#/hesabim`'a geçince canvas 0×0, bitmap kalmıyor
- [ ] 3B kodu giriş paketinde değil (`butce.mjs` "tembel JS" satırında görünür)
- [ ] Kaydırırken ağ yavaşsa boş canvas değil, en yakın kare görünüyor
- [ ] Çekim listesindeki bitiş karesi ile gerçek sayfa öğesi örtüşüyor
- [ ] Bütçe içinde, randevu akışı baştan sona çalışıyor
