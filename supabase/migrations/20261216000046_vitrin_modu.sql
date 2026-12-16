-- =====================================================================
-- Femoria — VİTRİN MODU (ödeme kapalı) sunucu bayrağı
--   • app_flags(key, value): herkes okuyabilir, yalnız SQL Editor / service_role yazar.
--   • payments_enabled = false iken:
--       - satıcı ödeme hesabı (payout_ready) olmadan ürün yayınlayabilir (FP001 kuralı atlanır),
--       - 'odeme' Edge Function checkout/offer/order işlemlerini reddeder.
--   • Ödemeyi açmak:  update public.app_flags set value = true where key = 'payments_enabled';
--   Tekrar çalıştırılabilir. Varsayılan: KAPALI (vitrin modu).
-- =====================================================================
create table if not exists public.app_flags (
  key   text primary key,
  value boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.app_flags enable row level security;
drop policy if exists app_flags_read on public.app_flags;
create policy app_flags_read on public.app_flags for select using (true);
revoke insert, update, delete on public.app_flags from anon, authenticated;

insert into public.app_flags (key, value) values ('payments_enabled', false)
on conflict (key) do nothing;

create or replace function public.payments_enabled() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select value from public.app_flags where key = 'payments_enabled'), false)
$$;
grant execute on function public.payments_enabled() to anon, authenticated;

-- Ürün yayınlama kuralı: ödeme kapalıyken atla (migration 35'in işlevi + tek satır)
create or replace function public.products_payout_required()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_check boolean := false;
begin
  if (not public.is_end_user())
     or public.is_admin()
     or not public.payments_enabled()
     or coalesce(current_setting('femoria.mod_rpc', true), '') = '1' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_check := new.status::text <> 'taslak';
  else
    v_check := old.status::text = 'taslak' and new.status::text in ('satista', 'incelemede', 'satildi');
  end if;

  if v_check and not coalesce((select p.payout_ready from public.profiles p where p.id = new.seller_id), false) then
    raise exception 'Ürün yayınlamadan önce ödeme hesabınızı bağlamanız gerekiyor.'
      using errcode = 'FP001', hint = 'odeme-hesabi';
  end if;
  return new;
end $$;
revoke execute on function public.products_payout_required() from public, anon, authenticated;
