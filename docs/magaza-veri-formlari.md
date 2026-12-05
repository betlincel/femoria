# Mağaza veri formları taslağı (Google Play "Veri güvenliği" / App Store "Gizlilik etiketleri")

Kaynak: `js/kvkk.js` ve `js/legal.js` (gizlilik). Yayından önce bu tabloyu gerçek davranışla karşılaştırın; yanlış beyan mağazadan ret sebebidir.

| Veri | Toplanıyor mu | Ne için | Paylaşılıyor mu | Silinebilir mi |
|---|---|---|---|---|
| Ad, e-posta | Evet (zorunlu) | Hesap, iletişim, sipariş | Hayır (altyapı sağlayıcı Supabase işler) | Evet: Ayarlar → Hesabı sil |
| Profil fotoğrafı, mağaza tanıtımı | Evet (isteğe bağlı) | Profil | Herkese açık (kullanıcı seçer) | Evet |
| Ürün fotoğrafları, ilan metni | Evet (satıcı) | İlan | Herkese açık | Evet (ilan silinince) |
| Yaklaşık konum | Evet (izinle, isteğe bağlı) | İlan konumu, yakın ürünler | Mahalle adı için OpenStreetMap'e yuvarlanmış konum | Evet |
| Mesajlar, sesli mesajlar | Evet | Alıcı-satıcı iletişimi | Yalnızca sohbetin tarafları | Evet (hesap silinince) |
| Sipariş ve ödeme durumu | Evet | Sipariş yürütme | iyzico (ödeme); kart bilgisi Femoria'ya ulaşmaz | Yasal saklama süresi sonrası |
| Kullanım ölçümü (olaylar) | Evet | Hata ve kullanım iyileştirme | Hayır | Hesapla birlikte |
| Yapay zeka sohbet metni | Evet (kullanılırsa) | Ayşe Abla yanıtı | YZ servisine gönderilir | Oturumla sınırlı |

**Genel beyanlar:** Veri satılmaz. Reklam izleme yok. Aktarım şifreli (HTTPS). Kullanıcı uygulama içinden hesap ve veri silme isteyebilir.

**İzinler:** Konum (isteğe bağlı), kamera/galeri (ürün fotoğrafı), mikrofon (sesli mesaj/dikte). Her biri kullanılmadan önce açıklama gösterir.

**Hesap silme adresi (Play için gerekli):** uygulama içinden Ayarlar → "Hesabımı ve verilerimi sil"; web için `#/ayarlar`.
