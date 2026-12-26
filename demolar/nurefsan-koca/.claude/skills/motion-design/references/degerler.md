# Süre, eğri ve yay dayanakları

Ölçüye karar verirken bak; projede geçerli olanlar SKILL.md'deki değişkenlerdir.

## Material 3 (material-web token dosyası)
| Grup | ms |
|---|---|
| short 1–4 | 50, 100, 150, 200 |
| medium 1–4 | 250, 300, 350, 400 |
| long 1–4 | 450, 500, 550, 600 |
| extra-long 1–4 | 700, 800, 900, 1000 |

| Eğri | cubic-bezier |
|---|---|
| standard | .2, 0, 0, 1 |
| standard-accelerate | .3, 0, 1, 1 |
| standard-decelerate | 0, 0, 0, 1 |
| emphasized-accelerate | .3, 0, .8, .15 |
| emphasized-decelerate | .05, .7, .1, 1 |

Yaylar (sönüm / sertlik). Konum: hızlı .9/1400, varsayılan .9/700, yavaş .9/300. Renk ve saydamlık: 1/3800, 1/1600, 1/800. Ders: konum hafifçe aşabilir, renk **aşmaz**.

## IBM Carbon (motion.tokens.json)
| Belirteç | ms | Kullanım |
|---|---|---|
| fast-01 / 02 | 70 / 110 | düğme, anahtar / küçük solma |
| moderate-01 / 02 | 150 / 240 | kısa mesafe / açılma, bildirim |
| slow-01 / 02 | 400 / 700 | büyük açılma / tam sahne geçişi |

| | productive | expressive |
|---|---|---|
| standard | .2, 0, .38, .9 | .4, .14, .3, 1 |
| entrance | 0, 0, .38, .9 | 0, 0, .3, 1 |
| exit | .2, 0, 1, .9 | .4, .14, 1, 1 |

Ders: iki ses. Bu sitede takvim ve form **productive**, vitrin **expressive**.

## GSAP karşılıkları
- Varsayılan süre 0,5 sn, eğri `power1.out`.
- Marka eğrisi: `CustomEase.create("krom", ".16,1,.3,1")` (`CustomEase` eklentisi, cubic-bezier dizesini kabul eder). Eklenti yüklememek için en yakını `expo.out`.
- `--inout` ≈ `power2.inOut`.

## CSS'te yay
`linear()` ile örneklenir. Aşmasız bir örnek (sönüm 1): 
`linear(0, .12, .33, .52, .68, .79, .86, .91, .95, .97, .98, .99, 1)`. Değerler `1-(1+7x)e^(-7x)` eğrisinin 12 aralıklı, sonda 1'e tamamlanmış örnekleridir. Eski tarayıcı için önce `cubic-bezier` yaz, sonra üzerine.

## Erişilebilirlik sınırları (WCAG 2.2)
| Ölçüt | Düzey | Kural |
|---|---|---|
| 2.2.2 | A | Kendiliğinden başlayan ve 5 sn'den uzun süren hareket durdurulabilir |
| 2.3.1 | A | Saniyede üçten fazla parlama yok. Krom ışık patlamasına dikkat |
| 2.3.3 | AAA | Etkileşimle tetiklenen, zorunlu olmayan hareket kapatılabilir |
| 2.5.7 | AA | Sürüklemenin tek dokunuşlu alternatifi var |
| 2.5.8 | AA | Hedef en az 24×24 px. Bu proje 44 kullanır |

Kaynaklar: https://github.com/material-components/material-web · https://github.com/carbon-design-system/carbon (packages/motion) · https://github.com/w3c/wcag · https://github.com/greensock/GSAP
