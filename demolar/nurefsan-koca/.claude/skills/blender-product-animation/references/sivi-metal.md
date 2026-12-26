# Sıvı metal

İçindekiler: Yöntem seçimi · SDF reçetesi · Akışkan görünmek · Metaball · Pürüz · Ölçüm

## Yöntem seçimi
| Yöntem | Artı | Eksi | Karar |
|---|---|---|---|
| Damla → SDF ızgarası (Geometry Nodes) | Pürüzsüz boyun, öngörülebilir süre, kare sırasız üretilebilir | Damla hareketini sen yazarsın | **Varsayılan** |
| Metaball → ağ → SMOOTH | `blob.py`'de zaten var | Yüksek yumuşatma ince ucu eritir | Durağan görsel |
| FLUID çözücü | Gerçek sıçrama | Sıralı hesap, disk, yönlendirilemez | Kullanma |
| Shape key | En hızlı | Topoloji değişemez: ayrılma yok | Yalnızca biçim değişimi |

## SDF reçetesi
`Mesh to Points → Points to SDF Grid → SDF Grid Fillet → SDF Grid Mean → Grid to Mesh → Shade Smooth → Set Material`

| Ayar | Değer | Etki |
|---|---|---|
| Voxel Size | .05 (varsayılan .3 çok kaba) | Küçüldükçe ayrıntı; süre küple artar |
| Fillet Iterations | 6 | İçbükey birleşimi doldurur: sıvı boynu |
| Mean Width / Iterations | 2 / 3 | Yüzey pürüzünü alır |
| Grid to Mesh Threshold | **0** | Varsayılan .1 yüzeyi şişirir |

- Damla başına yarıçap: noktada `FLOAT` öznitelik, `Named Attribute` ile Radius'a.
- Python düğüm türü adları: `GeometryNodePointsToSDFGrid`, `GeometryNodeSDFGridFillet`, `GeometryNodeSDFGridMean`, `GeometryNodeGridToMesh`. `GeometryNodeGridToMesh` çıktısı düz gölgelidir, Shade Smooth şart.
- Tırnağa dönüşmek için: tırnak ağı → `Mesh to SDF Grid`, sonra iki ızgaranın karışımı. Bu adım bu projede **henüz denenmedi**.

## Akışkan görünmek
Cıva gibi: yüksek yüzey gerilimi, ağır, az sönümlü değil **çok** sönümlü.
1. **Boyun.** Ayrılma anında damlalar arasında incelen köprü olmalı. Aniden kopuyorsa Fillet artır ya da damla sayısını artır.
2. **Kademe.** Hepsi aynı anda gitmez. Orta önce, kenarlar 0,06 ilerleme arayla.
3. **Yay.** Düz çizgide giden damla mekaniktir; yola `sin(πk)` sapması ekle.
4. **C2 eğri.** `6t⁵−15t⁴+10t³`: ivmede sıçrama olmaz. `smoothstep` kromda yansıma sıçraması olarak görünür.
5. **Hacim.** Toplam r³ kabaca sabit (±%15). Damla büyürken hiçbir yer küçülmüyorsa göz yakalar.
6. **Dinlenme.** Son %10–15'te her şey durur.
7. **Geri oynatma.** Kaydırma geriye de gider: sıçrama, damlama, çarpma yok.

Rastgelelik gerekiyorsa sabit tohum; karenin saf fonksiyonu olmalı.

## Metaball
- `blob.py`: metaball → `new_from_object` → `SMOOTH` 90 tekrar. Render çözünürlüğü `render_resolution` (varsayılan .2) ayrı ayardır.
- Metaball'ı doğrudan render etme: kromda üçgen izleri görünür.
- Aynı ad kökünü taşıyan metaball nesneleri tek yüzey olur. Ayrı kalsın istiyorsan adları ayır.

## Pürüz
Krom her hatayı büyütür. Sırayla: voksel küçült → Mean artır → Subdivision ekle. Pürüzlülüğü artırmak hatayı saklamaz, kromu öldürür.
Denetim: malzemeyi geçici olarak pürüzlülük 0 ve şeritli ortamla tek kare al; şeritler kırılmadan akmalı.

## Ölçüm
`sivi_krom.py` her örnek karede köşe sayısı, bağlı parça sayısı ve en hızlı damlayı yazar.
- Parça sayısı ileri geri oynuyorsa (2 → 1 → 3) birleşip kopma var. Örnek harekette 32–56. karelerde bu görülür: bilinçli değilse hareketi düzelt.
- Kare başına hız: kadraj genişliğinin %2,5'i sınırdır. 7 birim genişlikte 0,175.

Kaynak: düğüm adları ve varsayılanlar yerel `bpy` 5.2.6 ile okundu; reçete render'sız çalıştırıldı, **render görüntüsü henüz onaylanmadı**. Blender kılavuzu bu ortamdan açılamadı.
