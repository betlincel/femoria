---
name: visual-director
description: Sets the creative direction for the Nurefşan Koca Beauty site before anything is built - scene concept, story arc, shot list, camera and lens choice, lighting plan, chrome and pink colour script, brand critique of frames and renders. Use when the user asks for a new scene, hero idea, "sinematik", "reklam filmi gibi", "Apple gibi", "premium", "konsept", "hikâye", "çekim listesi", "ışık", "kamera açısı", or when a render, video or page looks generic and needs an art-direction review. Produces a written shot list; does not write app code.
---

# Görsel yönetmen

Kod, render ya da istemden **önce** gelir. Çıktısı bir çekim listesidir: diğer skill'ler onu uygular.

## Bu markanın tek fikri
**Krom sıvıdır, tırnak kalıptır.** Sıvı krom akar, tırnağa dönüşür, tırnak randevuya götürür. Sahnelerin hepsi bu cümlenin bir parçasıdır. Cümleye girmeyen efekt, ne kadar güzel olursa olsun, çıkar.

Akılda kalacak **tek** an seç. Geri kalan her şey ona yer açacak kadar sakin olur.

## İş akışı
1. **Amaç.** Ziyaretçi bu sahneden sonra ne bilecek ya da ne yapacak? Tek cümle. "Etkilensin" cevap değildir.
2. **Üç yön yaz, birini seç.** Her yön: bir cümle + başlangıç karesi + bitiş karesi. İlk akla gelen genellikle herkesin yaptığıdır; neden elediğini yaz.
3. **Kareleri kur.** Başlangıç, dönüşüm, bitiş. Bitiş karesi sayfanın gerçek düzenine oturmalı: tırnak, sayfada duracağı yerde biter.
4. **Işık ve kamera.** [references/isik-malzeme.md](references/isik-malzeme.md) krom ve oje için; [references/sinematografi.md](references/sinematografi.md) lens, hareket ve kadraj için. Render veya video içeren her sahnede ikisini de oku.
5. **Çekim listesini doldur.** Şablon ve doldurulmuş örnek: [references/cekim-listesi.md](references/cekim-listesi.md).
6. **Kullanıcıya göster, onay al.** Render ve kod pahalıdır; fikir ucuzken değiştirilir.
7. **Devret** (aşağıda).

## Renk senaryosu
| Bölüm | Zemin | Krom | Pembe |
|---|---|---|---|
| Açılış | beyaz | başrol | yok ya da tek yansıma |
| İşler (`w-*` fotoğraflar) | beyaz | geçişte | yok: fotoğrafların kendi rengi konuşur |
| Tasarımlar | pembe bant | küçük vurgu | zemin bandı |
| Randevu | açık gri | seçili gün | seçili saat |

Pembe bir **olaydır**: ekranda aynı anda tek büyük pembe alan. Kullanıcı bir kez "çok pembe olmuş" dedi.

## Eleştiri: bir kareye bakarken
Gerçekten bak (görseli aç), sonra sırayla yanıtla:
- Kareyi 200 px'e küçültünce ne olduğu anlaşılıyor mu?
- Krom metal gibi mi, siyah oje ya da gri plastik gibi mi? Nedeni ve çaresi isik-malzeme.md'de.
- Göz ilk nereye gidiyor? Orası randevuya giden öğe mi?
- Logoyu kapat: bu kare başka bir güzellik salonunun olabilir mi? Olabilirse yön zayıf.
- Bir şey çıkarılabilir mi? Çıkar.

## Kabul ölçütleri
- [ ] Sahnenin amacı tek cümle ve ölçülebilir bir eyleme bağlı
- [ ] Başlangıç ve bitiş karesi tarif edilmiş; bitiş gerçek sayfa düzenine oturuyor
- [ ] Her planın lensi, ışığı, hareketi ve kaydırma aralığı yazılı
- [ ] Yatay ve dikey kadraj **ayrı** düşünülmüş; dikey, yatayın kırpılmışı değil
- [ ] Hareketsiz sürüm tek karede aynı fikri anlatıyor
- [ ] Renkler CLAUDE.md değişkenlerinden, tek büyük pembe alan, makyaj yok
- [ ] Yazı bindirilecek yerde düz, sakin alan bırakılmış

## Devretme
| Çekim listesinde | Skill |
|---|---|
| Süre, eğri, kademelenme | `motion-design` |
| Üretilecek 3B görüntü | `blender-product-animation` |
| Yapay zekâyla üretilecek plan | `video-prompt` |
| Sayfaya kurulum | `cinematic-web`, `scroll-animation` |
| Bütçe itirazı | `performance-audit` |

Kullanma: hata düzeltme, metin değişikliği, randevu mantığı.
