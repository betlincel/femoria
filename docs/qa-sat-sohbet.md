# QA: Sat formu ve Sohbet (4. tur)

Playwright (mobil emülasyon, 360/390/430) ile Supabase sahte yanıtlarıyla çalıştırıldı. Betikler: `scripts/mobil-test/` altında `sat-uctan-uca.cjs`, `sat-duzenle.cjs`, `sohbet-uctan-uca.cjs`, `denetim.cjs`. Önce `/tmp/t.jpg`, `/tmp/t2.png`, `/tmp/bad.txt` üretilmeli (PIL). `harness.cjs`'e yalnızca `ownProducts` seçeneği eklendi (düzenleme modu için ürünü kullanıcıya ait gösterir).

## Denenenler
- Sat: fotoğraf ekleme (JPEG+PNG, geçersiz .txt), boş/geçersiz alan hataları her adımda, kategori arama (sonuç yok dâhil), fiyat süzgeci, stok, teslimat, GPS konumu (izin + rıza sayfası), yenileyince taslaktan devam, geri/ileri, özetten "Düzenle", yayınla (POST products + storage gövdesi doğrulandı), X ile çıkıp devam, düzenleme modu (`#/sat?duzenle=p1`, PATCH gövdesi), yapay zeka alt sayfası (hata yolu), mikrofonlu Ayşe Abla bandı.
- Sohbet: mesaj gönderme, hızlı yanıt çipi, uzun/boşluksuz mesaj, telefon kalkanı, klavye (viewport 420px), ürün çubuğunda fotoğraf, sipariş kartı oluşturma + "Anlaştık", sesli mesaj (sahte mikrofon), kalkan menüsü, boş sohbet.

## Bulunan ve düzeltilenler
1. **Kritik:** `#app`'in açılış animasyonu (`opacity`, fill both) yığın bağlamı açtığı için tam ekran sat formu ve sohbet, site üst çubuğu ile alt menünün ALTINDA kalıyordu (Devam düğmesine dokunulamıyor, alt menü içeriği kapatıyordu). İki görünümde `root.style.animation = "none"`.
2. Sohbette "Sipariş kartı" çipi görünmezdi (yazı rengi zemin rengiyle aynı, `text-wine` çakışması).
3. Fiyat: "12,5" sessizce 13'e yuvarlanıyordu; artık kuruş korunur (DB numeric(10,2)). "1.2.3" gibi geçersiz yazı 0 (ücretsiz) sayılıyordu, artık boş sayılır ve hata verir. Üst sınır 9.999.999.
4. Fotoğraf karosundaki düğmeler (Kapak yap, Arka plan, Kaldır) 32-40px idi; 44px yapıldı, 360px'te "Kapak yap" ile kaldır düğmesi çakışmasın diye yıldız kaldırıldı.
5. Klavye açıkken (görünür alan < 520px) hazır cümle şeridi gizlenir; yazma alanına yer kalır.

## Kalanlar / not
- Ayşe Abla sesle doldurma (`understand`) mikrofon konuşması gerektirdiği için uçtan uca çalıştırılamadı; "Doldur" yolu mikrofonlu cihazda görünmez.
- Yapay zeka düzenleme yalnızca hata yolu denendi (sahte uç nokta görsel döndürmez).
- Yapay zeka alt sayfası ve sipariş sheet'i eski `.input/.btn` CSS'ini kullanıyor (ortak bileşen, kapsam dışı); input yazı boyutu 18px, iOS zoom yok.
- GPS adres çözümlemesi dış servise bağlı; testte yalnızca il döndü.
- Sohbet çip şeridi yatay kaydırılır (bilinçli).
