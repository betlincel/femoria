-- Femoria — yarış durumları ve kalıcı hız sınırı
--  1) Onay / iade çakışması: ödeme hareketi başlamadan önce sipariş atomik olarak "işleniyor" yapılır;
--     aynı anda gelen ikinci istek (onay + iade, çift iade, zamanlayıcı + kullanıcı) bu durumu görüp reddedilir.
--  2) Aynı kabul edilmiş teklifle iki açık/ödenmiş sipariş açılamaz (veritabanı düzeyinde tekil dizin).
--  3) Ayşe Abla hız sınırı artık veritabanında tutulur (işlev örnekleri arasında paylaşılır, yeniden başlayınca sıfırlanmaz).

-- ---------- 1) Sipariş "işleniyor" durumu ----------
alter table public.orders add column if not exists payout_claimed_at timestamptz;
alter table public.orders drop constraint if exists orders_payout_status_check;
alter table public.orders add constraint orders_payout_status_check
  check (payout_status in ('yok', 'bekliyor', 'isleniyor', 'onaylandi', 'iade'));

-- Edge Function'lar (service_role) çağırır: siparişi işlem için atomik olarak sahiplenir.
create or replace function public.claim_order_payout(p_order_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.orders
     set payout_status = 'isleniyor', payout_claimed_at = now()
   where id = p_order_id and payment_status = 'odendi' and payout_status = 'bekliyor' and status <> 'iptal';
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- İşlem başarısız olursa siparişi tekrar "bekliyor" durumuna döndürür.
create or replace function public.release_order_payout(p_order_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.orders set payout_status = 'bekliyor', payout_claimed_at = null
   where id = p_order_id and payout_status = 'isleniyor';
$$;

-- Çökme sonrası takılı kalan sahiplenmeleri (10 dakikadan eski) serbest bırakır; zamanlayıcı çağırır.
create or replace function public.release_stale_payout_claims()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.orders set payout_status = 'bekliyor', payout_claimed_at = null
   where payout_status = 'isleniyor' and payout_claimed_at < now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.claim_order_payout(uuid), public.release_order_payout(uuid), public.release_stale_payout_claims() from public, anon, authenticated;
grant execute on function public.claim_order_payout(uuid), public.release_order_payout(uuid), public.release_stale_payout_claims() to service_role;

-- ---------- 2) Teklif tek kullanımlık ----------
do $$
begin
  if exists (
    select 1 from public.orders where offer_id is not null and payment_status in ('bekliyor', 'odendi')
    group by offer_id having count(*) > 1
  ) then
    raise notice 'Aynı teklife bağlı birden fazla açık sipariş var; tekil dizin oluşturulmadı. Elle temizleyip migration''ı yeniden çalıştırın.';
  else
    create unique index if not exists orders_offer_active_uniq on public.orders (offer_id)
      where offer_id is not null and payment_status in ('bekliyor', 'odendi');
  end if;
end $$;

-- ---------- 3) Kalıcı hız sınırı ----------
create table if not exists public.rate_hits (
  id    bigint generated always as identity primary key,
  key   text not null,
  mode  text not null,
  at    timestamptz not null default now()
);
create index if not exists rate_hits_key_idx on public.rate_hits (key, mode, at desc);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;
grant all on public.rate_hits to service_role;

-- true = sınır aşıldı (istek reddedilmeli). Aynı anahtar için çağrılar sıraya girer (danışma kilidi).
create or replace function public.rate_hit(p_key text, p_mode text, p_per_min int, p_per_hour int)
returns boolean language plpgsql security definer set search_path = public as $$
declare per_min int; per_hour int;
begin
  perform pg_advisory_xact_lock(hashtext(p_mode || '|' || p_key));
  delete from public.rate_hits where key = p_key and mode = p_mode and at < now() - interval '1 hour';
  select count(*) filter (where at > now() - interval '1 minute'), count(*) into per_min, per_hour
    from public.rate_hits where key = p_key and mode = p_mode;
  if per_min >= p_per_min or per_hour >= p_per_hour then return true; end if;
  insert into public.rate_hits (key, mode) values (p_key, p_mode);
  return false;
end $$;
revoke all on function public.rate_hit(text, text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, text, int, int) to service_role;

-- Eski kayıtları temizleyen yardımcı (zamanlayıcı çağırır)
create or replace function public.purge_rate_hits() returns void language sql security definer set search_path = public as $$
  delete from public.rate_hits where at < now() - interval '2 hours';
$$;
revoke all on function public.purge_rate_hits() from public, anon, authenticated;
grant execute on function public.purge_rate_hits() to service_role;
