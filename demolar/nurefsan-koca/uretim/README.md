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
