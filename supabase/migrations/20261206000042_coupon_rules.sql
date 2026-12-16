-- =====================================================================
-- Femoria — KUPON KURALLARINI SIKILAŞTIRMA (2026-12)   docs/kupon.md "Kurallar (v2)"
--
--   Ödeme tutarı, komisyon ve iade TUTARI hesabına DOKUNMAZ; yalnız kupon kodu biçimi, sabit tutar sınırı,
--   kullanım sayacı ve "ilk sipariş" ölçütü.
--   1) Yeni kuponlarda kod 5–20 karakter: A–Z, 0–9 ve tire (başta/sonda tire yok). ESKİ kuponlar (3–4 karakterli olanlar dahil)
--      BOZULMAZ: uzunluk/biçim kuralı yalnız INSERT'te (coupons_guard) uygulanır; tablo check'i yalnız eski sınırı (3–20) korur.
--   2) Sabit tutar (TL) kuponu: değer <= satıcının en ucuz satıştaki ürün fiyatının %50'si ve min_basket varsa onun %50'si (INSERT).
--   3) İADEDE HAK GERİ VERME: coupon_refund_order(order, by). YALNIZ iyzico iadesi başarılı olup sipariş 'iade' yapıldıktan sonra,
--      YALNIZ yetkili yoldan (satıcı iptali ya da süre dolumu / otomatik iade) çağrılır; alıcı kendi iptalinde hak GERİ VERİLMEZ.
--      Idempotent (siparişin kuponu bir kez geri verilir), sayaç 0'ın altına inmez, kullanıcı başına 30 günde en çok 3 geri verme.
--   4) "İlk sipariş" tanımı: ödenmiş (payment_status='odendi') ya da teslim edilmiş siparişi olup İADE EDİLMEMİŞ olan alıcı ilk sipariş değildir.
--      İade edilen sipariş (payment_status='iade') sayılmaz. (_has_completed_order)
--   Tekrar tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------- 1) Kod biçimi: tablo check'i eski sınırı korur (3–20, tire serbest); 5–20 + tire kuralı INSERT'te ----------
alter table public.coupons drop constraint if exists coupons_code_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.coupons'::regclass and conname = 'coupons_code_chars') then
    alter table public.coupons add constraint coupons_code_chars check (code ~ '^[A-Z0-9-]{3,20}$');
  end if;
end $$;

-- ---------- 2) Kullanım kaydı: 'iade' durumu + iade günlüğü ----------
alter table public.coupon_redemptions add column if not exists refunded_at timestamptz;
do $$ declare r record; begin
  for r in select conname from pg_constraint where conrelid = 'public.coupon_redemptions'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%status%' and conname <> 'coupon_redemptions_status_v2' loop
    execute format('alter table public.coupon_redemptions drop constraint %I', r.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.coupon_redemptions'::regclass and conname = 'coupon_redemptions_status_v2') then
    alter table public.coupon_redemptions add constraint coupon_redemptions_status_v2
      check (status in ('rezerve', 'kullanildi', 'iptal', 'iade'));
  end if;
end $$;

-- Hak iadesi günlüğü: bir kullanım kaydı için bir satır (idempotans) + kullanıcı başına 30 gün sınırı
create table if not exists public.coupon_refund_log (
  redemption_id uuid primary key references public.coupon_redemptions (id) on delete cascade,
  order_id      uuid,
  user_id       uuid not null,
  restored      boolean not null,
  at            timestamptz not null default now()
);
create index if not exists coupon_refund_log_user_idx on public.coupon_refund_log (user_id, at desc) where restored;
alter table public.coupon_refund_log enable row level security;
revoke all on public.coupon_refund_log from anon, authenticated;
grant all on public.coupon_refund_log to service_role;

-- ---------- 3) "İlk sipariş" ölçütü (tek yerde): iade edilmemiş ödenmiş / teslim edilmiş sipariş ----------
create or replace function public._has_completed_order(p_user uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.orders o where o.buyer_id = p_user
                   and o.payment_status is distinct from 'iade'
                   and (o.payment_status = 'odendi' or o.status = 'teslim_edildi'))
$$;
revoke all on function public._has_completed_order(uuid) from public, anon, authenticated;
grant execute on function public._has_completed_order(uuid) to service_role;

-- _coupon_eval: 20261206000038'deki tanımın aynısı; yalnız "ilk sipariş" denetimi _has_completed_order'a bağlandı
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
    elsif c.first_order_only and public._has_completed_order(p_user) then v_msg := 'Sadece ilk siparişte geçerli';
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

-- ---------- 4) coupon_reserve: 20261206000040 tanımının aynısı; yalnız "ilk sipariş" denetimi _has_completed_order'a bağlandı ----------
create or replace function public.coupon_reserve(p_coupon uuid, p_user uuid, p_checkout uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.coupons%rowtype; n int;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'KUPON: İndirim tutarı geçersiz'; end if;
  perform pg_advisory_xact_lock(hashtext('coupon|' || p_coupon::text || '|' || p_user::text));
  perform public.coupon_release_stale(p_coupon);
  select * into c from public.coupons where id = p_coupon;
  if not found or not c.active then raise exception 'KUPON: Bu kod geçersiz'; end if;
  if c.expires_at is not null and c.expires_at <= now() then raise exception 'KUPON: Süresi dolmuş'; end if;
  if c.starts_at > now() then raise exception 'KUPON: Bu kupon henüz geçerli değil'; end if;
  if c.seller_id = p_user then raise exception 'KUPON: Kendi kuponunuzu kullanamazsınız'; end if;
  select count(*) into n from public.coupon_redemptions where coupon_id = c.id and user_id = p_user and status in ('rezerve', 'kullanildi');
  if n >= c.per_user_limit then raise exception 'KUPON: Bu kodu daha önce kullandınız'; end if;
  if c.first_order_only then
    perform pg_advisory_xact_lock(hashtext('couponfirst|' || p_user::text)); -- ortak ikinci kilit: kilit sırası tutarlı, kilitlenme yok
    if public._has_completed_order(p_user) then
      raise exception 'KUPON: Sadece ilk siparişte geçerli';
    end if;
    if exists (select 1 from public.coupon_redemptions r join public.coupons k on k.id = r.coupon_id
                 join public.checkouts ck on ck.id = r.checkout_id and ck.status = 'bekliyor'
                where r.user_id = p_user and r.status = 'rezerve' and k.first_order_only and r.checkout_id is distinct from p_checkout) then
      raise exception 'KUPON: Başka bir ilk sipariş ödemeniz sürüyor; tamamlayın ya da birkaç dakika bekleyin';
    end if;
  end if;
  update public.coupons set used_count = used_count + 1
   where id = c.id and active and (max_uses is null or used_count < max_uses) and (expires_at is null or expires_at > now());
  if not found then raise exception 'KUPON: Bu kuponun kullanım hakkı bitti'; end if;
  insert into public.coupon_redemptions (coupon_id, user_id, checkout_id, amount, status)
    values (c.id, p_user, p_checkout, round(p_amount, 2), 'rezerve');
end $$;
revoke all on function public.coupon_reserve(uuid, uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.coupon_reserve(uuid, uuid, uuid, numeric) to service_role;

-- ---------- 5) coupons_guard: 20261206000040'taki tanım + kod biçimi (5–20, tire) + sabit tutar %50 tavanı ----------
create or replace function public.coupons_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_min numeric; v_active int; v_cap numeric;
begin
  if tg_op = 'INSERT' then
    new.code := upper(btrim(new.code));
    -- Yeni kupon kodu: 5–20 karakter, yalnız A–Z 0–9 ve tire; başta/sonda tire yok (eski kuponlar bu kurala tabi değildir)
    if new.code !~ '^[A-Z0-9][A-Z0-9-]{3,18}[A-Z0-9]$' then
      raise exception 'Kupon kodu 5–20 karakter olmalı; yalnız harf (Türkçe karakter olmadan), rakam ve tire kullanın';
    end if;
    new.used_count := 0;
    if new.starts_at < now() - interval '1 day' then new.starts_at := now(); end if;
    if new.expires_at is not null and new.expires_at <= now() then raise exception 'Bitiş tarihi gelecekte olmalı'; end if;
    if (select count(*) from public.coupons where seller_id = new.seller_id) >= 200 then
      raise exception 'Kupon sayısı sınırına ulaştınız; eski kuponlarınızı silmek için bize yazın';
    end if;
    if (select count(*) from public.coupons where seller_id = new.seller_id and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'Çok sık kupon oluşturuyorsunuz. Bir süre sonra tekrar deneyin.';
    end if;
    select count(*) into v_active from public.coupons where seller_id = new.seller_id and active
      and (expires_at is null or expires_at > now());
    if new.active and v_active >= 20 then raise exception 'En fazla 20 etkin kuponunuz olabilir; eskilerini kapatın'; end if;
    if new.type = 'tutar' then
      -- Sabit tutar: en ucuz satıştaki ürün fiyatının %50'sini (ve varsa minimum sepet tutarının %50'sini) aşamaz
      select min(price) into v_min from public.products where seller_id = new.seller_id and status = 'satista';
      if v_min is null then raise exception 'Tutar kuponu için önce satışta bir ürününüz olmalı'; end if;
      v_cap := floor(v_min * 50) / 100;
      if new.min_basket is not null then v_cap := least(v_cap, floor(new.min_basket * 50) / 100); end if;
      if new.value > v_cap then
        raise exception 'İndirim ürün fiyatının en çok %%50''si kadar olabilir (en fazla % TL)', trim(to_char(v_cap, 'FM999999990.00'));
      end if;
    end if;
  else
    if new.max_uses is not null and new.max_uses < new.used_count then raise exception 'Kullanım limiti, şimdiye kadarki kullanımdan az olamaz'; end if;
    if new.active and not old.active then
      if new.auto_apply and exists (select 1 from public.coupons c where c.seller_id = new.seller_id and c.auto_apply and c.active and c.id <> new.id) then
        raise exception 'Zaten etkin bir otomatik ilk sipariş kuponunuz var';
      end if;
      if public.is_end_user() and (select count(*) from public.coupons c where c.seller_id = new.seller_id and c.active
           and (c.expires_at is null or c.expires_at > now()) and c.id <> new.id) >= 20 then
        raise exception 'En fazla 20 etkin kuponunuz olabilir; eskilerini kapatın';
      end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.coupons_guard() from public, anon, authenticated;

-- ---------- 6) İadede kupon hakkı ----------
-- Çağıran: Edge Function refundOrder, iyzico iadesi BAŞARILI olup sipariş 'iade' yapıldıktan SONRA; p_by = 'seller' | 'auto' | 'admin'.
-- Alıcının kendi başlattığı iptalde ('buyer') hak geri verilmez (al-iade-al döngüsü). Dönüş:
--   'geri_verildi' (kullanım kaydı 'iade', used_count - 1, kullanıcının per_user_limit hakkı döndü)
--   'limit'        (30 günde 3 geri verme doldu: hak GERİ VERİLMEDİ, kayıt 'kullanildi' kalır)
--   'bekliyor'     (aynı ödemede aynı kuponlu başka sipariş hâlâ ödenmiş: hepsi iade edilince verilir)
--   'zaten' | 'kupon_yok' | 'iade_yok' | 'yetkisiz'
create or replace function public.coupon_refund_order(p_order uuid, p_by text default 'seller')
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype; r public.coupon_redemptions%rowtype; n int;
begin
  if p_by is null or p_by not in ('seller', 'auto', 'admin') then return 'yetkisiz'; end if;
  select * into o from public.orders where id = p_order;
  if not found or o.coupon_id is null or o.checkout_id is null or o.discount_amount <= 0 then return 'kupon_yok'; end if;
  if o.payment_status <> 'iade' then return 'iade_yok'; end if; -- iyzico iadesi tamamlanmadan hak serbest bırakılmaz
  perform pg_advisory_xact_lock(hashtext('couponrefund|' || o.buyer_id::text)); -- kullanıcı başına sıralı: eşzamanlı çağrı çift saymaz
  select * into r from public.coupon_redemptions
   where coupon_id = o.coupon_id and checkout_id = o.checkout_id and user_id = o.buyer_id;
  if not found then return 'kupon_yok'; end if;
  if r.status = 'iade' or exists (select 1 from public.coupon_refund_log l where l.redemption_id = r.id) then return 'zaten'; end if;
  if r.status not in ('rezerve', 'kullanildi') then return 'kupon_yok'; end if;
  -- Aynı kuponu paylaşan başka sipariş hâlâ ödenmişse kupon yine kullanılmıştır
  if exists (select 1 from public.orders x where x.checkout_id = o.checkout_id and x.coupon_id = o.coupon_id
               and x.id <> o.id and x.payment_status = 'odendi') then return 'bekliyor'; end if;
  select count(*) into n from public.coupon_refund_log where user_id = o.buyer_id and restored and at > now() - interval '30 days';
  if n >= 3 then
    insert into public.coupon_refund_log (redemption_id, order_id, user_id, restored) values (r.id, o.id, o.buyer_id, false);
    return 'limit';
  end if;
  update public.coupon_redemptions set status = 'iade', refunded_at = now() where id = r.id;
  update public.coupons set used_count = greatest(used_count - 1, 0) where id = r.coupon_id;
  insert into public.coupon_refund_log (redemption_id, order_id, user_id, restored) values (r.id, o.id, o.buyer_id, true);
  return 'geri_verildi';
end $$;
revoke all on function public.coupon_refund_order(uuid, text) from public, anon, authenticated;
grant execute on function public.coupon_refund_order(uuid, text) to service_role;
