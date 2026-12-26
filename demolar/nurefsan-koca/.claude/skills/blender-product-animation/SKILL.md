---
name: blender-product-animation
description: Produces 3D product imagery for the Nurefşan Koca Beauty site with the Blender 5.2 Python API (bpy) - liquid chrome simulation without fluid solver, nail models, metal and polish materials, studio lighting, camera animation, transparent image sequences for scroll, and web-ready GLB export. Use when the user mentions "Blender", "render", "3D", "sıvı krom", "sıvı metal", "tırnak modeli", "GLB", "görüntü dizisi üret", or when editing files under uretim/. Rendering needs explicit user approval; planning, scripting and dry checks do not.
---

# Blender ürün animasyonu

**Render onay ister.** Betik yazmak, render'sız denetlemek ve süre hesaplamak serbest. Mevcut görselleri (`src/assets/`) ezme; yeni ad ver.

## Ortam
- Python 3.13, `bpy==5.2.6`, `pillow`. Blender uygulaması gerekmez. `uretim/` içinde çalıştır.
- Var olanı kullan: `lib.py` (`reset, mat, area, cam, render`), `nlib.py` (`Nail`, `make`, `studio`, `lights`). Yeni kitaplık yazma, buna ekle.
- Ekran kartı olmayan sunucuda sahne karesi 40–70 sn sürdü. 90 kare × 2 kadraj ≈ 2–3,5 saat. Kullanıcıya **render'dan önce** bu hesabı söyle.

## İş akışı
```
[ ] 1 Çekim listesi var (visual-director): kadraj, süre, ilk ve son kare
[ ] 2 Hareketi render'sız sına: topoloji, hız, boş kare
[ ] 3 Tek kare, düşük örnek: biçim ve ışık. Görseli AÇ ve bak
[ ] 4 5 anahtar kare (0, %25, %50, %75, 100), %50 boyut → tarayıcıda dene
[ ] 5 Süre hesabı + kullanıcı onayı
[ ] 6 Tam dizi: numaralı PNG, kaldığı yerden devam edebilir
[ ] 7 Kare tutarlılık denetimi → WebP → performance-audit bütçesi
```
3. ve 4. adımı atlama: ışık hatası 90 karede düzeltilmez.

## Sıvı krom
Akışkan çözücü (FLUID) kullanma: yavaş, kareler sırayla hesaplanır, sanat yönü verilemez. Onun yerine **konumu formülle belli damlalar → SDF ızgarası → ağ**.

Çalışan örnek: [scripts/sivi_krom.py](scripts/sivi_krom.py)
```bash
python .claude/skills/blender-product-animation/scripts/sivi_krom.py --adim 6
```
Render almaz; 15 karede birkaç saniye sürdü. Tek parçadan beş parçaya ayrılmayı, boş kareyi ve damla hızını ölçer.

Reçete, metaball karşılaştırması, akışkan görünme kuralları: [references/sivi-metal.md](references/sivi-metal.md). Sıvı içeren her işte oku.

## Başvurular
- Blender 5.2 API: değişenler, adlar, varsayılanlar, animasyon verisi: [references/bpy-5.md](references/bpy-5.md). **bpy kodu yazmadan önce oku**: eski örneklerdeki `action.fcurves` artık yok.
- Dizi render'ı, gürültü, devam ettirme, WebP: [references/dizi-render.md](references/dizi-render.md).
- Web için GLB: [references/glb.md](references/glb.md).
- Işık ve malzeme değerleri: `visual-director/references/isik-malzeme.md`.

## Render öncesi denetim
[scripts/sahne_denetle.py](scripts/sahne_denetle.py): motor, kamera, saydamlık, dosya biçimi, sekme sayısı, netlik nesnesi. Üretim betiğinde render'dan hemen önce `denetle(scene, seffaf=True)`.

## Kabul ölçütleri
- [ ] Kare, 200 px'te krom olarak okunuyor; `t-krom0.webp` ile aynı ailede
- [ ] Ardışık karelerde gürültü ya da leke titremiyor
- [ ] Zemin saydam, kenarda beyaz ya da siyah hale yok
- [ ] İlk ve son kare çekim listesindeki kadraja ±2 px oturuyor
- [ ] Kare sayısı tam, hepsi aynı boyut, atlama yok
- [ ] Betik `uretim/` içinde, tek komutla aynı kareyi yeniden üretiyor
- [ ] `out/` commit edilmedi
