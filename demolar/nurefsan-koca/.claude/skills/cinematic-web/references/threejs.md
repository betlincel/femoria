# Three.js: tek tırnak izleyicisi

İçindekiler: Ne zaman · Boyut · Malzeme · Ortam · Renk · Çizim döngüsü · Dokunma · Temizlik · GLB · WebGPU · React Three Fiber · Sınama · Kaynaklar

Sürüm: r188 (0.188.0, MIT). Sınıflar ayda bir değişebilir; farklı sürüm kuruluysa göç notlarına bak.

## Ne zaman
Yalnızca kullanıcı tırnağı çeviriyorsa. Sayfada **bir** WebGL bağlamı; galeriye 15 tane değil, seçilen tasarım tek izleyicide değişir. "3B gör" düğmesine basılınca `import()`.

## Boyut
Ölçüldü (Vite, gzip): izleyici + three + GLTFLoader + meshopt ≈ 168 KB. Giriş paketine girerse bütçe tek başına aşılır.

## Malzeme
- `MeshPhysicalMaterial`, `MeshStandardMaterial`'dan piksel başına pahalıdır; ek etkiler (kaplama, yanardönerlik, sheen) sıfırken kapalıdır. Krom için `MeshStandardMaterial` yeterli; oje için `clearcoat: 1, clearcoatRoughness: .02`.
- Metal ortam haritası olmadan **siyahtır**.
- Yanardönerlik kalınlığı: r187'den beri `iridescenceThicknessMinimum/Maximum`; `iridescenceThicknessRange` kullanımdan kalkıyor.
- Işık kaynağı eklemeden, yalnızca ortamla başla. `DirectionalLight` kromda küçük sert bir nokta bırakır.

## Ortam
`krom-studyo.ts` şeritli küreyi kurar, `PMREMGenerator.fromScene(sahne, 0.02)` doku üretir, `scene.environment`'a verilir.
- Üretilen render hedefini **sen** bırakırsın: `generator.dispose()` onu bırakmaz.
- Hazır `RoomEnvironment` nötrdür ama oda gibi yansır; marka kromu için kendi stüdyon.
- HDRI indirme: yüzlerce KB ve yabancı bir mekânın yansıması.

## Renk
- Çıktı sRGB (varsayılan). Renk dokusunda `colorSpace = SRGBColorSpace`; normal, pürüzlülük, metallik dokuda verme. `GLTFLoader` kendisi yapar.
- `NeutralToneMapping`: Blender render'larıyla aynı (`Khronos PBR Neutral`). Varsayılan `NoToneMapping` parlak panelleri keser.

## Çizim döngüsü
Sürekli döngü yok; değişince bir kare çizilir (`iste()`). Duran izleyici pil yemez. Dönüş animasyonu varsa, bitince durur ve ekran dışında çalışmaz.
`setPixelRatio(Math.min(devicePixelRatio, 2))`: oran 3 olan telefonda 9 kat piksel gerekir.

## Dokunma
- `OrbitControls` canvas'a `touch-action: none` yazar: kullanıcı tırnağın üstünden sayfayı kaydıramaz. Bu yüzden izleyici kendi yatay sürüklemesini yazar, `touch-action: pan-y`.
- `pointercancel` dinlenmeli: tarayıcı dikey kaydırmaya geçince gelir.
- Tekerlekle yakınlaştırma yok; sayfa kaydırmasını çalar.
- Görünür "Sola çevir" ve "Sağa çevir" düğmeleri `don(±0.4)` çağırır (WCAG 2.5.7). Canvas `tabindex="0"`, `role="img"`, `aria-label="Krom tırnak, 3B görünüm"`.

## Temizlik
Sahneden çıkarmak belleği bırakmaz. `bosalt()` geometri, malzeme, doku; ayrıca ImageBitmap `close()`. Sonra ortam hedefi, sonra `renderer.dispose()`. Kanıt: `bilgi()` → geometri 0, doku 0.

## GLB
≤ 12 bin üçgen, ≤ 600 KB, üretimi `blender-product-animation/references/glb.md`. `nlib.py`'nin tırnağı olduğu gibi ~84 bin üçgendir: doğrudan kullanma. 24×70 ızgara + kalınlık 7 bin üçgen verdi, silueti pürüzsüzdü.
Sıkıştırma: meshopt (`setMeshoptDecoder`). Draco ayrı bir çözücü dosyası ister.

## WebGPU
`WebGPURenderer` WebGL2'ye düşebilir, ama başlatması eşzamansız, `ShaderMaterial` ve `EffectComposer` çalışmaz. Tek tırnak için kazancı yok: `WebGLRenderer`.

## React Three Fiber
Kurma. 9.8.2 sürümü React'i `<19.4` ile sınırlar, tek nesne için ek paket getirir. Düz three + `useEffect` temizliği yeter.

## Sınama
Sunucuda ekran kartı yoksa Chromium'u yazılımla aç:
```js
chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
```
Görüntü doğru, **hız ölçümü anlamsızdır**. Görüntüyü mevcut `t-krom0.webp` ile yan yana koy.

Kaynaklar: https://github.com/mrdoob/three.js (r188 `docs/pages`, `manual`, `src`) · bu depoda tarayıcı sınaması.
