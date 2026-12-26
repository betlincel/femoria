# Sinematografi: lens, hareket, kadraj

İçindekiler: Lens · Kamera hareketi · Örtücü ve bulanıklık · Netlik · Kadraj · Kurgu · Kaynak durumu

## Lens
Tırnak küçük bir üründür. Geniş açı yakından çekince ucu şişirir; uzun lens biçimi korur.

| Odak (36 mm algılayıcı) | Uzun kenar görüş açısı | Bu projede |
|---|---|---|
| 24 mm | 73,7° | Kullanma: tırnak bozulur |
| 35 mm | 54,4° | Yalnızca sıvının içinden geçen kısa an |
| 50 mm | 39,6° | Beş tırnağın birlikte göründüğü geniş plan |
| 85 mm | 23,9° | **Varsayılan** ürün planı |
| 100–135 mm | 20,4–15,2° | Makro doku: kedi gözü, sim, kabartma |

- Açılar `2·atan(18/f)` ile hesaplandı. Blender'da `sensor_fit` AUTO iken 36 mm **uzun kenara** uyar: 4:5 dikey karede bu açı dikey açıdır.
- Mevcut render'lar 64 mm (`sahne-el`), 72 mm (`sahne-sise`), 105 mm (`krom-a/b`). Aynı sahnede araya girecek yeni kare bunlara uymalı.
- Three.js `PerspectiveCamera(fov)` **dikey** açıdır: 4:5 karede 85 mm ≈ 24.

## Kamera hareketi
Hareket bir şey **söylemeli**. Söylemiyorsa kamera durur, ürün hareket eder.

| Hareket | Söylediği | Kaydırmaya bağlanınca |
|---|---|---|
| Yaklaşma (dolly in) | "buna dikkat et" | İyi: kaydırma zaten "içeri gir" hissi verir |
| Uzaklaşma | bütünü açar | İyi kapanış; beş tırnak ortaya çıkar |
| Yörünge (orbit) | hacmi, yansımayı gösterir | 20–40° yeter; krom için en verimli hareket |
| Yana kayma | sıralı karşılaştırma | Yatay sıra için |
| Eğilme / dönme (roll) | huzursuzluk | Kullanma |
| Dolly zoom | baş dönmesi | Kullanma |

- Krom için kamerayı değil **ışık panellerini** hareket ettirmek çoğu zaman daha güçlüdür: biçim sabit kalır, yansıma akar.
- Kaydırma iki yönlüdür: sahne geriye oynarken de anlamlı olmalı. Dökülüp sıçrayan sıvı geriye sahte görünür, birleşip ayrılan sıvı görünmez.
- Kaydırmada kamera hızı kullanıcının parmağıdır. Eğriyi videoya gömme: kareleri eşit aralıklı üret, yumuşatmayı `scroll-animation` versin.

## Örtücü ve bulanıklık
- 180° örtücü = pozlama, kare süresinin yarısı (24 kare/sn'de 1/48 sn). Blender karşılığı `render.motion_blur_shutter = 0.5`.
- **Görüntü dizisinde hareket bulanıklığını kapat.** Kullanıcı herhangi bir karede durabilir; duran karede bulanıklık hata gibi görünür. Kendi oynayan videoda aç.

## Netlik
- Üründe netlik düzlemi tırnağın **en öndeki kavisi**. `dof.focus_object` olarak boş bir nesne bağla; sayı girilirse kamera hareketinde kayar.
- f/2.8 ile 85 mm'de yakın plan tırnağın yarısını siler. Krom biçimi yansımayla okunduğundan ürün planında f/8–f/16 ya da DOF kapalı.
- Netlik kaydırma (rack focus) yalnızca iki özne varsa: şişe → tırnak.

## Kadraj
- **Yatay (16:9, 16:10):** özne ortada ya da üçte birde, karşı tarafta yazı için boş alan.
- **Dikey (telefon):** özne üst %60'ta, alt %25 başparmak ve düğme alanı. Tırnak zaten dikeydir: telefonda yakın plan, masaüstünde beşli sıra daha doğal.
- Kenarlarda en az %6 pay: `object-fit: cover` ve tarayıcı çubukları kırpar.
- Saydam zeminli (RGBA) render, tek kareyi iki kadrajda da kullanmayı sağlar.

## Kurgu
- Kaydırmada kesme yerine **eşleşme** kullan: bir planın son biçimi, sonrakinin ilk biçimi. Krom damlası → tırnak silueti; tırnak silueti → takvimde seçili gün.
- Bir sahne = bir fikir = 1,5–3 ekran boyu kaydırma. Uzarsa ikinci fikir girmiştir, böl.
- Ritim: yoğun, sakin, yoğun. İki sinematik bölüm art arda gelmez; araya normal kayan içerik girer.

## Kaynak durumu
- Hesaplanan: görüş açıları. Koddan okunan: proje lensleri, Blender alan adları.
- İkincil kaynak (arama özeti; sayfanın kendisi okunamadı): 180° örtücü kuralı.
- Mesleki pratik, ölçülmüş kural değil: yüzde payları, ekran boyları, f değerleri. Kareye bakıp ayarla.
