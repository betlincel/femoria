# Hazır istemler

Hepsi başlangıç taslağıdır; **henüz hiçbir modelde çalıştırılmadı**. İlk denemeden sonra burada düzelt.

## 1. Krom birleşir, badem tırnak olur (16:9, 6 sn)
```
One single continuous unbroken shot, no cuts. Locked-off camera, 85mm product lens look, eye level.
A loose horizontal ribbon of mirror-polished liquid chrome floats in the center of the frame. Over the
whole shot it slowly gathers under high surface tension into one tall almond-shaped press-on nail standing
upright, tip pointing up. The metal moves like mercury: heavy, smooth, no splashes, no droplets flying off.
Studio lighting for reflective metal: large white softboxes on both sides, a thin black horizon band and
two narrow black flags reflected in the chrome, neutral grey reflections only. Pure white seamless
background, constant exposure. Crisp frames, minimal motion blur, constant speed. In the last second the
nail is completely still. The frame contains no text, no logos, no hands and no colored light.
```

## 2. Krom perde (ilk + son kare, 5 sn)
İlk kare: Blender'dan, ekranı kaplayan krom yüzey. Son kare: krom üst kenara çekilmiş, altı beyaz.
```
One single continuous unbroken shot, no cuts, camera locked. The sheet of liquid chrome covering the
frame peels upward and drains toward the top edge, revealing plain white below. The lower edge of the
metal forms slow rounded lobes. Neutral black, white and grey reflections. Constant speed. No text.
```

## 3. Kedi gözü makro (9:16, 5 sn, kendi oynayan)
```
One single continuous unbroken macro shot, no cuts. A single almond nail with deep rose cat-eye polish
lies on a light grey surface, filling two thirds of the vertical frame. A soft narrow band of light inside
the polish glides slowly from left to right across the nail and back to its starting position, as if a
magnet were passing underneath. The nail and camera do not move. Fine metallic particles sparkle only
inside the band. Large soft top light, clean glossy highlight along the length of the nail. Background is
plain light grey. The final frame matches the first frame. No hands, no text.
```
Döngü için: son kare = ilk kare. İlk + son kare alan modelde ikisine **aynı görseli** ver.

## 4. Taslağı düzelt (Omni, çok turlu)
```
Make the chrome reflections neutral grey instead of blue. Keep everything else the same.
```
Tek turda tek değişiklik. Bozulursa bir önceki etkileşimden dallan.

## Sorun → değişiklik
| Görülen | Değiştir |
|---|---|
| Kesme yapıyor | İlk cümleyi tekrar et, zaman damgalarını kaldır |
| Krom mavi | `neutral grey reflections only, no sky, no colored light` |
| Krom gri plastik | Odayı tarif et: softbox + siyah bant |
| Sıvı sıçrıyor | `high surface tension, like mercury`, eylemi yavaşlat |
| Tırnak sayısı değişiyor | Tek tırnağa in; beşliyi Blender'da yap |
| Kamera geziniyor | `Locked-off camera on a tripod` ve diğer kamera sözlerini sil |
| Yazı beliriyor | `The frame contains no text.` |

## Zeminden ayırma
Beyaz zeminde krom **ayıklanamaz**: metal beyazı yansıtır, delik açılır. Seçenek: sayfa zemini de tam beyazsa hiç ayıklama; son ton farkını `mix-blend-mode: multiply` ile kapat (krom biraz koyulaşır, denenmeli). Saydamlık şartsa Blender kullan.
