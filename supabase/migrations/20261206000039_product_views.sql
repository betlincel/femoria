-- =====================================================================
-- Femoria — ürün görüntülenme sayacı (gizlilik dostu)
--   • product_view_counts(product_id, day, views): ürün + gün başına TEK satır.
--     Kim baktığı, IP, cihaz, oturum KAYDEDİLMEZ; yalnızca toplam sayı tutulur.
--   • track_product_view(p_product_id): herkese açık (anon dahil). Yalnız yayındaki
--     ('satista') ürünü sayar; satıcının kendi ürününü sayMAZ. Satırı upsert eder (views + 1).
--     Aynı kişinin aynı ürünü oturum başına bir kez saymasını İSTEMCİ sağlar
--     (js/views-track.js, sessionStorage). Sunucuda kişi izlenmediği için kişi bazlı sınır yoktur;
--     kaba sınır: aynı ürün için günde en çok 5000 sayım (sayacı şişirme saldırısını sınırlar).
--   • Tabloya doğrudan erişim yok: yazma yalnızca RPC ile; okuma RLS ile yalnız satıcının
--     kendi ürünleri, uygulama ise my_view_stats(p_days) kullanır.
--   • my_view_stats(p_days): oturumdaki satıcının ürünleri için gün bazlı satırlar
--     (product_id, day, views); toplamı istemci toplar. p_days 1..90 arasına kırpılır.
--   • purge_product_views(p_keep_days default 90): eski satırları siler.
--     ELLE ya da zamanlanmış çalıştırın (yalnız service_role / SQL editörü):
--       select public.purge_product_views();
--     pg_cron açıksa (Dashboard > Database > Extensions) günlük:
--       select cron.schedule('purge-product-views', '17 3 * * *', $$select public.purge_product_views()$$);
-- Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

create table if not exists public.product_view_counts (
  product_id uuid    not null references public.products (id) on delete cascade,
  day        date    not null,
  views      integer not null default 0 check (views >= 0),
  primary key (product_id, day)
);
create index if not exists product_view_counts_day_idx on public.product_view_counts (day);

alter table public.product_view_counts enable row level security;

revoke all on public.product_view_counts from public, anon, authenticated;
grant select on public.product_view_counts to authenticated;

drop policy if exists product_view_counts_owner_read on public.product_view_counts;
create policy product_view_counts_owner_read on public.product_view_counts
  for select to authenticated
  using (exists (select 1 from public.products p
                 where p.id = product_view_counts.product_id and p.seller_id = (select auth.uid())));

-- Herkese açık sayaç: kimlik/IP/cihaz okunmaz, saklanmaz.
create or replace function public.track_product_view(p_product_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_day date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if p_product_id is null then return; end if;

  -- Yalnız yayındaki ürün; satıcının kendi ürünü sayılmaz.
  if not exists (select 1 from public.products p
                  where p.id = p_product_id
                    and p.status = 'satista'
                    and p.seller_id is distinct from auth.uid()) then
    return;
  end if;

  insert into public.product_view_counts as c (product_id, day, views)
  values (p_product_id, v_day, 1)
  on conflict (product_id, day)
  do update set views = c.views + 1
     where c.views < 5000;   -- kaba kötüye kullanım sınırı (ürün/gün)
end $$;

revoke all on function public.track_product_view(uuid) from public;
grant execute on function public.track_product_view(uuid) to anon, authenticated;

-- Satıcının kendi ürünleri: gün bazlı görüntülenme
create or replace function public.my_view_stats(p_days integer default 14)
returns table (product_id uuid, day date, views integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.product_id, c.day, c.views
    from public.product_view_counts c
    join public.products p on p.id = c.product_id
   where p.seller_id = auth.uid()
     and c.day >= (now() at time zone 'Europe/Istanbul')::date - (greatest(1, least(coalesce(p_days, 14), 90)) - 1)
   order by c.day, c.product_id
$$;

revoke all on function public.my_view_stats(integer) from public, anon;
grant execute on function public.my_view_stats(integer) to authenticated;

-- 90 günden eski satırları sil (elle ya da zamanlanmış)
create or replace function public.purge_product_views(p_keep_days integer default 90)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  delete from public.product_view_counts
   where day < (now() at time zone 'Europe/Istanbul')::date - greatest(coalesce(p_keep_days, 90), 1);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.purge_product_views(integer) from public, anon, authenticated;
