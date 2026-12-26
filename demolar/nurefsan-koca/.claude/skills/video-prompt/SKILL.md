---
name: video-prompt
description: Writes and evaluates generative video prompts for the Nurefşan Koca Beauty site (Gemini Omni, Veo, Runway, Kling, Seedance) and turns the resulting clip into a scroll-ready image sequence - liquid chrome, polish pours, macro nail shots, first-and-last-frame transitions, seamless loops. Use when the user mentions "video üret", "yapay zekâ video", "prompt", "istem", "Veo", "Omni", "Runway", "Kling", "reklam filmi", "videodan kare çıkar", or needs a cinematic clip that is too costly to build in Blender. Generating video costs money and needs user approval; writing prompts does not.
---

# Yapay zekâ video istemi

Video üretmek ücretlidir: istemi yaz, modeli ve tahmini maliyeti söyle, **onay al**, sonra üret. Anahtar istersen kullanıcı ortam ayarına ekler; sohbete ya da dosyaya yazdırma.

## Video mu Blender mı
| | Video modeli | Blender |
|---|---|---|
| Gerçekçi doku, ışık, insan eli | iyi | zor |
| Son karenin sayfaya ±2 px oturması | zayıf | iyi |
| Saydam zemin | yok (düz zeminden ayıklanır) | iyi |
| Aynı kareyi yeniden üretme | hayır | evet |
| Beş tırnağın ayrı ayrı doğru deseni | güvenilmez | iyi |

Bu yüzden: **sayfaya oturan sahne Blender**, kendi başına duran atmosfer planı video. İkisi birlikte: Blender'dan ilk ve son kare, arasını model doldurur.

## Sınırlar
- Salonun gerçek işi gibi sunulmaz. `w-*` fotoğraflarını modele verme: salonun ve müşterinin elleri, izin yok.
- Tanınabilir kişi, marka adı, "X tarzında" yok. İnsan gerekiyorsa yalnızca el, yetişkin, yüz yok.
- Üretilen tırnakları "Nurefşan'ın işleri" bölümüne koyma. Yer: açılış ve geçiş.

## İş akışı
1. `visual-director` çekim listesinden **tek** plan al. Bir istem = bir plan = bir kamera hareketi.
2. Modeli seç: [references/modeller.md](references/modeller.md) (Aralık 2026 verisi; kullanmadan önce sürümü doğrula).
3. Aşağıdaki iskeletle yaz. Hazır istemler: [references/istemler.md](references/istemler.md).
4. Düşük çözünürlükte 2–3 deneme. Değerlendir, **tek** değişkeni değiştir.
5. Onaydan sonra son çözünürlük.
6. Kareye çevir:
```bash
bash .claude/skills/video-prompt/scripts/kareler.sh video.mp4 acilis public 60 90
```
Sabit ad düzeni, iki boy; dolu klasörün üzerine yazmaz.

## İstem iskeleti
İngilizce yaz. Sıra önemlidir; ilk cümle planı bağlar.
1. **Kurgu yasağı:** `One single continuous unbroken shot, no cuts.`
2. **Özne ve başlangıç durumu:** ne, kaç tane, nerede duruyor.
3. **Olan şey:** tek eylem, başı ve sonu.
4. **Kamera:** tek hareket, hız, lens hissi. Duruyorsa `Locked-off camera.`
5. **Işık:** kaynak boyu, yön, yansıma. Kromda oda tarif edilir.
6. **Malzeme:** fiziksel dil: `mirror-polished liquid metal, high surface tension`.
7. **Zemin ve renk:** `pure white seamless background`.
8. **Bitiş durumu:** son saniyede hareketsizlik.
9. **İstenmeyen:** olumlu ya da doğal dille: `The frame contains no text, no logos and no hands.`

Boş söz yazma: `cinematic, 8k, masterpiece, stunning` kareyi değiştirmez; lens, ışık, hız değiştirir.

## Kaydırma dizisi için ek kurallar
- Kamera ve özne hızı sabit: yavaşlatma ve hızlandırma web'de yapılır.
- Kesme, flaş, odak kayması yok: her kare tek başına güzel olmalı.
- Hareket bulanıklığı az: `crisp frames, fast shutter`.
- Düz, tek renk zemin: ayıklama ve sıkıştırma kolaylaşır.
- Geriye oynayınca da doğal: damlama, dökülme, sıçrama yerine birleşme ve ayrılma.

## Kabul ölçütleri
Videoyu kare kare incele (en az 9 kareyi yan yana koyup **bak**):
- [ ] Kesme, sıçrama, biçim bozulması yok; tırnak ve parmak sayısı sabit
- [ ] Krom krom kalıyor: plastiğe, cama, maviye dönmüyor
- [ ] Zemin rengi baştan sona aynı
- [ ] Yazı, logo, filigran yok
- [ ] İlk ve son kare tek başına kullanılabilir
- [ ] Marka: tek pembe alan, makyaj yok
- [ ] Dizi bütçede (`performance-audit/scripts/butce.mjs`)

Üç denemede tutmuyorsa istemle uğraşmayı bırak: planı basitleştir ya da Blender'a geç.

İstem, model, sürüm, tarih ve seçilen denemeyi `uretim/istemler.md` içine kaydet; aynı görüntü yeniden üretilemez, tarifi kalsın.
