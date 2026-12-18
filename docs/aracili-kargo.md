# Aracılı kargo (ara model)

Satıcı alıcının adresini görmez. Gönderiyi Femoria (yönetici) kargo firmasında açar; satıcı paketi kodla şubeye bırakır.

## Akış
1. Alıcı kartla öder (teslimat adresi yazar). Adres `order_addresses` tablosuna taşınır; yalnız **alıcı ve yönetici** okur.
2. Satıcı: "Sipariş no FM-XXXXXXXX" görür, paketi hazırlar, **"Paketi hazırladım"** der.
3. Yönetici → **Yönetim → Gönderimler**: adres, satıcı, sipariş no görünür. Kargo firmasının sitesinde (bireysel müşteri) gönderi oluşturulur; **gönderi/teslim kodu** panele girilir → satıcıya bildirim.
4. Satıcı kodla şubeye bırakır, **"Şubeye bıraktım"** der → sipariş "kargoda", alıcıya bildirim.
5. Yönetici aynı sayfada **takip numarasını** ekler → alıcıya bildirim.

## Notlar
- Elden teslim siparişler değişmez. Kargo siparişinde satıcı kendi takip numarasını giremez (sunucu reddeder).
- Satıcıya paketleme ipuçları sipariş kartında açılır kutu olarak gösterilir; ayrıntı: yazı "el-yapimi-urunu-kargoya-guvenli-paketleme".
- Yönetim Özet sayfası "gönderi kodu bekleyen paket" ve "takip numarası eklenecek gönderi" sayılarını gösterir.
- Süreler: satıcı "5 gün içinde gönderim" kuralı aynen geçerli (`SHIP_DAYS`); yönetici kodu geciktirirse satıcı haksız yere cezalanmasın diye kodu aynı gün girin.
- Migration: `20261216000047_femoria_kargo.sql` (mevcut adresleri taşır, `orders.shipping_address` boşaltılır).
- İleride kargo entegratörü bağlanınca 3-5. adımlar otomatikleşir; veri modeli aynı kalır.
