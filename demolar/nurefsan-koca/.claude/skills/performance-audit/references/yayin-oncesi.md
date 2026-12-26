# Yayın öncesi denetim

Yayınlama ayrıca kullanıcı onayı ister. Bu liste onayın **önkoşuludur**, yerine geçmez. Yapılmayan maddeyi boş bırak ve raporda söyle.

## Otomatik
- [ ] `npm run build` ve `npm run build:tek` hatasız
- [ ] `butce.mjs` sıfırla çıkıyor
- [ ] `olc.cjs dist 3`: LCP, CLS sınırda; önceki sürümden %10'dan fazla kötü değil
- [ ] Sayfa hatası ve 404 yok
- [ ] Sızıntı sınaması (`teshis.md`)

## Randevu
- [ ] Hero tırnağı → takvim, doğru tasarım seçili
- [ ] Sahnenin başında, ortasında, sonunda "Randevu al" → `#randevu` ekranın üstünde, ±40 px
- [ ] Kapalı gün seçilemiyor, dolu saat seçilemiyor
- [ ] Kayıt → randevu → `#/hesabim`'da görünüyor → taşı → iptal
- [ ] Hesap sayfasından "Randevu al" → ana sayfa, doğru yer

## Görünüm
- [ ] 360, 390, 768, 1024, 1440 px; ayrıca telefon yatay
- [ ] Yatay taşma yok: `document.documentElement.scrollWidth <= innerWidth`
- [ ] Ekran görüntülerini aç ve **bak**: sahnenin 0, 25, 50, 75, 100 ilerlemesi

## Erişilebilirlik
- [ ] Azaltılmış hareket: sahne tek kare, içerik tam, dizi inmiyor
- [ ] Yalnızca klavye: skip bağlantısı → randevu; odak görünür, gizli öğeye düşmüyor
- [ ] Kontrast: metin 4,5:1, büyük metin ve simge 3:1. Pembe üstünde siyah 8,3:1 ✓, beyaz 2,5:1 ✗
- [ ] Sürüklenen her şeyin düğmesi var
- [ ] %200 yakınlaştırmada takvim kullanılabiliyor

## Gerçek telefon (taklit sayılmaz)
Bir iPhone (Safari), bir orta sınıf Android (Chrome). Kullanıcının eliyle yapılır; ona **bu listeyi** ver:
- [ ] Sahneyi yavaş, hızlı ve geriye kaydır: takılma, boş kare?
- [ ] Adres çubuğu açılıp kapanırken sıçrama?
- [ ] 10 kez aşağı yukarı: sekme kendini yeniledi mi, telefon ısındı mı?
- [ ] 3B tırnağın üstünden sayfa kaydırılabiliyor mu?
- [ ] Düşük güç modu açıkken içerik tam mı?
- [ ] Başka uygulamaya geçip dönünce canvas dolu mu?

## İçerik
- [ ] Salon fotoğrafları için yazılı izin
- [ ] Fiyat, süre ve puanlar gerçek ya da "örnek" olduğu belli
- [ ] Yapay üretim görseller salonun işi gibi sunulmuyor
