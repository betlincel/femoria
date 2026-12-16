-- =====================================================================
-- Femoria — CANLI İÇİN YÖNETİM ARAÇLARI
--   1) admin_audit: yöneticinin her kararının değişmez kaydı (kim, ne zaman, ne yaptı, hedef, not). Yalnız yönetici okur.
--   2) Hesap askıya alma: profiles.suspended_at / suspended_reason / suspended_by (kullanıcı değiştiremez)
--      SUNUCUDA ZORUNLU (mevcut tetikleyiciler korunur, yenileri eklenir):
--        • askıdaki kullanıcı YENİ ürün oluşturamaz / taslağı yayına alamaz
--        • ürünleri listelerden gizlenir (products için kısıtlayıcı SELECT politikası → product_listing, nearby_products dahil)
--        • yeni sipariş (alıcı ya da satıcı olarak), yeni sohbet, mesaj, yorum, kupon kullanımı/oluşturma engellenir
--        • devam eden siparişler / ödemeler yarıda kalmaz (onay, iptal-iade, kargo, bildirimler çalışır)
--   3) Yönetici işlevleri (hepsi security definer + admin_guard(); yalnız authenticated çağırabilir):
--        admin_daily_summary(), admin_users(q,limit), admin_user_detail(uuid),
--        admin_suspend_user(uuid,text), admin_unsuspend_user(uuid,text),
--        admin_dispute_list(text), admin_resolve_dispute(uuid,text)  (para hareketi OLMADAN kapatma)
--      İade / satıcıya ödeme: "odeme" Edge Function'ının "admin_dispute" kipi (refundOrder / approveOrder yeniden kullanılır);
--      sonrasında service_role _admin_dispute_finish() ile audit + bildirim yazar.
--   4) is_suspended(uuid): RLS ve Edge Function için tek doğruluk kaynağı.
-- Tekrar tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Denetim kaydı
-- ---------------------------------------------------------------------
create table if not exists public.admin_audit (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  actor_id    uuid not null,                 -- işlemi yapan yönetici (auth.users.id; silinse de kayıt kalır)
  action      text not null check (char_length(action) between 2 and 60),
  target_type text not null check (char_length(target_type) between 2 and 40),
  target_id   text not null check (char_length(target_id) <= 80),
  note        text check (note is null or char_length(note) <= 1000),
  meta        jsonb not null default '{}'::jsonb
);
create index if not exists admin_audit_created_idx on public.admin_audit (created_at desc);
create index if not exists admin_audit_target_idx  on public.admin_audit (target_type, target_id, created_at desc);
alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;
grant select on public.admin_audit to authenticated;
drop policy if exists "admin_audit: yönetici okur" on public.admin_audit;
create policy "admin_audit: yönetici okur" on public.admin_audit for select to authenticated using (public.is_admin());
-- Yazma yalnız aşağıdaki içeriden işlevlerle; güncelleme/silme hiçbir rolde yok (yalnız tablo sahibi)

create or replace function public._admin_audit(p_actor uuid, p_action text, p_target_type text, p_target_id text, p_note text default null, p_meta jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.admin_audit (actor_id, action, target_type, target_id, note, meta)
  values (p_actor, p_action, p_target_type, left(p_target_id, 80), nullif(left(btrim(coalesce(p_note, '')), 1000), ''), coalesce(p_meta, '{}'::jsonb));
$$;
revoke all on function public._admin_audit(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public._admin_audit(uuid, text, text, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- 2) Askı alanları + koruma
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists suspended_at     timestamptz;
alter table public.profiles add column if not exists suspended_reason text;
alter table public.profiles add column if not exists suspended_by     uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_suspended_reason_len') then
    alter table public.profiles add constraint profiles_suspended_reason_len
      check (suspended_reason is null or char_length(suspended_reason) <= 300);
  end if;
end $$;
create index if not exists profiles_suspended_idx on public.profiles (suspended_at) where suspended_at is not null;

-- Kullanıcı (PostgREST: current_user = authenticated/anon) askı alanlarına dokunamaz; yönetici RPC'leri (definer) dokunabilir.
create or replace function public.profiles_protect_suspension()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.suspended_at := null; new.suspended_reason := null; new.suspended_by := null;
    else
      new.suspended_at := old.suspended_at; new.suspended_reason := old.suspended_reason; new.suspended_by := old.suspended_by;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.profiles_protect_suspension() from public, anon, authenticated;
drop trigger if exists profiles_z_protect_suspension on public.profiles;
create trigger profiles_z_protect_suspension before insert or update on public.profiles
  for each row execute function public.profiles_protect_suspension();

-- Askıda mı? (RLS ifadesinde anon da çağırır; yalnız boolean döner)
create or replace function public.is_suspended(p_user uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select suspended_at is not null from public.profiles where id = p_user), false);
$$;
revoke all on function public.is_suspended(uuid) from public;
grant execute on function public.is_suspended(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 3) Sunucu tarafı engeller (yeni işlemler). Hata kodu FP002; istemci mesaj metnini gösterir.
-- ---------------------------------------------------------------------
create or replace function public.guard_suspended_products()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.seller_id) then
    if tg_op = 'INSERT' or (old.status::text = 'taslak' and new.status::text <> 'taslak') then
      raise exception 'Hesabınız askıya alındığı için ürün yayınlayamazsınız.' using errcode = 'FP002';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists products_a0_suspended on public.products;
create trigger products_a0_suspended before insert or update of status on public.products
  for each row execute function public.guard_suspended_products();

create or replace function public.guard_suspended_orders()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.buyer_id) or public.is_suspended(new.seller_id) then
    raise exception 'Hesap askıya alındığı için yeni sipariş oluşturulamaz.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists orders_a0_suspended on public.orders;
create trigger orders_a0_suspended before insert on public.orders
  for each row execute function public.guard_suspended_orders();

create or replace function public.guard_suspended_conversations()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.buyer_id) then
    raise exception 'Hesabınız askıya alındığı için yeni sohbet başlatamazsınız.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists conversations_a0_suspended on public.conversations;
create trigger conversations_a0_suspended before insert on public.conversations
  for each row execute function public.guard_suspended_conversations();

-- Mesaj: yalnız son kullanıcı (sistem notları ve sunucu yazımları sender_id = null / service_role olarak etkilenmez)
create or replace function public.guard_suspended_messages()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.sender_id is not null and public.is_end_user() and public.is_suspended(new.sender_id) then
    raise exception 'Hesabınız askıya alındığı için mesaj gönderemezsiniz.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists messages_a0_suspended on public.messages;
create trigger messages_a0_suspended before insert on public.messages
  for each row execute function public.guard_suspended_messages();

create or replace function public.guard_suspended_reviews()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.reviewer_id) then
    raise exception 'Hesabınız askıya alındığı için yorum yazamazsınız.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists reviews_a0_suspended on public.reviews;
create trigger reviews_a0_suspended before insert on public.reviews
  for each row execute function public.guard_suspended_reviews();

-- Kupon kullanımı (coupon_reserve bu tabloya yazar) ve kupon oluşturma
create or replace function public.guard_suspended_coupon_use()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.user_id) then
    raise exception 'Hesabınız askıya alındığı için kupon kullanamazsınız.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists coupon_redemptions_a0_suspended on public.coupon_redemptions;
create trigger coupon_redemptions_a0_suspended before insert on public.coupon_redemptions
  for each row execute function public.guard_suspended_coupon_use();

create or replace function public.guard_suspended_coupons()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_suspended(new.seller_id) then
    raise exception 'Hesabınız askıya alındığı için kupon oluşturamazsınız.' using errcode = 'FP002';
  end if;
  return new;
end $$;
drop trigger if exists coupons_a0_suspended on public.coupons;
create trigger coupons_a0_suspended before insert on public.coupons
  for each row execute function public.guard_suspended_coupons();

revoke execute on function public.guard_suspended_products(), public.guard_suspended_orders(), public.guard_suspended_conversations(),
  public.guard_suspended_messages(), public.guard_suspended_reviews(), public.guard_suspended_coupon_use(), public.guard_suspended_coupons()
  from public, anon, authenticated;

-- Listelerden gizleme: KISITLAYICI (restrictive) politika, mevcut izinli politikalarla VE'lenir. Satıcı kendi ürününü görür.
-- (Yönetici ürünleri admin_products RPC'siyle görür; o RLS'i atlar.)
drop policy if exists "askıdaki satıcının ürünleri gizli" on public.products;
create policy "askıdaki satıcının ürünleri gizli" on public.products as restrictive for select
  using (seller_id = (select auth.uid()) or not public.is_suspended(seller_id));

-- ---------------------------------------------------------------------
-- 4) Uyuşmazlık: liste, para hareketsiz kapatma, karar sonrası kayıt + bildirim
-- ---------------------------------------------------------------------
-- Ödenen tutar = adet x liste fiyatı - kupon indirimi. Yalnız ad gösterilir (e-posta/telefon/adres yok).
create or replace function public.admin_dispute_list(p_status text default 'acik')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.disputed_at desc) from (
    select o.id, o.disputed_at, o.dispute_status, o.dispute_reason, o.dispute_note, o.conversation_id,
           o.quantity * o.unit_price - coalesce(o.discount_amount, 0) as amount,
           coalesce(o.discount_amount, 0) as discount,
           o.payment_status, o.payout_status, o.shipping_status, o.status,
           coalesce(p.title, c.product_title) as product_title,
           b.full_name as buyer_name, s.full_name as seller_name,
           a.action as resolution, a.note as resolution_note, a.created_at as resolved_at
      from public.orders o
      left join public.products p on p.id = o.product_id
      left join public.conversations c on c.id = o.conversation_id
      left join public.profiles b on b.id = o.buyer_id
      left join public.profiles s on s.id = o.seller_id
      left join lateral (select action, note, created_at from public.admin_audit
                          where target_type = 'order' and target_id = o.id::text and action like 'dispute\_%'
                          order by id desc limit 1) a on true
     where o.dispute_status = case when p_status = 'acik' then 'acik' else 'kapandi' end
     order by o.disputed_at desc limit 100) x), '[]'::jsonb);
end $$;

-- Karar sonrası ortak adım: audit + iki tarafa bildirim. Yalnız service_role (Edge Function) ve aşağıdaki RPC çağırır.
create or replace function public._admin_dispute_finish(p_actor uuid, p_order uuid, p_action text, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_link text; v_amount numeric;
begin
  if p_action not in ('dispute_refund', 'dispute_release', 'dispute_close') then raise exception 'Geçersiz karar'; end if;
  select * into o from public.orders where id = p_order;
  if not found then raise exception 'Sipariş bulunamadı'; end if;
  v_link := '/sohbet/' || o.conversation_id;
  v_amount := o.quantity * o.unit_price - coalesce(o.discount_amount, 0);
  perform public._admin_audit(p_actor, p_action, 'order', o.id::text, v_note,
    jsonb_build_object('amount', v_amount, 'buyer_id', o.buyer_id, 'seller_id', o.seller_id));
  perform public.notify(o.buyer_id, 'sorun',
    case p_action when 'dispute_refund' then 'Sorun bildiriminiz sonuçlandı: ödemeniz iade ediliyor'
                  when 'dispute_release' then 'Sorun bildiriminiz incelendi'
                  else 'Sorun bildiriminiz incelendi ve kapatıldı' end,
    case p_action when 'dispute_refund' then 'Femoria ekibi sorunu inceledi ve ödemenizin kartınıza iadesine karar verdi. İade bankanıza göre birkaç iş günü içinde yansır.'
                  when 'dispute_release' then 'Femoria ekibi sorunu inceledi; ödeme satıcıya aktarılacak.'
                  else 'Femoria ekibi sorun bildiriminizi inceledi ve kapattı.' end
      || coalesce(' Not: ' || v_note, ''), v_link);
  perform public.notify(o.seller_id, 'sorun',
    case p_action when 'dispute_refund' then 'Sorunlu sipariş alıcıya iade edildi'
                  when 'dispute_release' then 'Sorun sonuçlandı: ödeme size aktarılıyor'
                  else 'Sorun bildirimi kapatıldı' end,
    case p_action when 'dispute_refund' then 'Femoria ekibi bu siparişteki sorunu inceledi ve ödemenin alıcıya iadesine karar verdi.'
                  when 'dispute_release' then 'Femoria ekibi bu siparişteki sorunu inceledi ve ödemenin size aktarılmasına karar verdi.'
                  else 'Femoria ekibi bu siparişteki sorun bildirimini inceledi ve kapattı.' end
      || coalesce(' Not: ' || v_note, ''), v_link);
end $$;
revoke all on function public._admin_dispute_finish(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public._admin_dispute_finish(uuid, uuid, text, text) to service_role;

-- Para hareketi OLMADAN kapat (ör. taraflar anlaştı). İade / ödeme için Edge Function kullanılır.
create or replace function public.admin_resolve_dispute(p_order_id uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform public.admin_guard();
  update public.orders set dispute_status = 'kapandi' where id = p_order_id and dispute_status = 'acik';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Açık bir sorun bildirimi bulunamadı'; end if;
  perform public._admin_dispute_finish(auth.uid(), p_order_id, 'dispute_close', p_note);
end $$;

-- ---------------------------------------------------------------------
-- 5) Kullanıcılar
-- ---------------------------------------------------------------------
create or replace function public.admin_users(p_q text default '', p_limit int default 40)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare q text := replace(replace(replace(btrim(coalesce(p_q, '')), '\', '\\'), '%', '\%'), '_', '\_');
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select p.id, p.full_name, u.email, p.created_at, p.payout_ready, p.suspended_at, p.suspended_reason,
           exists (select 1 from public.admins a where a.user_id = p.id) as is_admin,
           (select count(*) from public.products pr where pr.seller_id = p.id and pr.status::text <> 'taslak') as product_count,
           (select count(*) from public.orders o where o.buyer_id = p.id and (o.payment_status = 'odendi' or o.status = 'teslim_edildi')) as bought_count,
           (select count(*) from public.orders o where o.seller_id = p.id and (o.payment_status = 'odendi' or o.status = 'teslim_edildi')) as sold_count,
           (select count(*) from public.reports r where r.reported_id = p.id) as report_count,
           (p.payout_ready or exists (select 1 from public.products pr where pr.seller_id = p.id and pr.status::text <> 'taslak')) as is_seller
      from public.profiles p
      join auth.users u on u.id = p.id
     where q = '' or p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%'
     order by p.created_at desc
     limit least(greatest(coalesce(p_limit, 40), 1), 60)) x), '[]'::jsonb);
end $$;

-- Ayrıntı: yalnız ad, e-posta ve iş geçmişi. Telefon, adres ve IBAN gösterilmez.
create or replace function public.admin_user_detail(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth, pg_temp as $$
declare r jsonb;
begin
  perform public.admin_guard();
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'email', u.email, 'created_at', p.created_at, 'payout_ready', p.payout_ready,
    'suspended_at', p.suspended_at, 'suspended_reason', p.suspended_reason,
    'is_admin', exists (select 1 from public.admins a where a.user_id = p.id),
    'orders', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select o.id, o.created_at, o.status, o.payment_status, o.dispute_status, o.conversation_id,
               case when o.buyer_id = p.id then 'alıcı' else 'satıcı' end as role,
               o.quantity * o.unit_price - coalesce(o.discount_amount, 0) as amount,
               coalesce(pr.title, c.product_title) as product_title
          from public.orders o
          left join public.products pr on pr.id = o.product_id
          left join public.conversations c on c.id = o.conversation_id
         where (o.buyer_id = p.id or o.seller_id = p.id) and o.status <> 'teklif'
         order by o.created_at desc limit 10) x), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select pr.id, pr.title, pr.price, pr.status, pr.created_at
          from public.products pr where pr.seller_id = p.id order by pr.created_at desc limit 10) x), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select rp.id, rp.created_at, rp.reason, rp.note, rn.full_name as reporter_name
          from public.reports rp left join public.profiles rn on rn.id = rp.reporter_id
         where rp.reported_id = p.id order by rp.created_at desc limit 10) x), '[]'::jsonb),
    'audit', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select a.created_at, a.action, a.note from public.admin_audit a
         where a.target_type = 'user' and a.target_id = p.id::text order by a.id desc limit 5) x), '[]'::jsonb)
  ) into r
  from public.profiles p join auth.users u on u.id = p.id where p.id = p_user;
  if r is null then raise exception 'Kullanıcı bulunamadı'; end if;
  return r;
end $$;

create or replace function public.admin_suspend_user(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_reason text := left(btrim(coalesce(p_reason, '')), 300); n int;
begin
  perform public.admin_guard();
  if char_length(v_reason) < 3 then raise exception 'Askıya alma nedeni zorunlu'; end if;
  if p_user = auth.uid() then raise exception 'Kendi hesabınızı askıya alamazsınız'; end if;
  if exists (select 1 from public.admins where user_id = p_user) then raise exception 'Yönetici hesabı askıya alınamaz'; end if;
  update public.profiles set suspended_at = now(), suspended_reason = v_reason, suspended_by = auth.uid()
   where id = p_user and suspended_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Kullanıcı bulunamadı ya da zaten askıda'; end if;
  perform public._admin_audit(auth.uid(), 'user_suspend', 'user', p_user::text, v_reason);
  perform public.notify(p_user, 'hesap', 'Hesabınız askıya alındı',
    'Hesabınız askıya alındı. Devam eden siparişleriniz tamamlanabilir; yeni ilan, sipariş ve mesaj gönderemezsiniz. Neden: ' || v_reason, null);
end $$;

create or replace function public.admin_unsuspend_user(p_user uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform public.admin_guard();
  update public.profiles set suspended_at = null, suspended_reason = null, suspended_by = null
   where id = p_user and suspended_at is not null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Kullanıcı bulunamadı ya da askıda değil'; end if;
  perform public._admin_audit(auth.uid(), 'user_unsuspend', 'user', p_user::text, p_note);
  perform public.notify(p_user, 'hesap', 'Hesabınızın askısı kaldırıldı', 'Hesabınız yeniden tam olarak kullanılabilir.', null);
end $$;

-- ---------------------------------------------------------------------
-- 6) Günlük özet (tek çağrı). Gün sınırı Türkiye saatine göre.
--    Ciro/sipariş: online ödenmiş siparişler (ödenen tutar, kupon indirimi düşülmüş). İade edilenler dahil değil.
-- ---------------------------------------------------------------------
create or replace function public.admin_daily_summary()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  d0 timestamptz := (date_trunc('day', now() at time zone 'Europe/Istanbul')) at time zone 'Europe/Istanbul';
  d7 timestamptz := ((date_trunc('day', now() at time zone 'Europe/Istanbul')) - interval '6 days') at time zone 'Europe/Istanbul';
  d14 timestamptz := ((date_trunc('day', now() at time zone 'Europe/Istanbul')) - interval '13 days') at time zone 'Europe/Istanbul';
  res jsonb;
begin
  perform public.admin_guard();
  with first_listing as (
    select seller_id, min(created_at) as first_at from public.products where status::text <> 'taslak' group by seller_id
  ), paid as (
    select coalesce(paid_at, created_at) as at, quantity * unit_price - coalesce(discount_amount, 0) as amt
      from public.orders where payment_status = 'odendi'
  )
  select jsonb_build_object(
    'generated_at', now(),
    'today', jsonb_build_object(
      'new_users',    (select count(*) from public.profiles where created_at >= d0),
      'new_sellers',  (select count(*) from first_listing where first_at >= d0),
      'new_products', (select count(*) from public.products where created_at >= d0 and status::text <> 'taslak'),
      'orders',       (select count(*) from paid where at >= d0),
      'revenue',      coalesce((select sum(amt) from paid where at >= d0), 0)),
    'week', jsonb_build_object(
      'new_users',    (select count(*) from public.profiles where created_at >= d7),
      'new_sellers',  (select count(*) from first_listing where first_at >= d7),
      'new_products', (select count(*) from public.products where created_at >= d7 and status::text <> 'taslak'),
      'orders',       (select count(*) from paid where at >= d7),
      'revenue',      coalesce((select sum(amt) from paid where at >= d7), 0)),
    'pending_moderation', (select count(*) from public.products where status::text = 'incelemede'),
    'open_disputes',      (select count(*) from public.orders where dispute_status = 'acik'),
    'payment_failures_24h', (select count(*) from public.checkouts where status = 'basarisiz' and created_at > now() - interval '24 hours'),
    'client_errors_24h',  coalesce((select count(*) from public.client_errors where last_seen > now() - interval '24 hours'), 0),
    'suspended_users',    (select count(*) from public.profiles where suspended_at is not null),
    'sellers_total',      (select count(*) from first_listing),
    'sellers_payout_ready', (select count(*) from first_listing f join public.profiles p on p.id = f.seller_id where p.payout_ready),
    'chart', coalesce((select jsonb_agg(jsonb_build_object('d', to_char(g.day, 'YYYY-MM-DD'),
                'n', (select count(*) from paid where (at at time zone 'Europe/Istanbul')::date = g.day)) order by g.day)
              from (select generate_series((d14 at time zone 'Europe/Istanbul')::date, (d0 at time zone 'Europe/Istanbul')::date, interval '1 day')::date as day) g), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- ---------------------------------------------------------------------
-- 7) Yetkiler: yalnız authenticated çağırır (içeride admin_guard)
-- ---------------------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array[
    'admin_daily_summary()', 'admin_users(text,int)', 'admin_user_detail(uuid)', 'admin_suspend_user(uuid,text)',
    'admin_unsuspend_user(uuid,text)', 'admin_dispute_list(text)', 'admin_resolve_dispute(uuid,text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
