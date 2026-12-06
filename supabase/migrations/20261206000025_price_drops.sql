-- =====================================================================
-- Femoria — "Fiyatı düşenler"
--   • products.old_price / price_dropped_at: fiyat DÜŞÜNCE tetikleyici yazar.
--   • İstemci bu sütunları yazamaz (sütun yetkisi verilmez + tetikleyici
--     ekleme sırasında sıfırlar, güncellemede istemciden geleni yok sayar).
--   • product_listing görünümü iki sütunu da taşır.
--   • Düşüş 14 gün geçerlidir: görünümü okuyan taraf
--       price_dropped_at > now() - interval '14 days' and old_price > price
--     koşuluyla süzer (istemci de aynı kontrolü yapar).
-- Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

alter table public.products add column if not exists old_price        numeric;
alter table public.products add column if not exists price_dropped_at timestamptz;

create or replace function public.products_price_drop()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  fresh boolean;
begin
  if tg_op = 'INSERT' then
    new.old_price        := null;
    new.price_dropped_at := null;
    return new;
  end if;

  -- İstemci bu alanları değiştiremez: önce eski değerleri geri yaz.
  if public.is_end_user() then
    new.old_price        := old.old_price;
    new.price_dropped_at := old.price_dropped_at;
  end if;

  if new.price is not distinct from old.price then
    -- Fiyat değişmedi: süresi dolmuş düşüşü temizle, gerisine dokunma.
    if new.price_dropped_at is not null and new.price_dropped_at <= now() - interval '14 days' then
      new.old_price := null;
      new.price_dropped_at := null;
    end if;
    return new;
  end if;

  fresh := old.price_dropped_at is not null
       and old.price_dropped_at > now() - interval '14 days'
       and old.old_price is not null and old.old_price > old.price;

  if new.price is not null and new.price > 0 and old.price is not null and new.price < old.price then
    -- Düşüş: ilk (en yüksek) taze fiyat korunur, yoksa önceki fiyat yazılır.
    new.old_price        := case when fresh then old.old_price else old.price end;
    new.price_dropped_at := now();
  elsif new.price is null or new.old_price is null or new.price >= new.old_price then
    -- Fiyat eski fiyata ya da üstüne çıktı: düşüş geçersiz.
    new.old_price        := null;
    new.price_dropped_at := null;
  end if;
  return new;
end $$;

-- "products_b_": products_a_guard'dan SONRA çalışsın
drop trigger if exists products_b_price_drop on public.products;
create trigger products_b_price_drop before insert or update on public.products
  for each row execute function public.products_price_drop();

-- İstemciye sütun yetkisi verilmez (20261121000022'deki sütun listesinde yok); salt okuma açık kalır.

-- ---------- Ürün listesi görünümü (20261117000018 tanımı; p.* yeni sütunları da taşır) ----------
drop view if exists public.product_listing;
create view public.product_listing with (security_invoker = true) as
select p.*,
       coalesce(pp.payout_ready, false) as seller_payout_ready,
       (coalesce(pp.email_verified, false) or coalesce(pp.phone_verified, false) or coalesce(pp.identity_verified, false)) as seller_verified,
       coalesce(rs.rating, 0) as seller_rating,
       coalesce(rs.cnt, 0) as seller_review_count
  from public.products p
  join public.public_profiles pp on pp.id = p.seller_id
  left join lateral (
    select round(avg(r.rating)::numeric, 1) as rating, count(*) as cnt
      from public.reviews r where r.seller_id = p.seller_id
  ) rs on true
 where p.status = 'satista';
grant select on public.product_listing to anon, authenticated;

-- Taze düşüşleri hızlı listelemek için
create index if not exists products_price_dropped_idx on public.products (price_dropped_at desc)
  where old_price is not null and status = 'satista';
