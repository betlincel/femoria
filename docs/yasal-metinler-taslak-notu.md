# Yasal metinler: TASLAK notu (avukat incelemesi gerekir)

> **Bu belgedeki ve sitedeki tüm yasal metinler taslaktır; hukuki görüş değildir. Yayına almadan önce tüketici/e-ticaret ve KVKK konusunda deneyimli bir avukat tarafından incelenmelidir.**

## Metinler nerede?
| Metin | Sayfa (adres) | Kaynak | Onay nerede alınır / kaydedilir |
|---|---|---|---|
| Aydınlatma metni (KVKK) | `#/aydinlatma` | `js/kvkk.js` (`KVKK_VERSION`) | Kayıtta kutu (`giris.js`), eski hesaplarda zorunlu onay ekranı (`consent.js`); `profiles.kvkk_version/accepted_at` + `consents` (tetikleyiciyle) |
| Gizlilik politikası | `#/yasal/gizlilik` | `js/legal.js` | (bilgilendirme) |
| Kullanım koşulları | `#/yasal/kullanim-kosullari` | `js/legal.js` | Kayıt akışında henüz ayrı kutu YOK (aşağıda "Açık noktalar") |
| Ön bilgilendirme formu | `#/yasal/on-bilgilendirme` | `js/legal.js` | Ödeme adımında onay kutusu → `consents.on_bilgilendirme` |
| Mesafeli satış sözleşmesi | `#/yasal/mesafeli-satis` | `js/legal.js` | Ödeme adımı onay kutusu → `consents.mesafeli_satis` |
| İade / cayma / iptal | `#/yasal/iade-politikasi` | `js/legal.js` | Ödeme adımı onay kutusu → `consents.iade` |
| Kargo ve teslimat | `#/yasal/kargo-teslimat` | `js/legal.js` | (bilgilendirme) |
| Ödeme güvenliği | `#/yasal/odeme-guvenligi` | `js/legal.js` | (bilgilendirme) |
| Komisyon bilgisi | `#/yasal/komisyon` | `js/legal.js` (oran `COMMISSION_RATE`) | Satıcı ödeme hesabı formunda onay → `consents.satici_sozlesmesi` |
| Satıcı sözleşmesi | `#/yasal/satici-sozlesmesi` | `js/legal.js` | `#/odeme-hesabi` onay kutusu → `consents.satici_sozlesmesi` |
| Yasaklı ürünler (el emeği politikası) | `#/yasal/yasakli-urunler` | `js/legal.js` | Satıcı sözleşmesi onayına bağlı |
| Çerez ve yerel depolama bilgisi | `#/yasal/cerez` | `js/legal.js` | Bilgilendirme (çerez yok; yalnız zorunlu yerel depolama) |

Şirket/iletişim bilgileri tek yerde: `js/config.js → LEGAL`. Sürüm tarihleri: `js/legal.js → LEGAL_VERSION / LEGAL_UPDATED`, `js/kvkk.js → KVKK_VERSION`.

## Çerez beyanı doğrulandı mı?
Kod taranarak doğrulandı: `document.cookie` hiçbir yerde kullanılmaz; analitik/reklam SDK'sı yoktur. `localStorage` (oturum `femoria-auth`, `femoria:cart/address/draft/settings/place/...`) ve `sessionStorage` (oturum kimliği, Ayşe Abla konuşması, görüntülenen ürünler) kullanılır; hepsi sitenin çalışması için zorunludur. Metin buna göre "çerez kullanmıyoruz, yalnız zorunlu yerel depolama" şeklinde yazıldı. **Üçüncü taraf istekleri:** Google Fonts (IP aktarımı), OpenStreetMap Nominatim (konum), iyzico (ödeme sayfası) — metinlerde belirtildi. Yazı tipini kendi sunucumuzdan sunmak (self-host) Google IP aktarımını ortadan kaldırır (öneri, aşağı).

## Avukata sorulacaklar
1. **Mesafeli satış:** Aracı hizmet sağlayıcı ile satıcı rollerinin ayrımı doğru mu? Satıcılar gerçek kişi/esnaf muaf olabileceğinden, sözleşmede "satıcı" bilgilerinin (unvan, adres) alıcıya hangi aşamada ve nasıl gösterilmesi gerekir?
2. **Cayma istisnaları:** Ev yapımı gıda ve kişiye özel ürünler için ifademiz yeterli mi? Ambalajı açılmış hijyen ürünü (sabun, kozmetik) istisnası doğru uygulanıyor mu?
3. **Emanet/ödeme akışı:** Alıcı ödemesinin teslim onayına kadar iyzico pazaryerinde bekletilmesi ve otomatik onay süresi (7 gün) tüketici mevzuatıyla (iade sürelerinin 14 gün olması dahil) çelişiyor mu? Otomatik onaydan sonra cayma hakkı ne olur?
4. **Sorumluluk sınırlaması:** Kullanım koşullarındaki "ürünün niteliğinden doğrudan sorumlu değildir" ifadesi 6502 sayılı Kanun ve 6563 sayılı Kanun (aracı hizmet sağlayıcı yükümlülükleri) karşısında geçerli mi?
5. **Gıda ve kozmetik:** Evde üretilen gıdanın ve el yapımı sabun/kozmetiğin internetten satışı için gereken kayıt/izin/etiket yükümlülükleri nelerdir? Gerekirse bu kategoriler lansmanda kapatılmalı mı?
6. **KVKK:** Veri sorumlusu kim olacak (şirket)? VERBİS kaydı gerekli mi? Yurt dışı aktarımlar (Supabase-Frankfurt AB içinde; Google Gemini, Resend, OpenStreetMap, Google Fonts, Vercel) için m.9 mekanizması nedir; konum için "açık rıza" metni yeterli mi? T.C. kimlik ve IBAN'ın yalnız iyzico'ya iletilmesi doğru kurgu mu?
7. **Saklama süreleri:** Hesap silinince sipariş/ödeme/onay kayıtları ne kadar saklanmalı? (Şu an hesap silme `consents` satırlarını da siler: `on delete cascade`; yasal saklama gerekirse tablo yapısı değişmeli.)
8. **Ticari elektronik ileti:** "Öneri/bülten" e-postaları için izin ve İYS kaydı gerekir mi? Alt bilgideki tek tıkla çıkış yeterli mi?
9. **Yapay zekâ ile görsel düzenleme:** İlana otomatik eklenen "yapay zekâ ile düzenlenmiştir" notu ve alıcıyı yanıltma riski için ek bir beyan gerekir mi?
10. **Yaş sınırı:** "18 yaşından küçüklere yönelik değildir" yeterli mi, doğrulama gerekir mi?
11. **Uyuşmazlık:** Tüketici hakem heyeti parasal sınırları güncel mi (yıllık değişir)? Metne sabit rakam yazmadık.
12. **Satıcı sözleşmesi:** Komisyon, ödeme erteleme (sorun bildirimi açıkken), hesap kısıtlama ve tazmin maddeleri dengeli mi?

## Açık noktalar (koddaki eksikler — bilinen)
- **Kayıt ekranında "Kullanım koşulları" kutusu yok:** `js/views/giris.js` yalnız aydınlatma kutusunu ister. Kullanım koşulları onayı için kayıt formuna ikinci kutu eklenmeli ve `recordConsent("kullanim_kosullari", LEGAL_VERSION)` çağrılmalı (`giris.js` bu görevin kapsamı dışında bırakıldı; öneri olarak devredildi).
- **Yazı tipi self-host:** Google Fonts yerine `assets/fonts/` altından sunmak hem KVKK (IP aktarımı) hem hız için iyi; CSP'de `fonts.googleapis.com / gstatic` çıkarılabilir.
- **Mesafeli satış sözleşmesinin sipariş anındaki kopyası:** İdeal olarak alıcıya sipariş e-postasıyla PDF/metin kopyası gönderilir (kalıcı veri saklayıcı yükümlülüğü); şu an metin sayfada, onay kaydı `consents`'te.
