# Ödeme hesabı zorunluluğu (sunucu tarafı)

Yeni ürün yayınlamadan önce satıcının ödeme hesabı (`profiles.payout_ready = true`) bağlı olmalı.

- **İstemci:** `js/views/sat.js` yayından önce kontrol eder (kullanıcı dostu yönlendirme). Sunucu hatası `FP001` gelirse aynı "Önce ödeme hesabınızı bağlayın" diyaloğu → `#/odeme-hesabi?next=%2Fsat`.
- **Sunucu:** `supabase/migrations/20261206000035_payout_enforce.sql` — `products_a_payout` tetikleyicisi. Kapsam: yeni ürün INSERT'ü (taslak hariç) ve `taslak` → `satista/incelemede/satildi` geçişi. Yayındaki ürünün fiyat/stok/açıklama düzenlemesi ve moderasyon geçişleri etkilenmez. service_role, yönetici ve `femoria.mod_rpc` bayraklı RPC muaf. Mevcut ürünlere dokunulmaz.
- **payout_ready koruması:** `profiles_protect` tetikleyicisi (20261121000022) kullanıcının `payout_ready`'yi değiştirmesini engeller (INSERT'te false, UPDATE'te eski değer); yalnız service_role (odeme edge function) set eder.

## Elle test (SQL Editor)

Önce `select id from profiles limit 2;` ile iki kullanıcı seçin: A (payout_ready=false), B (true). Kullanıcı gibi davranmak için:

```sql
begin;
select set_config('request.jwt.claims', '{"sub":"<A_ID>","role":"authenticated"}', true);
set local role authenticated;

-- 1) payout_ready=false satıcı: HATA beklenir (FP001, "Ürün yayınlamadan önce ödeme hesabınızı bağlamanız gerekiyor.")
insert into products (seller_id, title, category, price, delivery, photos, status, approx_lat, approx_lng)
values ('<A_ID>', 'Test', '<geçerli_kategori>', 10, 'kargo', '{x.jpg}', 'satista', 41, 39.7);
rollback;

-- 2) Kendi profilinde payout_ready=true: hata vermez ama DEĞİŞMEZ
begin;
select set_config('request.jwt.claims', '{"sub":"<A_ID>","role":"authenticated"}', true);
set local role authenticated;
update profiles set payout_ready = true where id = '<A_ID>';
select payout_ready from profiles where id = '<A_ID>';   -- false kalmalı
rollback;

-- 3) payout_ready=true satıcı (B): insert GEÇER (status 'incelemede' olur)
-- 4) Yönetici (admins tablosundaki kullanıcı): sub = <ADMIN_ID> ile aynı insert GEÇER
-- 5) Yayındaki ürünün fiyatı: update products set price = price + 1 where id = '<A'nın eski ürünü>'; GEÇER
```
