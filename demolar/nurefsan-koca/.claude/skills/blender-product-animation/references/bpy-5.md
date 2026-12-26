# bpy 5.2: değişenler ve doğrulanmış adlar

İçindekiler: Eski örneklerde bozulanlar · Animasyon · Principled · Cycles · Render ve çıktı · Işık · Kamera · Kod kuralları

Hepsi yerel `bpy==5.2.6` üzerinde okundu. Başka sürümde yeniden denetle:
```bash
python -c "import bpy; m=bpy.data.materials.new('m'); m.use_nodes=True; print([i.name for i in m.node_tree.nodes['Principled BSDF'].inputs])"
```

## Eski örneklerde bozulanlar
| Eski | 5.2 |
|---|---|
| `action.fcurves` | Yok. Aşağıya bak |
| `Material.use_nodes = True` | Çalışır, uyarı verir; 6.0'da kalkacak |
| Principled `Clearcoat`, `Transmission`, `Emission` | `Coat Weight`, `Transmission Weight`, `Emission Color` + `Emission Strength` |
| `Specular` | `Specular IOR Level` (.5) |
| Yalnız `Filmic` | `AgX`, `Khronos PBR Neutral`, `ACES 2.0` da var |

## Animasyon
`keyframe_insert` aynı. Eğrilere erişim katmanlı:
```python
from bpy_extras import anim_utils
o.keyframe_insert("location", frame=0)
ad = o.animation_data
kutu = anim_utils.action_get_channelbag_for_slot(ad.action, ad.action_slot)
for fc in kutu.fcurves:
    for k in fc.keyframe_points: k.interpolation = "LINEAR"   # kaydırma dizisi: eşit aralık
```
- Eğri türleri: `CONSTANT, LINEAR, BEZIER, SINE, QUAD, CUBIC, QUART, QUINT, EXPO, CIRC, BACK, BOUNCE, ELASTIC`; `easing`: `AUTO, EASE_IN, EASE_OUT, EASE_IN_OUT`.
- Çoğu sahnede anahtar kare yerine **karenin fonksiyonu** daha iyi: `for f in …: ayarla(f); render`. Paralelleşir, test edilir.
- Kamera hedefi: `TRACK_TO` ya da `DAMPED_TRACK` kısıtı, boş nesneye. Yol: `FOLLOW_PATH`.

## Principled girdileri
Base Color, Metallic (0), Roughness (.5), IOR (1.5), Alpha, Diffuse Roughness, Subsurface Weight / Radius / Scale, Specular IOR Level (.5), Specular Tint, Anisotropic, Transmission Weight, Coat Weight (0) / Roughness (.03) / IOR (1.5) / Tint / Normal, Sheen Weight …, Emission Color / Strength, Thin Film Thickness (0) / IOR (1.33).

`Base Color` doğrusal değer ister: `lib.srgb('#dd8ba2')` çevirir. Onaltılık rengi bölüp yazarsan pembe soluk çıkar.

## Cycles
| Alan | Varsayılan | Bu proje |
|---|---|---|
| `samples` | 4096 | 64 durağan; dizi için denemeyle 96–128 |
| `use_adaptive_sampling`, `adaptive_threshold` | açık, .01 | .02 |
| `use_denoising` | açık (OIDN) | açık |
| `max_bounces` / `glossy_bounces` | 12 / 4 | 8 / 4 |
| `sample_clamp_indirect` | 10 | 10 |
| `blur_glossy` | 1 | kromda .1–.3 dene: yansıma netleşir, nokta riski artar |
| `caustics_reflective` | açık | kapalı |
| `seed`, `use_animated_seed` | 0, kapalı | kapalı |

## Render ve çıktı
- `film_transparent = True`, `image_settings.color_mode = "RGBA"`, `file_format = "PNG"`.
- `use_persistent_data = True`: kareler arasında sahneyi bellekte tutar.
- `use_motion_blur` varsayılan kapalı; `motion_blur_shutter = .5` = 180°.
- `view_settings.view_transform = "Khronos PBR Neutral"` (`lib.reset` ayarlar). Ürün rengini en az değiştiren seçenek; değiştirirsen Three.js tarafını da değiştir.

## Işık
Alan ışığı: `shape` SQUARE, RECTANGLE, DISK, ELLIPSE; `energy` watt; `spread` π. Kromda alan ışığı **görünen bir dikdörtgendir**, biçimini tasarla.
Nesne görünürlüğü: `visible_camera`, `visible_glossy`, `visible_diffuse`. Siyah bayrak: kamerada kapalı, yansımada açık düzlem.
Işık bağlama: `light_linking.receiver_collection`.

## Kamera
`lens` 50, `sensor_width` 36, `dof.use_dof`, `dof.focus_object`, `dof.aperture_fstop` 2.8. Yardımcı: `lib.cam(loc, target, lens, fstop, focus)`.

## Kod kuralları
- `bpy.ops` bağlam ister ve yavaştır; veri API'sini (`bpy.data`) tercih et.
- Değişiklikten sonra ölçüm yapacaksan `view_layer.update()`; değiştirici uygulanmış ağ için `evaluated_depsgraph_get()`.
- Çok sayıda köşede `foreach_set`.
- Betik baştan sona, boş sahneden kurar (`reset`). `.blend` dosyası commit edilmez.
