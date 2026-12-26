# Görüntü dizisi render'ı

## Ayar
- Kareler `0..N-1`, zamanda eşit. Yumuşatma web tarafında.
- Hareket bulanıklığı kapalı (kullanıcı karede durabilir).
- Saydam zemin; zemin gölgesi isteniyorsa ayrı katman: `is_shadow_catcher` düzlem.
- Boyut: hedefin 1×'i. Telefon 720 px, masaüstü 1280 px genişlik; 2× render dört kat süre.
- İki kadraj iki ayrı render'dır; kırpma değil.

## Kaldığı yerden devam, paralel
```python
for f in range(ilk, son):
    yol = f"out/{ad}/{f:03d}.png"
    if os.path.exists(yol) and os.path.getsize(yol) > 0: continue
    ayarla(o, f)
    s.render.filepath = yol + ".tmp.png"; bpy.ops.render.render(write_still=True)
    os.replace(yol + ".tmp.png", yol)      # yarım kalan kare tamam sayılmaz
```
4 işlemcide iki süreç: `ilk/son` aralığını böl. Uzun iş arka planda çalışır, ilerleme günlüğe yazılır.

## Süre hesabı
`kare × kadraj × ortanca kare süresi ÷ paralel süreç`. Ortancayı 5 anahtar kareden al: sıvının ayrıldığı orta kareler ilk kareden ağırdır. Bulunan sayıyı kullanıcıya söyle, sonra başlat.

## Gürültü ve titreme
Gürültü giderici her kareyi ayrı çözer; düşük örnekte leke yer değiştirir ve kaydırırken "kaynama" görünür.
1. Önce örneği artır (64 → 128).
2. `use_animated_seed` kapalı: kalan gürültü kareden kareye benzer kalır.
3. Yalnızca hâlâ kaynıyorsa: gürültü gidermeyi kapatıp örneği yükselt.

Denetim: ardışık karelerin farkını al; hareketsiz bölgede fark ~0 olmalı.
```bash
ffmpeg -v error -framerate 24 -i out/krom/%03d.png -vf "format=rgba,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null - | grep YAVG
```
Düzgün akan değerler arasında tek bir sıçrama, bozuk ya da atlanmış karedir.

## WebP
```bash
ffmpeg -v error -framerate 24 -i out/krom/%03d.png -vf "scale=720:-2:flags=lanczos" -f image2 -c:v libwebp -quality 62 -compression_level 6 -start_number 1 public/dizi-acilis-mobil/%03d.webp
```
- `-f image2` şart: yoksa ffmpeg adı ne olursa olsun **tek** hareketli WebP yazar.
- Kayıplı WebP renk çözünürlüğünü yarıya indirir (4:2:0): pembe-beyaz sınırda yumuşama olursa kaliteyi değil boyutu artır.
- Ana PNG'leri sakla (`uretim/out/`, git dışı); WebP'den WebP üretme.

## Tutarlılık
```bash
python -I -c "
import sys,glob; from PIL import Image
f=sorted(glob.glob(sys.argv[1]+'/*.webp')); b={Image.open(x).size for x in f}; m={Image.open(x).mode for x in f}
print(len(f),'kare',b,m); assert len(b)==1 and len(f)==int(sys.argv[2])" public/dizi-acilis-mobil 60
```
