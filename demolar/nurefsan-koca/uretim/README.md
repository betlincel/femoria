# Görsel üretimi

Python 3.13 ve `bpy==5.2.6`, `pillow`, `ffmpeg` gerekir. Bu klasörde `out/` oluşturup çalıştırın:

```bash
python hero.py d 1 80 && python hero.py m 1 80      # açılış görseli (masaüstü, mobil)
python svc.py kirpik 1 64                            # kas, dudak, tirnak, cilt, makyaj
python pans.py 384 96                                # takvimdeki pudra gözleri
python anim.py d && python anim.py m                 # paletin açılışı
python export.py                                     # src/assets içine aktarır
```
