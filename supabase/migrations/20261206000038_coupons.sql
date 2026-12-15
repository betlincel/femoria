-- =====================================================================
-- Femoria — SATICI KUPONU + İLK SİPARİŞ İNDİRİMİ (2026-12)
--
--   BU MIGRATION ÖDEME TUTARINA DOKUNUR. Tasarım ilkeleri:
--   • İndirim tutarı İSTEMCİDEN ASLA alınmaz; "odeme" Edge Function'ı yalnız kupon KODUNU alır, indirimi
--     coupon_quote ile veritabanında hesaplar, tüketimi coupon_reserve ile atomik rezerve eder.
--   • İndirim SATICININ payından düşer; Femoria komisyonu İNDİRİMLİ tutar üzerinden hesaplanır (Edge Function).
--   • orders.unit_price = liste fiyatı (DEĞİŞMEZ); orders.discount_amount = o satıra düşen indirim.
--     Ödenen satır tutarı = quantity * unit_price - discount_amount.
--   • Alıcı coupons tablosunu OKUYAMAZ (kod taraması yok). Doğrulama yalnız validate_coupon RPC'siyle:
--     dönen yalnız { valid, discount, message, auto }. Yanlış kod denemesi sınırlıdır (10 dakikada 8).
--   • Kullanım sayacı: tek atomik "update ... where used_count < max_uses" (coupon_reserve).
--     Ödeme başarılıysa rezervasyon "kullanildi", başarısızsa/süresi dolduysa serbest bırakılır (used_count geri düşer).
--   • "İlk sipariş" = kullanıcının daha önce ödenmiş (payment_status = 'odendi') ya da teslim edilmiş siparişi yok.
--   • auto_apply (yalnız first_order_only ile): sepette kod girmeden uygulanır; ürün sayfasında kodsuz rozet çıkar.
--   Tekrar tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------- 1) Tablolar ----------
create table if not exists public.coupons (
  id               uuid primary key default gen_random_uuid(),
  seller_id        uuid not null references public.profiles (id) on delete cascade,
  code             text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  type             text not null check (type in ('yuzde', 'tutar')),
  value            numeric(10, 2) not null check (value > 0),
  min_basket       numeric(10, 2) check (min_basket is null or min_basket > 0),
  max_uses         int check (max_uses is null or max_uses > 0),
  used_count       int not null default 0 check (used_count >= 0),
  per_user_limit   int not null default 1 check (per_user_limit between 1 and 10),
  first_order_only boolean not null default false,
  auto_apply       boolean not null default false,
  starts_at        timestamptz not null default now(),
  expires_at       timestamptz,
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (seller_id, code),
  check (type <> 'yuzde' or (value between 1 and 50 and value = trunc(value))),
  check (type <> 'tutar' or value <= 100000),
  check (not auto_apply or first_order_only),
  check (max_uses is null or used_count <= max_uses),
  check (expires_at is null or expires_at > starts_at)
);
-- Satıcı başına en çok bir etkin "otomatik" ilk sipariş kuponu
create unique index if not exists coupons_auto_one on public.coupons (seller_id) where auto_apply and active;
create index if not exists coupons_seller_idx on public.coupons (seller_id, created_at desc);

create table if not exists public.coupon_redemptions (
  id          uuid primary key default gen_random_uuid(),
  coupon_id   uuid not null references public.coupons (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  checkout_id uuid references public.checkouts (id) on delete set null,
  order_id    uuid references public.orders (id) on delete set null,
  amount      numeric(10, 2) not null check (amount > 0),
  status      text not null default 'rezerve' check (status in ('rezerve', 'kullanildi', 'iptal')),
  created_at  timestamptz not null default now(),
  unique (coupon_id, checkout_id)
);
create index if not exists coupon_redemptions_user_idx on public.coupon_redemptions (coupon_id, user_id, status);
create index if not exists coupon_redemptions_checkout_idx on public.coupon_redemptions (checkout_id);

-- Yanlış kod denemeleri (kod tahmini / taraması sınırı)
create table if not exists public.coupon_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null,
  at      timestamptz not null default now()
);
create index if not exists coupon_attempts_idx on public.coupon_attempts (user_id, at desc);

-- Siparişte kupon izi: orders.unit_price liste fiyatıdır; ödenen satır = quantity*unit_price - discount_amount
alter table public.orders add column if not exists coupon_id uuid references public.coupons (id) on delete set null;
alter table public.orders add column if not exists discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_discount_le_gross') then
    alter table public.orders add constraint orders_discount_le_gross check (discount_amount < quantity * unit_price + 0.005);
  end if;
end $$;

-- ---------- 2) RLS ----------
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.coupon_attempts enable row level security;

drop policy if exists "kupon: satıcı görür" on public.coupons;
create policy "kupon: satıcı görür" on public.coupons for select to authenticated
  using (seller_id = (select auth.uid()));
drop policy if exists "kupon: satıcı ekler" on public.coupons;
create policy "kupon: satıcı ekler" on public.coupons for insert to authenticated
  with check (seller_id = (select auth.uid()));
drop policy if exists "kupon: satıcı günceller" on public.coupons;
create policy "kupon: satıcı günceller" on public.coupons for update to authenticated
  using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
-- coupon_redemptions / coupon_attempts: politika YOK = istemci hiçbir şey okuyamaz/yazamaz (yalnız SECURITY DEFINER işlevler)

revoke all on public.coupons, public.coupon_redemptions, public.coupon_attempts from anon, authenticated;
grant select on public.coupons to authenticated;
grant insert (seller_id, code, type, value, min_basket, max_uses, per_user_limit, first_order_only, auto_apply, starts_at, expires_at, active)
  on public.coupons to authenticated;
-- Güncellemede yalnız kapatma/açma, bitiş tarihi ve kullanım limiti değişir (kod, tür, değer ve sayaç değişmez)
grant update (active, expires_at, max_uses) on public.coupons to authenticated;
grant all on public.coupons, public.coupon_redemptions, public.coupon_attempts to service_role;

-- Sunucuda zorunlu değer sınırları (istemci denetimi yalnız kolaylık)
create or replace function public.coupons_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_min numeric; v_active int;
begin
  if tg_op = 'INSERT' then
    new.code := upper(btrim(new.code));
    new.used_count := 0;
    if new.starts_at < now() - interval '1 day' then new.starts_at := now(); end if;
    if new.expires_at is not null and new.expires_at <= now() then raise exception 'Bitiş tarihi gelecekte olmalı'; end if;
    select count(*) into v_active from public.coupons where seller_id = new.seller_id and active
      and (expires_at is null or expires_at > now());
    if new.active and v_active >= 20 then raise exception 'En fazla 20 etkin kuponunuz olabilir; eskilerini kapatın'; end if;
    if new.type = 'tutar' then
      -- Sabit tutar, satıcının satıştaki en ucuz ürününden küçük olmalı (ürün bedavaya inemez)
      select min(price) into v_min from public.products where seller_id = new.seller_id and status = 'satista';
      if v_min is null then raise exception 'Tutar kuponu için önce satışta bir ürününüz olmalı'; end if;
      if new.value >= v_min then
        raise exception 'İndirim tutarı en ucuz ürününüzün fiyatından (% TL) küçük olmalı', trim(to_char(v_min, 'FM999999990.00'));
      end if;
    end if;
  else
    -- Kod, tür, değer ve sayaç sütunlarına istemcinin UPDATE yetkisi yoktur (yukarıdaki grant: yalnız active, expires_at, max_uses)
    if new.max_uses is not null and new.max_uses < new.used_count then raise exception 'Kullanım limiti, şimdiye kadarki kullanımdan az olamaz'; end if;
    if new.active and not old.active and new.auto_apply then
      if exists (select 1 from public.coupons c where c.seller_id = new.seller_id and c.auto_apply and c.active and c.id <> new.id) then
        raise exception 'Zaten etkin bir otomatik ilk sipariş kuponunuz var';
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists coupons_guard_trg on public.coupons;
create trigger coupons_guard_trg before insert or update on public.coupons
  for each row execute function public.coupons_guard();

-- ---------- 3) Değerlendirme çekirdeği (yalnız başka SECURITY DEFINER işlevler çağırır) ----------
-- p_items: [{product_id, qty, unit}]  (unit = ürün başına ÖDENECEK birim fiyat; teklif fiyatlı satırlar HİÇ verilmez)
-- Para birimi kuruş (tam sayı) üzerinden hesaplanır; yuvarlama: yarım yukarı. Her satır en az 1 TL kalır.
-- Kupon yalnız KENDİ satıcısının ürünlerine uygulanır; min_basket o satıcının satırlarının toplamına bakar.
create or replace function public._coupon_eval(p_user uuid, p_code text, p_items jsonb)
returns table (ok boolean, coupon_id uuid, seller_id uuid, discount numeric, message text, auto boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  c public.coupons%rowtype;
  g record;
  v_d bigint; v_cap bigint; v_msg text; v_first text; v_seen boolean := false;
  best_d bigint := 0; best_c uuid; best_s uuid; best_auto boolean := false;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return query select false, null::uuid, null::uuid, 0::numeric, 'Sepet okunamadı'::text, false; return;
  end if;
  for g in
    select p.seller_id as sid,
           sum(round((it->>'unit')::numeric * 100)::bigint * least(99, greatest(1, (it->>'qty')::int)))::bigint as cents,
           count(*)::int as n
      from jsonb_array_elements(p_items) it
      join public.products p on p.id = (it->>'product_id')::uuid
     where p.status = 'satista' and p.seller_id <> p_user and (it->>'unit')::numeric >= 0.01
     group by p.seller_id
  loop
    select * into c from public.coupons k where k.seller_id = g.sid
       and ((v_code <> '' and k.code = v_code) or (v_code = '' and k.auto_apply));
    if not found then continue; end if;
    v_seen := true; v_msg := null; v_d := 0;
    if not c.active then v_msg := 'Bu kod geçersiz';
    elsif c.starts_at > now() then v_msg := 'Bu kupon henüz geçerli değil';
    elsif c.expires_at is not null and c.expires_at <= now() then v_msg := 'Süresi dolmuş';
    elsif c.max_uses is not null and c.used_count >= c.max_uses then v_msg := 'Bu kuponun kullanım hakkı bitti';
    elsif c.first_order_only and exists (select 1 from public.orders o where o.buyer_id = p_user
            and (o.payment_status = 'odendi' or o.status = 'teslim_edildi')) then v_msg := 'Sadece ilk siparişte geçerli';
    elsif (select count(*) from public.coupon_redemptions r where r.coupon_id = c.id and r.user_id = p_user
            and r.status in ('rezerve', 'kullanildi')) >= c.per_user_limit then v_msg := 'Bu kodu daha önce kullandınız';
    elsif c.min_basket is not null and g.cents < round(c.min_basket * 100) then
      v_msg := 'Minimum sepet tutarı ' || replace(regexp_replace(to_char(c.min_basket, 'FM999999990.00'), '\.00$', ''), '.', ',') || ' TL';
    else
      v_d := case when c.type = 'yuzde' then (g.cents * c.value::bigint + 50) / 100 else round(c.value * 100)::bigint end;
      v_cap := g.cents - 100 * g.n; -- her satır ortalama en az 1 TL kalsın (iyzico alt sınırı)
      v_d := least(v_d, v_cap);
      if v_d <= 0 then v_msg := 'Bu kupon sepetinizdeki tutarda uygulanamaz'; end if;
    end if;
    if v_msg is null then
      if v_d > best_d then best_d := v_d; best_c := c.id; best_s := g.sid; best_auto := (v_code = ''); end if;
    elsif v_first is null then v_first := v_msg;
    end if;
  end loop;
  if best_d > 0 then
    return query select true, best_c, best_s, (best_d / 100.0)::numeric, null::text, best_auto;
  elsif v_seen then
    return query select false, null::uuid, null::uuid, 0::numeric, v_first, false;
  else
    return query select false, null::uuid, null::uuid, 0::numeric, case when v_code = '' then null else 'Bu kod geçersiz' end, false;
  end if;
end $$;
revoke all on function public._coupon_eval(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public._coupon_eval(uuid, text, jsonb) to service_role;

-- Yanlış deneme sınırı: 10 dakikada 8 "geçersiz kod"
create or replace function public._coupon_blocked(p_user uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.coupon_attempts where user_id = p_user and at < now() - interval '1 hour';
  return (select count(*) from public.coupon_attempts where user_id = p_user and at > now() - interval '10 minutes') >= 8;
end $$;
revoke all on function public._coupon_blocked(uuid) from public, anon, authenticated;
grant execute on function public._coupon_blocked(uuid) to service_role;

-- ---------- 4) Alıcıya açık doğrulama (yalnız {valid, discount, message, auto}) ----------
-- p_items: [{product_id, qty}] — fiyatlar SUNUCUDAKİ ürün fiyatlarından alınır; kabul edilmiş teklifli ürünler dışarıda kalır.
create or replace function public.validate_coupon(p_code text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := auth.uid(); v_items jsonb; r record; v_has_code boolean := btrim(coalesce(p_code, '')) <> '';
begin
  if u is null then raise exception 'Giriş yapmanız gerekiyor'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 or length(coalesce(p_code, '')) > 40 then
    return jsonb_build_object('valid', false, 'discount', 0, 'message', 'Bu kod geçersiz', 'auto', false);
  end if;
  if v_has_code and public._coupon_blocked(u) then
    return jsonb_build_object('valid', false, 'discount', 0, 'message', 'Çok fazla yanlış deneme. Birkaç dakika sonra tekrar deneyin.', 'auto', false);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'qty', x.qty, 'unit', p.price)), '[]'::jsonb) into v_items
    from (select it->>'product_id' as pid,
                 max(case when it->>'qty' ~ '^\d{1,3}$' then least(99, greatest(1, (it->>'qty')::int)) else 1 end) as qty
            from jsonb_array_elements(p_items) it
           where jsonb_typeof(it) = 'object' and (it->>'product_id') is not null
           group by 1) x
    join public.products p on p.id::text = lower(x.pid)
   where not exists (select 1 from public.offers o where o.buyer_id = u and o.product_id = p.id and o.status = 'kabul'
                      and (o.expires_at is null or o.expires_at > now()));
  select * into r from public._coupon_eval(u, p_code, v_items);
  if not r.ok and v_has_code and r.message = 'Bu kod geçersiz' then
    insert into public.coupon_attempts (user_id) values (u);
  end if;
  return jsonb_build_object('valid', r.ok, 'discount', coalesce(r.discount, 0),
    'message', case when r.ok then case when r.auto then 'İlk sipariş indirimi uygulandı' else 'Kupon uygulandı' end else r.message end,
    'auto', coalesce(r.auto, false));
end $$;
revoke all on function public.validate_coupon(text, jsonb) from public, anon;
grant execute on function public.validate_coupon(text, jsonb) to authenticated;

-- Ürün sayfası rozeti: yalnız "ilk siparişe indirim var" bilgisi (KOD DÖNMEZ). Yalnız auto_apply kuponlar herkese açıktır.
create or replace function public.first_order_offer(p_seller uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('type', c.type, 'value', c.value, 'min_basket', c.min_basket)
    from public.coupons c
   where c.seller_id = p_seller and c.auto_apply and c.active and c.first_order_only
     and c.starts_at <= now() and (c.expires_at is null or c.expires_at > now())
     and (c.max_uses is null or c.used_count < c.max_uses)
   limit 1;
$$;
revoke all on function public.first_order_offer(uuid) from public;
grant execute on function public.first_order_offer(uuid) to anon, authenticated;

-- ---------- 5) Edge Function (service_role) işlevleri ----------
-- coupon_quote: Edge Function'ın KENDİ hesapladığı satırlarla indirimi sorgular. Dönen discount TL'dir.
create or replace function public.coupon_quote(p_user uuid, p_code text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_has_code boolean := btrim(coalesce(p_code, '')) <> '';
begin
  if length(coalesce(p_code, '')) > 40 then return jsonb_build_object('valid', false, 'message', 'Bu kod geçersiz'); end if;
  if v_has_code and public._coupon_blocked(p_user) then
    return jsonb_build_object('valid', false, 'message', 'Çok fazla yanlış deneme. Birkaç dakika sonra tekrar deneyin.');
  end if;
  select * into r from public._coupon_eval(p_user, p_code, p_items);
  if not r.ok and v_has_code and r.message = 'Bu kod geçersiz' then
    insert into public.coupon_attempts (user_id) values (p_user);
  end if;
  return jsonb_build_object('valid', r.ok, 'coupon_id', r.coupon_id, 'seller_id', r.seller_id,
    'discount', coalesce(r.discount, 0), 'message', r.message, 'auto', coalesce(r.auto, false));
end $$;
revoke all on function public.coupon_quote(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.coupon_quote(uuid, text, jsonb) to service_role;

-- coupon_reserve: kullanımı ATOMİK rezerve eder. Yarış durumunda ikinci çağrı reddedilir ("KUPON:" ile başlayan hata).
create or replace function public.coupon_reserve(p_coupon uuid, p_user uuid, p_checkout uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.coupons%rowtype; n int;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'KUPON: İndirim tutarı geçersiz'; end if;
  perform pg_advisory_xact_lock(hashtext('coupon|' || p_coupon::text || '|' || p_user::text));
  select * into c from public.coupons where id = p_coupon;
  if not found or not c.active then raise exception 'KUPON: Bu kod geçersiz'; end if;
  if c.expires_at is not null and c.expires_at <= now() then raise exception 'KUPON: Süresi dolmuş'; end if;
  if c.starts_at > now() then raise exception 'KUPON: Bu kupon henüz geçerli değil'; end if;
  if c.seller_id = p_user then raise exception 'KUPON: Kendi kuponunuzu kullanamazsınız'; end if;
  select count(*) into n from public.coupon_redemptions where coupon_id = c.id and user_id = p_user and status in ('rezerve', 'kullanildi');
  if n >= c.per_user_limit then raise exception 'KUPON: Bu kodu daha önce kullandınız'; end if;
  if c.first_order_only then
    if exists (select 1 from public.orders o where o.buyer_id = p_user and (o.payment_status = 'odendi' or o.status = 'teslim_edildi')) then
      raise exception 'KUPON: Sadece ilk siparişte geçerli';
    end if;
    -- Aynı anda ikinci bir "ilk sipariş" ödemesi açık olamaz
    if exists (select 1 from public.coupon_redemptions r join public.coupons k on k.id = r.coupon_id
                 join public.checkouts ck on ck.id = r.checkout_id and ck.status = 'bekliyor'
                where r.user_id = p_user and r.status = 'rezerve' and k.first_order_only and r.checkout_id is distinct from p_checkout) then
      raise exception 'KUPON: Başka bir ilk sipariş ödemeniz sürüyor; tamamlayın ya da birkaç dakika bekleyin';
    end if;
  end if;
  -- Tek atomik update: sayaç sınırı aşılamaz (eşzamanlı iki ödeme son hakkı birlikte alamaz)
  update public.coupons set used_count = used_count + 1
   where id = c.id and active and (max_uses is null or used_count < max_uses) and (expires_at is null or expires_at > now());
  if not found then raise exception 'KUPON: Bu kuponun kullanım hakkı bitti'; end if;
  insert into public.coupon_redemptions (coupon_id, user_id, checkout_id, amount, status)
    values (c.id, p_user, p_checkout, round(p_amount, 2), 'rezerve');
end $$;
revoke all on function public.coupon_reserve(uuid, uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.coupon_reserve(uuid, uuid, uuid, numeric) to service_role;

-- Ödeme başarısız / süresi doldu: rezervasyonu bırak (ödenmiş ödemeye dokunmaz). Tekrar çağrılması zararsız.
create or replace function public.coupon_release_checkout(p_checkout uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0; r record;
begin
  if exists (select 1 from public.checkouts where id = p_checkout and status = 'odendi') then return 0; end if;
  for r in update public.coupon_redemptions set status = 'iptal'
            where checkout_id = p_checkout and status = 'rezerve' returning coupon_id loop
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = r.coupon_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.coupon_release_checkout(uuid) from public, anon, authenticated;
grant execute on function public.coupon_release_checkout(uuid) to service_role;

-- Ödeme başarılı: rezervasyon kalıcı kullanıma döner (idempotent)
create or replace function public.coupon_confirm_checkout(p_checkout uuid)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update public.coupon_redemptions r set status = 'kullanildi',
         order_id = (select o.id from public.orders o where o.checkout_id = p_checkout and o.coupon_id = r.coupon_id order by o.created_at limit 1)
   where r.checkout_id = p_checkout and r.status = 'rezerve';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.coupon_confirm_checkout(uuid) from public, anon, authenticated;
grant execute on function public.coupon_confirm_checkout(uuid) to service_role;

-- Eski deneme kayıtlarını temizleyen yardımcı da var (zamanlayıcı rate_hits ile aynı sıklıkta çağırabilir; zorunlu değil)
create or replace function public.purge_coupon_attempts() returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.coupon_attempts where at < now() - interval '2 hours';
$$;
revoke all on function public.purge_coupon_attempts() from public, anon, authenticated;
grant execute on function public.purge_coupon_attempts() to service_role;

-- ---------- 6) Kazanç / yönetici ekranları: tutarlar ÖDENEN (indirimli) tutardır ----------
-- (20261118000019_admin_earnings.sql içindeki işlevlerin aynısı; yalnız quantity*unit_price yerine indirim düşülmüş hali)
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'users',            (select count(*) from public.profiles),
    'users_week',       (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'products_live',    (select count(*) from public.products where status = 'satista'),
    'orders_paid',      (select count(*) from public.orders where payment_status = 'odendi'),
    'gmv',              coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where payment_status = 'odendi' or status = 'teslim_edildi'), 0),
    'pending_payout',   coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where payout_status = 'bekliyor'), 0),
    'open_disputes',    (select count(*) from public.orders where dispute_status = 'acik'),
    'reports_week',     (select count(*) from public.reports where created_at > now() - interval '7 days'),
    'reports_total',    (select count(*) from public.reports)
  );
end $$;

create or replace function public.admin_disputes(p_status text default 'acik')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.disputed_at desc) from (
    select o.id, o.disputed_at, o.dispute_status, o.dispute_reason, o.dispute_note,
           o.quantity * o.unit_price - o.discount_amount as amount, o.payment_status, o.payout_status, o.shipping_status, o.conversation_id,
           coalesce(p.title, c.product_title) as product_title,
           b.full_name as buyer_name, s.full_name as seller_name
      from public.orders o
      left join public.products p on p.id = o.product_id
      left join public.conversations c on c.id = o.conversation_id
      left join public.profiles b on b.id = o.buyer_id
      left join public.profiles s on s.id = o.seller_id
     where o.dispute_status = p_status
     order by o.disputed_at desc limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.admin_orders()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select o.id, o.created_at, o.status, o.payment_status, o.payout_status, o.shipping_status, o.dispute_status,
           o.quantity * o.unit_price - o.discount_amount as amount, o.conversation_id,
           coalesce(p.title, c.product_title) as product_title, b.full_name as buyer_name, s.full_name as seller_name
      from public.orders o
      left join public.products p on p.id = o.product_id
      left join public.conversations c on c.id = o.conversation_id
      left join public.profiles b on b.id = o.buyer_id
      left join public.profiles s on s.id = o.seller_id
     order by o.created_at desc limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.my_earnings_detail()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'pending',   coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where seller_id = auth.uid() and payment_status = 'odendi' and payout_status = 'bekliyor'), 0),
    'pending_n', (select count(*) from public.orders where seller_id = auth.uid() and payment_status = 'odendi' and payout_status = 'bekliyor'),
    'released',  coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where seller_id = auth.uid() and payout_status = 'onaylandi'), 0),
    'released_n',(select count(*) from public.orders where seller_id = auth.uid() and payout_status = 'onaylandi'),
    'cash',      coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where seller_id = auth.uid() and status = 'teslim_edildi' and payment_status = 'yok'), 0),
    'refunded',  coalesce((select sum(quantity * unit_price - discount_amount) from public.orders where seller_id = auth.uid() and payout_status = 'iade'), 0),
    'disputes',  (select count(*) from public.orders where seller_id = auth.uid() and dispute_status = 'acik'),
    'orders', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select o.id, o.created_at, o.status, o.payment_status, o.payout_status, o.shipping_status, o.dispute_status,
             o.confirmed_at, o.auto_confirmed, o.quantity, o.unit_price, o.discount_amount,
             o.quantity * o.unit_price - o.discount_amount as amount, o.conversation_id,
             coalesce(p.title, c.product_title, 'Ürün') as product_title
        from public.orders o
        left join public.products p on p.id = o.product_id
        left join public.conversations c on c.id = o.conversation_id
       where o.seller_id = auth.uid() and o.status <> 'teklif'
       order by o.created_at desc limit 60) x), '[]'::jsonb)
  );
$$;

-- Yeniden tanımlanan işlevlerin yetkileri değişmesin (create or replace korur; yine de açıkça yinele)
do $$ declare f text; begin
  foreach f in array array['admin_overview()', 'admin_disputes(text)', 'admin_orders()', 'my_earnings_detail()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Emek Defteri aylık toplamı (20261103000002_functions.sql): ödenen (indirimli) tutar
create or replace function public.my_earnings()
returns json language sql stable security definer set search_path = public as $$
  with month_orders as (
    select * from public.orders
     where seller_id = auth.uid()
       and status in ('anlasildi', 'teslim_edildi')
       and date_trunc('month', agreed_at at time zone 'Europe/Istanbul')
         = date_trunc('month', now() at time zone 'Europe/Istanbul')
  ), earlier_buyers as (
    select distinct buyer_id from public.orders
     where seller_id = auth.uid() and status in ('anlasildi', 'teslim_edildi')
       and agreed_at < date_trunc('month', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
  )
  select json_build_object(
    'items_sold',    coalesce((select sum(quantity) from month_orders), 0),
    'total',         coalesce((select sum(quantity * unit_price - discount_amount) from month_orders), 0),
    'new_neighbors', (select count(distinct buyer_id) from month_orders
                       where buyer_id not in (select buyer_id from earlier_buyers))
  )
$$;
revoke execute on function public.my_earnings() from public, anon;
grant execute on function public.my_earnings() to authenticated;
