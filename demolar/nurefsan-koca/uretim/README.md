# Görsel üretimi

Python 3.13 ve `bpy==5.2.6`, `pillow` gerekir (`font.py` için ayrıca `fonttools`, `brotli`). Bu klasörde çalıştırın:

```bash
bash hepsi.sh                   # bütün render'lar, out/ klasörüne
python webp.py ../src/assets    # kırpar, küçültür, siteye aktarır
```

- `nlib.py`: tırnak geometrisi, desenler (`make`), krom için stüdyo ışığı
- `nail1.py`: tek tırnak, `blob.py`: sıvı krom, `puff.py`: şişme yazı, `sahne.py`: iki sahne
- `font.py`: Bagel Fat One'a "ş" ekleyip `nk-puf` fontunu üretir
- `acilis.py`: açılış sahnesinin yedi deneme karesi (`python acilis.py vadi 1 96`). Tam dizi değildir, siteye bağlı değildir
- `oburyuz.py`: "Öbür Yüz" açılışının tamamı tek sahnede; kamera ve sıvı, ilerlemenin (`u`, 0..1) fonksiyonudur
  - Tek kare: `python oburyuz.py .82 1280 96 out/y ince`
  - Dizi parçası (kaldığı yerden sürer): `python oburyuz.py 0:36:72 640 24 out/on/`
  - Tırnakları sayfadaki yerine oturtma: `python oburyuz.py hizala olcum.json` → `oburyuz-yer.json`. Site düzeni değişirse yeniden ölçülür
- `oburyuz2.py`: açılışın ikinci sürümü. Girdap, sıvı krom tünel, krom yüzey, doğan tırnaklar, sıyrılan kaplama, sayfadaki el. V1'in araçlarını kullanır, V1'i değiştirmez
  - Tek kare (hikâye saniyesiyle, 0..8,2): `python oburyuz2.py 7.3 1280 96 out/z ince`
  - Dizi parçası (kaldığı yerden sürer): `python oburyuz2.py 0:33:99 640 12 out/v2/`. İzlenen süre ile hikâye saniyesi arasındaki bağ `AKIS` tablosundadır
  - Telefon: sona `tel` eklenir (`python oburyuz2.py 0:33:99 408 12 out/tel/ tel`). Masaüstünün kırpılmışı değildir: tuval 408×900, kamera (`KAM2`), son yerleşim (`oburyuz-site-t.json`, `oburyuz-yer-t.json`) ayrıdır
  - Son kare sayfadaki `.hand` kutusuna oturur. Tuval ekrana değil ele bağlanır: ölçek = el yüksekliği ÷ `SAYFA` el yüksekliği, merkezler çakışır. Böylece bir masaüstü ve bir telefon dizisi bütün ekranlara yeter (1280×800, 1366×768, 1920×1080; 360, 390, 430 genişlik)
  - Sınır: ekran, el yüksekliğinin 2,8 katından geniş olursa (21:9 gibi) masaüstü tuvali yanlara yetmez; tünel kareleri için daha geniş tuval gerekir
  - Tünelin tavanı, boru açılmadan önce kıvrık bir kenarla biter (`yer`); açılan dikiş yoktur. Yüzey yönleri ağdan değil denklemden hesaplanır
- `kare.py`: bitmiş kareleri büyütüp siteye aktarır (`python kare.py out/v2 out/tel` → `../public/dizi-acilis-*`)
