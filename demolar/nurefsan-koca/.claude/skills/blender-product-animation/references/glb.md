# Web için GLB

## Hedef
≤ 12 bin üçgen, ≤ 600 KB, en çok 2 malzeme, dokular 1024 px WebP. Tek tırnak.

## Geometri
`Nail.mesh(fn, mat, nu, nt)`: ızgarayı sen seçersin. Varsayılan 90×230 + kalınlık ≈ 84 bin üçgen; `nu=24, nt=70` 7.096 üçgen, 129 KB (dokusuz, sıkıştırmasız) verdi ve siluet pürüzsüz kaldı. Yüksek ağı `DECIMATE` ile ezmek yerine düşük ızgarayla baştan üret: kromda düzensiz üçgen yansımada görünür.

Kabartma desen ayrı nesnedir; küçük küreler (`dot`, 48×24) üçgeni hızla doldurur: web için 16×8.

## Malzeme
- Dışa aktarıcı Principled'ın sade değerlerini ve görüntü dokularını taşır. Voronoi, gürültü, renk rampası, köşe özniteliği bağları **taşınmaz**: dokuya pişir (bake).
- Taşınanlar: Coat → `KHR_materials_clearcoat` (denendi), Thin Film → iridescence, Sheen, IOR, Specular, Anisotropic.
- Desen: UV aç, `bpy.ops.object.bake(type="EMIT")`. Rengi geçici olarak Emission'a bağlamak ışıksız temiz renk verir. `DIFFUSE` pişirmede metalik alan siyah çıkar.
- Pürüzlülük ve metallik tek doku: yeşil = pürüzlülük, mavi = metallik (glTF düzeni). Renk uzayı `Non-Color`.
- Pişirme de bir render işlemidir: **onay ister**.

## Dışa aktarma
```python
import addon_utils; addon_utils.enable("io_scene_gltf2")   # bpy modülünde kapalı gelebilir
bpy.ops.export_scene.gltf(filepath="out/tirnak.glb", export_format="GLB", use_selection=True,
    export_apply=True,            # SOLIDIFY uygulansın; varsayılan False
    export_animations=False, export_yup=True, export_image_format="WEBP")
```
Eksen: Blender'da tırnak Z boyunca dik, ön yüz −Y. Dışa aktarınca Y yukarı, ön yüz +Z: izleyici kamerası +Z'de, dönüş gerekmez.

## Sıkıştırma
`@gltf-transform/cli` (MIT) ile meshopt; geliştirme bağımlılığıdır, kurulumu onay ister. 200 KB altındaki dosyada kazanç küçüktür, atla. Draco kullanma: ayrı çözücü dosyası indirir.

## Denetim
- `sum(len(p.vertices) - 2 for p in mesh.polygons)` ile üçgen say (değiştirici uygulanmış ağda).
- `cinematic-web/assets/tirnak-izleyici.ts` ile aç, `bilgi()` yaz, `t-krom0.webp` ile yan yana koy.
