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
