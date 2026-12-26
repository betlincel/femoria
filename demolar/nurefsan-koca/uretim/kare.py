"""Öbür Yüz karelerini siteye aktarır: beyaz üstüne basar, kenar yönlü büyütür (xbr), webp yazar. Gerekli: ffmpeg, pillow.
python kare.py <masaüstü kare klasörü> <telefon kare klasörü>   → ../public/dizi-acilis-*/ ; kare sırası src/components/Acilis.tsx ile aynı olmalı"""
import io, os, subprocess, sys
from multiprocessing import Pool
from PIL import Image, ImageFilter
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'dizi-acilis-')
MAS = [i for i in range(99) if (i % 2 == 0 if (i < 12 or i >= 88) else True) or i == 98]
TEL = [i for i in range(99) if (i % 3 == 0 if (i < 12 or i >= 87) else i % 2 == 0 if 56 <= i < 74 else True) or i == 98]
def yap(a):
    kaynak, hedef, boy, q = a; r = Image.open(kaynak).convert('RGBA'); b = Image.new('RGBA', r.size, 'white'); b.alpha_composite(r); g = io.BytesIO(); b.convert('RGB').save(g, 'png')
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'png_pipe', '-i', '-', '-vf', 'xbr=4', '-f', 'image2pipe', '-c:v', 'png', '-'], input=g.getvalue(), capture_output=True, check=True).stdout
    Image.open(io.BytesIO(p)).convert('RGB').resize(boy, Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 35, 2)).save(hedef, quality=q, method=6); return os.path.getsize(hedef)
if __name__ == '__main__':
    with Pool(4) as h:
        for ad, k, L, boy, q in (('masaustu', sys.argv[1], MAS, (1280, 800), 76), ('mobil', sys.argv[2], TEL, (736, 1624), 70)):
            os.makedirs(O + ad, exist_ok=True); s = h.map(yap, [(f'{k}/k{i:03d}.png', f'{O}{ad}/{n:02d}.webp', boy, q) for n, i in enumerate(L)]); print(ad, len(L), 'kare', round(sum(s) / 1e6, 2), 'MB')
