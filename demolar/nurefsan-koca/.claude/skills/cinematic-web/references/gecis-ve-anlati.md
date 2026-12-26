# Sahneler arası geçiş ve sayfa ritmi

## Sayfa ritmi (öneri)
| Bölüm | Yoğunluk | Teknik |
|---|---|---|
| Hero: krom beş tırnağa akar | yüksek | kare dizisi, 260svh |
| İşler: fotoğraflar | sakin | normal akış, 2B maske açılışı |
| Tasarımlar: seç, çevir | orta, kullanıcı yönetir | isteğe bağlı 3B |
| Randevu | **sıfır** | yalnızca mikro etkileşim |
| Öncesi, İletişim | sakin | normal akış |

İki sabit sahne art arda gelmez. Ziyaretçinin çoğu randevu ya da fiyat için gelir: üst menü ve "Randevu al" her karede erişilir.

Kaydırmayı ele geçirme riski (NN/g'nin "scrolljacking" yazısının arama özeti; aslı okunamadı): kontrol hissini ve bulunabilirliği düşürür, en çok da kaydırma hızı değişince. Bu yüzden hız değişmez, her kaydırma hareketi görünür bir karşılık verir.

## Geçiş kataloğu
| Geçiş | Nasıl | Nerede |
|---|---|---|
| **Biçim eşleşmesi** | A'nın son silueti = B'nin ilk silueti | Damla → tırnak; tırnak → takvim günü |
| **Krom perde** | Kare dizisi, saydam; alttaki bölüm krom çekilince görünür | Hero → İşler |
| **Oje sürme** | `clip-path: inset()` aşağıdan yukarı, tırnak ucuna doğru | Tasarım rengi değişimi |
| **Maske açılışı** | Fotoğrafa tırnak biçimli `mask`, büyür | İşler fotoğrafları |
| **Yazı arasından** | Dev "nail art" sözcüklerinin arasından krom geçer (iki katman, `z-index`) | Hero |

Kullanma: soldan sağa silme, parçacık dağılması, sayfa çevirme, bulanık geçiş. Markayla bağı yok.

## Biçim eşleşmesi tarifi
1. Hedef öğenin kutusunu tarayıcıdan ölç: `getBoundingClientRect()`, iki kadrajda.
2. Blender kamerasında son kareyi bu orana göre kur; siluet ±2 px.
3. Son %8'de canvas'ı söndür, gerçek öğeyi aç. İkisi üst üste ve **hareketsiz** iken geçir; hareketliyken çift görünür.
4. Pencere boyutu değişince hedef kayar: canvas'ı hedefin kutusuna yüzdeyle bağla, piksele değil.

## Etkileşimli nail art fikirleri
Hepsi `onBook({ treatmentId })` ile biter.
- **Mıknatıs:** kedi gözü tırnakta ışık bandını parmakla gezdir (`motion-design`, kalıp 4). En özgün ve ucuz: yalnızca bantsız tek bir taban render ister.
- **Krom damlası:** işaretçi yaklaştıkça damla tırnağa uzanır. Kısa kare dizisi, ilerleme = uzaklık.
- **Işığı çevir:** 3B izleyicide tırnak sabit, `scene.environmentRotation` döner. Krom için çevirmekten etkileyici.
- **Boya:** renk seç, oje tırnağa sürülür (kalıp 5).

Yapma: gerçek ele tırnak deneme (kamera). İzin, el algılama ve gizlilik işi bu demonun ölçüsünü aşar.
