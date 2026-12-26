# Çekim listesi: şablon ve örnek

## Şablon
```markdown
# Sahne: <ad>
Amaç: <ziyaretçi ne bilecek / ne yapacak>
Tek cümle: <…>
Yer: <hangi bileşenin yerine / arasına> · Kaydırma boyu: <… svh> · Üretim: <Blender | video | yalnızca kod>
Elenen yönler: <yön: neden>

| # | Kaydırma | Kare | Lens, kamera | Işık | Hareket | Yazı / düğme |
|---|---|---|---|---|---|---|
| 1 | 0–x% | | | | | |

Dikey kadraj farkı: <…>
Hareketsiz sürüm: <hangi kare, hangi metin>
İlk kare (LCP): <görsel, hedef KB>
Bitiş eşleşmesi: <son kare sayfanın hangi öğesine oturuyor>
Riskler: <…>
```

## Doldurulmuş örnek (öneri; onaylanmış iş değildir)
**Sahne: Krom beş tırnağa akar**
Amaç: ziyaretçi beş tasarımdan birine dokunup takvime gider.
Tek cümle: tek damla krom beş ayrı tırnak olur.
Yer: `Hero` içindeki `.hand` · Kaydırma boyu: 260svh · Üretim: Blender, saydam zemin
Elenen yönler: dönen oje şişesi (her kozmetik sitesinde var); tırnağa zum (tek tasarımı öne çıkarır, seçimi gizler).

| # | Kaydırma | Kare | Lens, kamera | Işık | Hareket | Yazı / düğme |
|---|---|---|---|---|---|---|
| 1 | 0–18% | Alt üçte birde yatay krom akıntı, üstte dev "nail art" | 64 mm, sabit | Şeritli stüdyo, ufuk bandı alçak | Çok yavaş dalga | "Randevu al" baştan görünür |
| 2 | 18–78% | Akıntı beş sütuna toplanır; orta parmak önce, kenarlar sonra | 64 mm, 6° yukarı yörünge | Işık şeridi soldan sağa kayar | Merkezden kenara kademeli | yok: göz dönüşümde |
| 3 | 78–100% | Beş krom tırnak, `HAND` dizisinin gerçek konumunda | aynı | sabit | Durur; tırnaklar kendi desenine çapraz geçer | "Bir tırnağa dokun, tasarımını seç" |

Dikey kadraj farkı: üç tırnak kadrajda, dış ikisi kısmen dışarıda; akıntı dikey düşer.
Hareketsiz sürüm: 3. kare (bugünkü Hero).
İlk kare: 1. planın ilk karesi, ≤ 60 KB, `<img fetchpriority="high">`.
Bitiş eşleşmesi: her sütunun son konumu ilgili düğmenin kutusuyla ±2 px; ölçüm tarayıcıdan alınır, Blender kamerası ona göre kurulur.
Riskler: çapraz geçişte kenar kayması; ilk kare gecikirse LCP.
