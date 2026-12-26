# Işık ve malzeme: krom, oje, inci, sim

İçindekiler: Krom neden zor · Krom ışık planı · Belirti ve çare · Malzeme tablosu · Fizik · Üç ortamda aynı krom · Kaynaklar

## Krom neden zor
Kromun kendi rengi yoktur: **görünen şey odadır**. Pürüzsüz metalde dağınık yansıma sıfırdır, bu yüzden "nesneyi aydınlatmak" işe yaramaz. Nesnenin gördüğü şeyi tasarlarsın.

Sonuç: krom ışıkla değil, **yansıyan açık ve koyu alanların sınırlarıyla** biçim kazanır. Kavisli yüzeyde geniş geçiş yuvarlaklık, keskin sınır sertlik okutur.

## Krom ışık planı
Yaklaşık oran: %60 açık, %25 koyu, %15 geçiş. Tamamen beyaz oda gri plastik, tamamen siyah oda siyah oje verir. İkisi de bu projede denendi.

1. **Ufuk.** Dar siyah bant, altı ve üstü açık. Kromu "krom" yapan ana işaret.
2. **Uzun dikey yumuşak ışık.** Tırnağın boyuna paralel tek parlak şerit; kavis boyunca akar.
3. **Siyah bayrak.** Beyaz zeminde metalin kenarı kaybolur; yanlara konan koyu yüzey kenarı çizer.
4. **Pembe, tek küçük panel ya da hiç.** Bütün ortam pembeyse krom bakıra döner.

Projedeki hazır ışık: `uretim/nlib.py` içinde `studio(dark, bright, tint)`. Duraklar (konum, parlaklık): 0/.55, .22/.9, .36/.1, .47/koyu, .53/1, .66/.85, .74/.18, .8/.95, 1/1. Tarayıcı karşılığı `cinematic-web/assets/krom-studyo.ts`.

## Belirti ve çare
| Görünen | Neden | Çare |
|---|---|---|
| Siyah oje | Oda çoğunlukla siyah | Ortamı açık yap, siyahı banda indir |
| Gri plastik | Kontrast yok | Ufuk bandı ve siyah bayrak ekle |
| Kenar zeminde kayboluyor | Kenar beyazı yansıtıyor | Yan bayrak; ya da zemini `--cam` griye al |
| Buruşuk, dalgalı | Geometri pürüzü | Ağı yumuşat; pürüzlülüğü artırmak gizlemez |
| Parlak noktacıklar | Düşük örnek, sınırsız ışık | `sample_clamp_indirect`, örnek artır, sonra gürültü giderme |
| Mavi ya da mor | HDRI'nin gökyüzü | Nötr stüdyo; hazır HDRI kullanma |
| Yansıma yüzeye yapışık | Ortam nesneyle dönüyor | Ortam dünyaya bağlı kalsın |
| Karalaşan iç köşeler | Az yansıma sekmesi | `glossy_bounces` ≥ 4 |

## Malzeme tablosu
Başlangıç değerleridir, göz karar verir. Sütunlar Blender Principled adlarıdır.

| Yüzey | Metallic | Roughness | Coat Weight / Roughness | Ek |
|---|---|---|---|---|
| Krom | 1 | .02–.05 | 0 | Renk nötr açık gri |
| Krom tozu (ayna oje) | 1 | .06–.12 | 1 / .02 | Üst kat gerçekte de var |
| Parlak oje | 0 | .3 | 1 / .02 | Renk tabandan gelir |
| Mat oje | 0 | .55–.7 | 0 | Kaplama açılırsa mat görünmez |
| İnci | 0 | .18 | 1 / .03 | Az Sheen veya ince film |
| Kedi gözü | .6–.9 | .2–.3 | 1 / .02 | Parlak bant: yüzeyde değil, ışıkla kayan bir gradyan |
| Sim | 1 | .15–.3 | 1 / .02 | Parçacık başına farklı normal |
| Taş | cam ya da 1 | 0–.02 | 0 | Düz yüzler, `use_smooth` kapalı |

## Fizik
- Metalde dik yansıtma (F0) renkli ve yüksektir. Filament tablosundan (sRGB): gümüş `#f7f4e8`, alüminyum `#e8eaea`, platin `#d3cec6`, titanyum `#c1baaf`. **Krom için kaynaklı bir değer bulunamadı**; projede nötr `#f2f2f4` kullanılıyor, bu bir sanat yönü seçimidir.
- Yalıtkanlar dikte ~%4 yansıtır (IOR 1,5); kenarda hepsi %100'e yaklaşır. Ojede parlak kenar çizgisi bundan gelir.
- Kaplama ikinci bir yalıtkan katmandır (F0 ~%4) ve altındakinin enerjisini azaltır: kaplı krom biraz koyulaşır.
- Pürüzlülük algısaldır, α = r². 0,03 ile 0,06 arasındaki fark gözle görülür, 0,6 ile 0,63 arasındaki görülmez.

## Üç ortamda aynı krom
Blender, Three.js ve CSS yan yana geldiğinde fark hemen görünür:
- Ton eşleme: Blender `Khronos PBR Neutral` (`uretim/lib.py`) ↔ Three.js `NeutralToneMapping`. Birini değiştirirsen ötekini de değiştir.
- Ortam: aynı duraklar.
- CSS `--krom` küçük yüzeyler içindir (düğme, çizgi). 200 px'ten büyük alanda düz gradyan sahte durur; orada render kullan.

## Kaynaklar
- Google Filament, *Physically Based Rendering* (F0 tablosu, kaplama, α = r²): https://github.com/google/filament
- Proje deneyi: siyah kutu + beyaz panel siyah oje gibi göründü, şeritli ortam krom verdi (2026-12).
- İkincil kaynak (arama özeti): geniş kaynak, siyah bayrak ve açı ailesi yaklaşımı. *Light: Science & Magic* kitabının kendisi okunmadı.
