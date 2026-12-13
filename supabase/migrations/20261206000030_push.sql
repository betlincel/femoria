-- =====================================================================
-- Femoria — Bildirimler 2. aşama: canlı bildirim (Realtime) ve Web Push
--   1) notifications: Realtime yayınına eklenir (RLS: kullanıcı yalnız kendi satırını alır),
--      push_sent_at / push_note: push kuyruğu işareti (zamanlayıcı + push-gonder işlevi kullanır)
--   2) push_subscriptions: tarayıcı/telefon abonelikleri (kullanıcı başına en fazla 10)
--   3) notification_push_allowed(): push için tercih kuralı (e-postadaki kategori tercihleri geçerli)
-- Tekrar çalıştırılabilir (idempotent). Eski migration'lara dokunmaz.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Bildirim tablosu: push işareti + Realtime
-- ---------------------------------------------------------------------
alter table public.notifications add column if not exists push_note text;  -- gonderildi | abonelik yok | kullanıcı kapattı | sınır | eskidi | eski
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'notifications' and column_name = 'push_sent_at') then
    alter table public.notifications add column push_sent_at timestamptz;
    -- Eski bildirimler için artık push gönderilmez (yalnız bundan sonrakiler)
    update public.notifications set push_sent_at = now(), push_note = 'eski' where push_sent_at is null;
  end if;
end $$;

create index if not exists notifications_push_pending_idx on public.notifications (created_at)
  where push_sent_at is null and user_id is not null;
create index if not exists notifications_push_recent_idx on public.notifications (user_id, link, push_sent_at desc)
  where push_note = 'gonderildi';

-- Canlı bildirim: INSERT olayları Realtime'dan akar. Satır görünürlüğü mevcut RLS ("sahibi görür") ile sınırlıdır;
-- istemci ayrıca user_id filtresi kullanır. (Bildirim içeriği başkasına asla yayınlanmaz.)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2) Push abonelikleri
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fail_count int not null default 0,
  constraint push_endpoint_ok check (endpoint ~ '^https://[^[:space:]]+$' and char_length(endpoint) between 20 and 1000),
  constraint push_p256dh_ok  check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  constraint push_auth_ok    check (auth ~ '^[A-Za-z0-9_-]{20,32}$'),
  constraint push_ua_ok      check (user_agent is null or char_length(user_agent) <= 200)
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "push: sahibi görür"  on public.push_subscriptions;
drop policy if exists "push: sahibi ekler"  on public.push_subscriptions;
drop policy if exists "push: sahibi siler"  on public.push_subscriptions;
create policy "push: sahibi görür" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "push: sahibi ekler" on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "push: sahibi siler" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Güncelleme yok (kullanıcı başkasına devredemez, sayaçları değiştiremez); yalnız gerekli yetkiler
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Kullanıcı başına en fazla 10 abonelik (telefon + bilgisayar + birkaç tarayıcıya yeter)
create or replace function public.push_subscriptions_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('push_sub:' || new.user_id::text));
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 10 then
    raise exception 'En fazla 10 cihaza bildirim ekleyebilirsiniz. Önce birini kaldırın.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists push_subscriptions_a_limit on public.push_subscriptions;
create trigger push_subscriptions_a_limit before insert on public.push_subscriptions
  for each row execute function public.push_subscriptions_limit();

-- Aynı cihaz/tarayıcıya başka bir hesapla girildiğinde abonelik yeni hesaba geçer (eski sahip artık o cihaza bildirim almaz).
-- Doğrudan INSERT, endpoint başka hesapta kayıtlıyken "unique" hatası verir; istemci bu işlevi kullanır.
create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid := auth.uid(); v_id uuid; v_owner uuid;
begin
  if v is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;
  if public.rate_hit('push_reg:' || v::text, 'push_reg', 8, 40) then
    raise exception 'Çok sık işlem yaptınız, biraz bekleyin.' using errcode = 'P0001';
  end if;
  select id, user_id into v_id, v_owner from public.push_subscriptions where endpoint = p_endpoint for update;
  if found then
    if v_owner <> v then
      perform pg_advisory_xact_lock(hashtext('push_sub:' || v::text));
      if (select count(*) from public.push_subscriptions where user_id = v) >= 10 then
        raise exception 'En fazla 10 cihaza bildirim ekleyebilirsiniz. Önce birini kaldırın.' using errcode = 'P0001';
      end if;
    end if;
    update public.push_subscriptions
       set user_id = v, p256dh = p_p256dh, auth = p_auth, user_agent = left(p_ua, 200), fail_count = 0
     where id = v_id;
    return v_id;
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v, p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 3) Push için tercih kuralı
--    • Zorunlu (işlemsel) türler her zaman gider (iptal, sorun, ödeme hesabı, ilan, yönetici)
--    • E-postadaki kategori tercihleri (siparis, mesaj, teklif, fiyat) aynen geçerlidir;
--      e-posta ana anahtarı push'u etkilemez: push'un ana anahtarı "abone olmak"tır
--    • 'oneri' (ticari) yalnız açık rıza ile; 'hos_geldin' push olarak gitmez
-- ---------------------------------------------------------------------
create or replace function public.notification_push_allowed(p_user uuid, p_kind text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pr record; cat text := public.notification_category(p_kind);
begin
  if p_user is null then return false; end if;
  if public.notification_mandatory(p_kind) then return true; end if;
  if cat = 'hesap' then return false; end if;
  select notification_prefs into pr from public.profiles where id = p_user;
  if not found then return false; end if;
  if cat = 'yonetim' then return true; end if;
  if cat = 'oneri' then return coalesce(pr.notification_prefs ->> 'oneri', '') = 'true'; end if;
  return coalesce(pr.notification_prefs ->> cat, 'true') <> 'false';
end $$;

-- ---------------------------------------------------------------------
-- 4) Yetkiler
-- ---------------------------------------------------------------------
revoke execute on function public.push_subscriptions_limit() from public, anon, authenticated;
revoke execute on function public.register_push_subscription(text, text, text, text) from public, anon;
revoke execute on function public.notification_push_allowed(uuid, text) from public, anon, authenticated;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.notification_push_allowed(uuid, text) to service_role;
