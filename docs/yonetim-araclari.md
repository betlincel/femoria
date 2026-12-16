# Yönetim araçları (canlı öncesi)

Migration: `supabase/migrations/20261206000044_admin_tools.sql` (idempotent). Deploy edilecek fonksiyon: **`odeme`** (yeni `admin_dispute` kipi + askı denetimi; `_shared/orders.ts` küçük eklemeler).

## Sekmeler (Yönetim, `#/yonetim`)
Açılış her zaman **Özet**. Sekme şeridi yatay kaydırılır.
- **Özet**: `admin_daily_summary()` tek RPC. Bugün / 7 gün (yeni üye, satıcı, ürün, ödenen sipariş, ciro), bekleyen moderasyon, uyuşmazlık, ödeme hatası ve site hatası (24 saat), ödeme hesabı bağlayan satıcı oranı, son 14 gün SVG çubuk grafiği. Kutucuklar ilgili sekmeye gider. Ciro = kupon sonrası ÖDENEN tutar, iade edilenler hariç; gün sınırı Türkiye saati.
- **Uyuşmazlıklar** (eski "Sorunlar" yerine; `?sekme=sorunlar` buraya yönlenir): bekleyen/çözülen tek liste. Yalnız ad gösterilir. Kararlar:
  - *Alıcıya iade et*: `odeme` fonksiyonu `admin_dispute` kipi → mevcut `refundOrder` (kupon sonrası ödenen tutar, stok geri, iptal).
  - *Satıcıya öde*: aynı kip → mevcut `approveOrder` (iyzico onayı).
  - *Yalnız kapat*: `admin_resolve_dispute` RPC, para hareketi yok.
  - Her karar `admin_audit`'e yazılır ve alıcı + satıcıya `notify()` gider (`_admin_dispute_finish`).
  - **İyzico hata verirse yöneticinin iyzico panelinden manuel iade etmesi gerekir**; sonra "Yalnız kapat". Ekranda bu uyarı sürekli görünür.
- **Kullanıcılar**: ad / e-posta araması (e-posta yalnız admin RPC'sinde), rozetler, sayılar, çekmece (son siparişler, ürünler, şikâyetler, yönetici kayıtları). **Askıya al** (neden zorunlu) / **Askıyı kaldır**.

## Askıya alma (sunucuda zorunlu)
`profiles.suspended_at / suspended_reason / suspended_by` (kullanıcı değiştiremez; `profiles_z_protect_suspension`). Askıdayken:
- yeni ürün / taslağı yayına alma: `products_a0_suspended`; ürünler listelerden gizlenir: kısıtlayıcı SELECT politikası (product_listing, nearby_products dahil; satıcı kendi ürününü görür)
- yeni sipariş (alıcı veya satıcı), yeni sohbet, mesaj, yorum, kupon kullanımı/oluşturma: tetikleyiciler (`*_a0_suspended`, hata kodu FP002)
- `odeme` fonksiyonunda checkout / offer_checkout / order_checkout reddedilir
- Serbest: giriş, devam eden siparişlerin onayı/iptal-iadesi/kargosu, bildirimler.
- Kendini ve başka yöneticiyi askıya alma engelli. Kullanıcı üstte "Hesabınız askıya alındı: <neden>. Destek: <e-posta>" bandını görür (`LEGAL.email` boşsa Destek sayfasına bağlanır).

## Denetim kaydı
`admin_audit` (kim, ne zaman, ne yaptı, hedef, not, meta). Yalnız yönetici okur; hiçbir rol güncelleyemez/silemez. Eylemler: `user_suspend`, `user_unsuspend`, `dispute_refund`, `dispute_release`, `dispute_close`.

## Test
`node scripts/check.mjs`; arayüz: `scripts/mobil-test/yonetim-araclari-test.cjs`. SQL senaryoları yerel PostgreSQL 16'da (Supabase kaplamalarıyla) iki kez çalıştırılıp denendi.
