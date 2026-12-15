-- =====================================================================
-- Femoria — Kendi barındırdığımız hafif hata izleme
--   1) client_errors: tarayıcıdan gelen hatalar (imza başına tek satır, count++ ile gruplanır)
--   2) log_client_error(...): anon/authenticated için TEK yazma yolu (security definer, uzunluk sınırı, hız sınırı)
--   3) admin_client_errors() / admin_clear_client_errors(): yalnız yönetici (is_admin) okur ve temizler
--   4) purge_old_client_errors(): 90 günden eski kayıtları siler (elle ya da zamanlayıcıyla çağrılır)
-- Kişisel veri tutulmaz: e-posta, telefon, adres, mesaj içeriği ve sorgu parametresi kaydedilmez.
-- Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

create table if not exists public.client_errors (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  message    text not null,
  stack      text,
  route      text,
  ua         text,
  user_id    uuid references public.profiles (id) on delete set null,
  ctx        text,
  sig        text not null unique,
  count      int not null default 1,
  constraint client_errors_message_len check (char_length(message) <= 500),
  constraint client_errors_stack_len   check (stack is null or char_length(stack) <= 2500),
  constraint client_errors_route_len   check (route is null or char_length(route) <= 120),
  constraint client_errors_ua_len      check (ua is null or char_length(ua) <= 200),
  constraint client_errors_ctx_len     check (ctx is null or char_length(ctx) <= 40),
  constraint client_errors_sig_len     check (char_length(sig) between 4 and 80)
);
create index if not exists client_errors_last_seen_idx on public.client_errors (last_seen desc);

-- Satır başına dakikalık hız sınırı için ek sütun (tek satır = tek imza)
alter table public.client_errors add column if not exists last_bump timestamptz not null default now();

-- RLS: tabloya doğrudan yazma/okuma yok; yalnız yönetici okur ve siler
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
grant select, delete on public.client_errors to authenticated;
drop policy if exists "client_errors: yönetici okur"  on public.client_errors;
drop policy if exists "client_errors: yönetici siler" on public.client_errors;
create policy "client_errors: yönetici okur"  on public.client_errors for select to authenticated using (public.is_admin());
create policy "client_errors: yönetici siler" on public.client_errors for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Kayıt işlevi: anonim ziyaretçi de çağırabilir; sınırlar sunucuda zorlanır
-- ---------------------------------------------------------------------
create or replace function public.log_client_error(
  p_message text, p_stack text default null, p_route text default null,
  p_ua text default null, p_ctx text default null, p_sig text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_msg text := left(btrim(coalesce(p_message, '')), 500);
  v_sig text := left(btrim(coalesce(p_sig, '')), 80);
  v_uid uuid := auth.uid();
  v_recent int;
begin
  if v_msg = '' then return; end if;
  if char_length(v_sig) < 4 then v_sig := md5(v_msg || coalesce(left(p_stack, 200), '')); end if;

  -- Genel koruma: son 1 dakikada en çok 200 yeni/güncel kayıt (tablo şişirme saldırısına karşı)
  select count(*) into v_recent from public.client_errors where last_bump > now() - interval '1 minute';
  if v_recent >= 200 then return; end if;

  -- Yeni imza ekler; var olan imzada sayaç en çok dakikada bir artar (hız sınırı)
  insert into public.client_errors (message, stack, route, ua, user_id, ctx, sig)
  values (v_msg, left(p_stack, 2500), left(p_route, 120), left(p_ua, 200),
          (select id from public.profiles where id = v_uid), left(p_ctx, 40), v_sig)
  on conflict (sig) do update
    set count     = public.client_errors.count + 1,
        last_seen = now(),
        last_bump = now()
    where public.client_errors.last_bump < now() - interval '1 minute';
end $$;
revoke all on function public.log_client_error(text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Yönetici: imzaya göre gruplu son hatalar + temizleme
-- ---------------------------------------------------------------------
create or replace function public.admin_client_errors(p_limit int default 100)
returns table (id uuid, message text, stack text, route text, ua text, ctx text, sig text, count int, created_at timestamptz, last_seen timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return query
    select e.id, e.message, e.stack, e.route, e.ua, e.ctx, e.sig, e.count, e.created_at, e.last_seen
      from public.client_errors e
     order by e.last_seen desc
     limit greatest(1, least(coalesce(p_limit, 100), 200));
end $$;
revoke all on function public.admin_client_errors(int) from public, anon;
grant execute on function public.admin_client_errors(int) to authenticated;

create or replace function public.admin_clear_client_errors()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.admin_guard();
  delete from public.client_errors where true;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.admin_clear_client_errors() from public, anon;
grant execute on function public.admin_clear_client_errors() to authenticated;

-- ---------------------------------------------------------------------
-- 90 günden eski kayıtları temizler. Zamanlayıcıya bağlı DEĞİL; elle ya da pg_cron ile çağrılır:
--   select public.purge_old_client_errors();
-- ---------------------------------------------------------------------
create or replace function public.purge_old_client_errors()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.client_errors where last_seen < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_old_client_errors() from public, anon, authenticated;
