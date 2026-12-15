-- =====================================================================
-- Femoria — GÜVENLİK TURU 3 (2026-12)  —  docs/guvenlik-denetimi-2026-12.md "Tur 3"
-- Kapsam: kupon (38), takip (37), görüntülenme (39), hata izleme (34), push (30), anonim yazma uçları,
--         iyzico_tx_id görünürlüğü, reddedilen ürün fotoğrafları, SECURITY DEFINER yetki/search_path taraması.
-- Hiçbir ödeme / komisyon / hakediş hesabı DEĞİŞMEZ. Tekrar çalıştırılabilir (idempotent), geriye dönük uyumludur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) Ortak yardımcılar
-- ---------------------------------------------------------------------
-- Çağıranı sınırlamak için anahtar: önce IP (Cloudflare'in yazdığı cf-connecting-ip: istemci taklit edemez), yoksa kullanıcı.
-- X-Forwarded-For KULLANILMAZ (ilk değeri istemci yazabilir). Hiçbiri yoksa null (sınır uygulanmaz).
create or replace function public._viewer_key()
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare h json; ip text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
  ip := left(btrim(coalesce(h ->> 'cf-connecting-ip', h ->> 'x-real-ip', '')), 64);
  if ip ~ '^[0-9a-fA-F:.]{3,45}$' then return 'ip:' || ip; end if;
  if auth.uid() is not null then return 'u:' || auth.uid()::text; end if;
  return null;
end $$;
revoke all on function public._viewer_key() from public, anon, authenticated;
grant execute on function public._viewer_key() to service_role;

-- Kişisel veri / sır ayıklayıcı (sunucu tarafı ikinci savunma; istemci zaten ayıklar)
create or replace function public._scrub_text(t text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(
                 regexp_replace(coalesce(t, ''), '[\w.+-]+@[\w-]+\.[\w.-]+', '[e-posta]', 'g'),
                 '\meyJ[\w-]+\.[\w-]+\.[\w-]+', '[belirtec]', 'g'),
               '(access_token|refresh_token|apikey|token|code|password|passwd|secret)=[^\s&)''"#]+', '\1=[gizli]', 'gi'),
             '\+?\d[\d\s().-]{7,}\d', '[sayi]', 'g'),
           '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')
$$;
revoke all on function public._scrub_text(text) from public, anon, authenticated;
grant execute on function public._scrub_text(text) to service_role;

-- ---------------------------------------------------------------------
-- 1) HATA İZLEME (log_client_error): tablo şişirme, imza işgali, kişisel veri
--    • kişi/IP başına 20/dk-200/sa; tablo toplamı en çok 5000 imza (dolunca YENİ imza eklenmez, var olanlar sayılır;
--      yönetici "temizle" ya da purge_old_client_errors ile yer açar)
--    • imza biçimi doğrulanır; var olan imzanın sayacı yalnız AYNI iletiyle artar (başkasının imzasını kirletme yok)
--    • ileti/yığın/rota sunucuda da ayıklanır; rota sorgusuzdur
-- ---------------------------------------------------------------------
create or replace function public.log_client_error(
  p_message text, p_stack text default null, p_route text default null,
  p_ua text default null, p_ctx text default null, p_sig text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_msg text := left(btrim(public._scrub_text(left(coalesce(p_message, ''), 2000))), 500);
  v_stack text := nullif(left(public._scrub_text(left(coalesce(p_stack, ''), 6000)), 2500), '');
  v_route text := nullif(left(public._scrub_text(split_part(coalesce(p_route, ''), '?', 1)), 120), '');
  v_ua text := nullif(left(regexp_replace(coalesce(p_ua, ''), '[[:cntrl:]]', ' ', 'g'), 200), '');
  v_ctx text := nullif(left(regexp_replace(coalesce(p_ctx, ''), '[^A-Za-z0-9_.:-]', '', 'g'), 40), '');
  v_sig text := left(btrim(coalesce(p_sig, '')), 80);
  v_uid uuid := auth.uid();
  v_key text := public._viewer_key();
  v_recent int;
begin
  if v_msg = '' then return; end if;
  if v_sig !~ '^[A-Za-z0-9:._-]{4,80}$' then v_sig := md5(v_msg || coalesce(left(v_stack, 200), '')); end if;

  -- Tek bir kaynak günlüğü dolduramaz
  if v_key is not null and public.rate_hit('ce:' || v_key, 'clierr', 20, 200) then return; end if;

  -- Genel koruma: son 1 dakikada en çok 200 yeni/güncel kayıt
  select count(*) into v_recent from public.client_errors where last_bump > now() - interval '1 minute';
  if v_recent >= 200 then return; end if;

  -- Toplam sınır: dolunca yalnız var olan imzalar güncellenir
  if (select count(*) from public.client_errors) >= 5000
     and not exists (select 1 from public.client_errors where sig = v_sig) then
    return;
  end if;

  insert into public.client_errors (message, stack, route, ua, user_id, ctx, sig)
  values (v_msg, v_stack, v_route, v_ua, (select id from public.profiles where id = v_uid), v_ctx, v_sig)
  on conflict (sig) do update
    set count     = public.client_errors.count + 1,
        last_seen = now(),
        last_bump = now()
    where public.client_errors.last_bump < now() - interval '1 minute'
      and public.client_errors.message = excluded.message;
end $$;
revoke all on function public.log_client_error(text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) GÖRÜNTÜLENME SAYACI (track_product_view): sayaç şişirme
--    Çağıran (IP / kullanıcı) başına: aynı ürün saatte 1 kez, toplam 60/dk-600/sa sayılır. (Paylaşılan IP'de
--    aynı ürün saatte bir sayılır: hafif eksik sayım, şişirmeye karşı bilinçli.) Ürün/gün üst sınırı (5000) durur.
-- ---------------------------------------------------------------------
create or replace function public.track_product_view(p_product_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_day date := (now() at time zone 'Europe/Istanbul')::date;
  v_key text;
begin
  if p_product_id is null then return; end if;

  if not exists (select 1 from public.products p
                  where p.id = p_product_id and p.status = 'satista' and p.seller_id is distinct from auth.uid()) then
    return;
  end if;

  v_key := public._viewer_key();
  if v_key is not null then
    if public.rate_hit('v:' || v_key, 'view_all', 60, 600) then return; end if;
    if public.rate_hit('v:' || v_key || ':' || p_product_id::text, 'view_one', 1, 1) then return; end if;
  end if;

  insert into public.product_view_counts as c (product_id, day, views)
  values (p_product_id, v_day, 1)
  on conflict (product_id, day)
  do update set views = c.views + 1
     where c.views < 5000;
end $$;
revoke all on function public.track_product_view(uuid) from public;
grant execute on function public.track_product_view(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) ANONİM YAZMA UÇLARI: IP/kullanıcı başına hız sınırı (aşan satırlar SESSİZCE atılır; istemci hata görmez)
-- ---------------------------------------------------------------------
create or replace function public.events_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_key text := public._viewer_key();
begin
  if v_key is not null and public.rate_hit('ev:' || v_key, 'events', 120, 1500) then return null; end if;
  new.session_id := left(new.session_id, 64);
  if octet_length(new.props::text) > 4000 then
    new.props := jsonb_build_object('truncated', true);
  end if;
  new.created_at := now();
  return new;
end $$;

create or replace function public.search_requests_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_key text := public._viewer_key();
begin
  if v_key is not null and public.rate_hit('sr:' || v_key, 'searchreq', 30, 400) then return null; end if;
  new.city := left(new.city, 80); new.district := left(new.district, 80); new.neighborhood := left(new.neighborhood, 80);
  new.created_at := now();
  if new.user_id is not null and public.is_end_user()
     and (select count(*) from public.search_requests
           where user_id = new.user_id and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Çok fazla arama kaydı';
  end if;
  return new;
end $$;

create or replace function public.assistant_feedback_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_key text := public._viewer_key();
begin
  if v_key is not null and public.rate_hit('af:' || v_key, 'assistfb', 20, 200) then return null; end if;
  new.session_id   := left(new.session_id, 64);
  new.question_key := left(new.question_key, 64);
  new.answer       := left(new.answer, 500);
  new.created_at   := now();
  if new.user_id is not null and public.is_end_user()
     and (select count(*) from public.assistant_feedback
           where user_id = new.user_id and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Çok fazla geri bildirim';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 4) KUPON
-- ---------------------------------------------------------------------
-- 4a) Yanlış kod denemesi: çok satıcılı sepetle "tek denemede N satıcının kodunu yokla" çarpanı kapatılır
--     (her yanlış deneme, sepetteki FARKLI satıcı sayısı kadar sayılır, en çok 8); 24 saatte en çok 40.
create or replace function public._coupon_blocked(p_user uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.coupon_attempts where user_id = p_user and at < now() - interval '1 day';
  return (select count(*) from public.coupon_attempts where user_id = p_user and at > now() - interval '10 minutes') >= 8
      or (select count(*) from public.coupon_attempts where user_id = p_user) >= 40;
end $$;
revoke all on function public._coupon_blocked(uuid) from public, anon, authenticated;
grant execute on function public._coupon_blocked(uuid) to service_role;

create or replace function public._coupon_guess_cost(p_user uuid, p_items jsonb)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select least(8, greatest(1, count(distinct p.seller_id)))::int
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) it
    join public.products p on p.id::text = lower(it ->> 'product_id')
   where p.seller_id <> p_user
$$;
revoke all on function public._coupon_guess_cost(uuid, jsonb) from public, anon, authenticated;
grant execute on function public._coupon_guess_cost(uuid, jsonb) to service_role;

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
    insert into public.coupon_attempts (user_id) select u from generate_series(1, public._coupon_guess_cost(u, v_items));
  end if;
  return jsonb_build_object('valid', r.ok, 'discount', coalesce(r.discount, 0),
    'message', case when r.ok then case when r.auto then 'İlk sipariş indirimi uygulandı' else 'Kupon uygulandı' end else r.message end,
    'auto', coalesce(r.auto, false));
end $$;
revoke all on function public.validate_coupon(text, jsonb) from public, anon;
grant execute on function public.validate_coupon(text, jsonb) to authenticated;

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
    insert into public.coupon_attempts (user_id) select p_user from generate_series(1, public._coupon_guess_cost(p_user, p_items));
  end if;
  return jsonb_build_object('valid', r.ok, 'coupon_id', r.coupon_id, 'seller_id', r.seller_id,
    'discount', coalesce(r.discount, 0), 'message', r.message, 'auto', coalesce(r.auto, false));
end $$;
revoke all on function public.coupon_quote(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.coupon_quote(uuid, text, jsonb) to service_role;

-- 4b) Süresi dolan / başarısız ödemelerin SIZAN rezervleri: Edge Function serbest bırakmayı kaçırırsa (çökme, ağ)
--     used_count sonsuza dek yüksek kalmasın. Başarısız/iptal ödeme ya da 3 saatten eski bekleyen ödeme → rezerv bırakılır.
create or replace function public.coupon_release_stale(p_coupon uuid default null)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  with s as (
    update public.coupon_redemptions r set status = 'iptal'
     where r.status = 'rezerve'
       and (p_coupon is null or r.coupon_id = p_coupon)
       and (r.checkout_id is null or exists (
              select 1 from public.checkouts ck where ck.id = r.checkout_id
                 and (ck.status in ('basarisiz', 'iptal') or (ck.status = 'bekliyor' and ck.created_at < now() - interval '3 hours'))))
    returning r.coupon_id
  ), u as (
    update public.coupons c set used_count = greatest(c.used_count - x.n, 0)
      from (select coupon_id, count(*)::int as n from s group by coupon_id) x
     where c.id = x.coupon_id
    returning 1
  )
  select count(*)::int into n from s;
  return coalesce(n, 0);
end $$;
revoke all on function public.coupon_release_stale(uuid) from public, anon, authenticated;
grant execute on function public.coupon_release_stale(uuid) to service_role;

-- 4c) coupon_reserve: (i) eşzamanlı İKİ "ilk sipariş" kuponu yarışı (farklı kuponlar farklı kilit alıyordu) kullanıcı başına ortak kilitle
--     kapatılır; (ii) sızan eski rezervler önce temizlenir. Mantık ve hata iletileri aynen korunur.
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
    if exists (select 1 from public.orders o where o.buyer_id = p_user and (o.payment_status = 'odendi' or o.status = 'teslim_edildi')) then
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

create or replace function public.purge_coupon_attempts() returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.coupon_attempts where at < now() - interval '2 days';
  perform public.coupon_release_stale(null);
end $$;
revoke all on function public.purge_coupon_attempts() from public, anon, authenticated;
grant execute on function public.purge_coupon_attempts() to service_role;

-- 4d) coupons_guard: etkin olmayan kuponla tablo şişirme (yalnız ETKİN kuponlar sayılıyordu) ve yeniden açarak 20 sınırını aşma
create or replace function public.coupons_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_min numeric; v_active int;
begin
  if tg_op = 'INSERT' then
    new.code := upper(btrim(new.code));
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
      select min(price) into v_min from public.products where seller_id = new.seller_id and status = 'satista';
      if v_min is null then raise exception 'Tutar kuponu için önce satışta bir ürününüz olmalı'; end if;
      if new.value >= v_min then
        raise exception 'İndirim tutarı en ucuz ürününüzün fiyatından (% TL) küçük olmalı', trim(to_char(v_min, 'FM999999990.00'));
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

-- ---------------------------------------------------------------------
-- 5) TAKİP: dizin + takipçi başına günlük bildirim üst sınırı (tüm satıcılardan toplam 5/gün)
-- ---------------------------------------------------------------------
create index if not exists follows_seller_idx on public.follows (seller_id, created_at desc);
create index if not exists notifications_user_kind_idx on public.notifications (user_id, kind, created_at desc);

create or replace function public.products_follow_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store text;
  v_title text := left(coalesce(new.title, 'Yeni ürün'), 80);
  v_claim int;
  r record;
begin
  if new.status::text <> 'satista' or new.moderation_status is distinct from 'onaylandi' then return new; end if;
  if tg_op = 'UPDATE' and old.status::text not in ('taslak', 'incelemede', 'reddedildi') then return new; end if;

  if exists (select 1 from public.follow_notify_log l where l.seller_id = new.seller_id and l.last_product = new.id) then
    return new;
  end if;
  if not exists (select 1 from public.follows f where f.seller_id = new.seller_id) then return new; end if;

  insert into public.follow_notify_log as l (seller_id, last_at, last_product) values (new.seller_id, now(), new.id)
  on conflict (seller_id) do update set last_at = excluded.last_at, last_product = excluded.last_product
    where l.last_at < now() - interval '1 hour'
  returning 1 into v_claim;
  if v_claim is null then return new; end if;

  select coalesce(nullif(left(btrim(full_name), 40), ''), 'Bir üretici') into v_store
    from public.profiles where id = new.seller_id;
  v_store := coalesce(v_store, 'Bir üretici');

  for r in
    select f.follower_id
      from public.follows f
     where f.seller_id = new.seller_id
       and f.follower_id <> new.seller_id
       and not exists (select 1 from public.blocks b
                        where (b.blocker_id = f.follower_id and b.blocked_id = new.seller_id)
                           or (b.blocker_id = new.seller_id and b.blocked_id = f.follower_id))
       -- bildirim yağmuru: bir kişi günde en çok 5 "takip ettiğiniz satıcıdan yeni ürün" bildirimi alır
       and (select count(*) from public.notifications n
             where n.user_id = f.follower_id and n.kind = 'takip_urun' and n.created_at > now() - interval '1 day') < 5
     order by f.created_at desc
     limit 2000
  loop
    perform public.notify(r.follower_id, 'takip_urun',
      format('%s yeni bir ürün ekledi: %s', v_store, v_title),
      format('Takip ettiğiniz %s tezgâhına yeni bir ürün ekledi: "%s". Göz atmak için dokunun.', v_store, v_title),
      '/urun/' || new.id);
  end loop;
  return new;
end $$;
revoke execute on function public.products_follow_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) YORUM / PUAN ŞİŞİRME: ödemesiz (elden) siparişlerde aynı satıcıya 30 günde en çok 5 yorum
--    (sahte alıcı hesabıyla "teslim edildi" döngüsü için sürtünme; ödenmiş siparişler etkilenmez)
-- ---------------------------------------------------------------------
create or replace function public.reviews_fill()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = new.order_id;
  if not found or o.buyer_id <> new.reviewer_id or o.status <> 'teslim_edildi' then
    raise exception 'Yalnızca teslim aldığınız siparişi puanlayabilirsiniz';
  end if;
  if public.is_end_user() then
    if o.product_id is not null and exists (
         select 1 from public.reviews r where r.reviewer_id = new.reviewer_id and r.product_id = o.product_id) then
      raise exception 'Bu ürünü daha önce puanladınız';
    end if;
    if (select count(*) from public.reviews
         where reviewer_id = new.reviewer_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'Günlük yorum sınırına ulaştınız. Yarın tekrar deneyin.';
    end if;
    if o.payment_status is distinct from 'odendi' and (select count(*) from public.reviews r
         where r.reviewer_id = new.reviewer_id and r.seller_id = o.seller_id and r.created_at > now() - interval '30 days') >= 5 then
      raise exception 'Aynı satıcıya kısa sürede çok sayıda yorum yazdınız.';
    end if;
  end if;
  new.seller_id := o.seller_id;
  new.product_id := o.product_id;
  new.product_title := coalesce((select title from public.products where id = o.product_id),
                                (select product_title from public.conversations where id = o.conversation_id));
  new.comment := nullif(trim(regexp_replace(coalesce(new.comment, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')), '');
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.reviews_fill() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) iyzico_tx_id (ödeme hareket kimliği) alıcı/satıcıya GÖRÜNMEZ: özel tabloya taşınır
--    orders.select("*") ve Realtime tüm sütunları taşıdığı için sütun yetkisi kullanılamıyordu. Edge Function yazımı
--    (orders.iyzico_tx_id) aynen sürer: BEFORE UPDATE tetikleyicisi değeri order_secrets'a alır, sütunu boşaltır.
--    Okuma: orders.ts txIdOf() (önce sütun, yoksa order_secrets) — eski/yeni Edge sürümü her sırayla çalışır.
-- ---------------------------------------------------------------------
create table if not exists public.order_secrets (
  order_id    uuid primary key references public.orders (id) on delete cascade,
  iyzico_tx_id text not null
);
alter table public.order_secrets enable row level security;
revoke all on public.order_secrets from public, anon, authenticated;
grant all on public.order_secrets to service_role;

create or replace function public.orders_secret_divert()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.iyzico_tx_id is not null then
    insert into public.order_secrets (order_id, iyzico_tx_id) values (new.id, new.iyzico_tx_id)
    on conflict (order_id) do update set iyzico_tx_id = excluded.iyzico_tx_id;
    new.iyzico_tx_id := null;
  end if;
  return new;
end $$;
revoke execute on function public.orders_secret_divert() from public, anon, authenticated;
drop trigger if exists orders_a_secret_divert on public.orders;
create trigger orders_a_secret_divert before update of iyzico_tx_id on public.orders
  for each row when (new.iyzico_tx_id is not null) execute function public.orders_secret_divert();

-- Var olan değerleri taşı (diğer tetikleyiciler/bildirimler tetiklenmesin diye geçici olarak kapatılır; tek işlemde)
insert into public.order_secrets (order_id, iyzico_tx_id)
  select id, iyzico_tx_id from public.orders where iyzico_tx_id is not null
  on conflict (order_id) do nothing;
do $$ begin
  if exists (select 1 from public.orders where iyzico_tx_id is not null) then
    alter table public.orders disable trigger user;
    update public.orders set iyzico_tx_id = null where iyzico_tx_id is not null;
    alter table public.orders enable trigger user;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 8) Web Push uç adresi: yalnız bilinen push hizmetleri (Edge Function bu adrese POST eder → SSRF kapatılır)
--    NOT VALID: var olan satırlar taranmaz, yeni/güncellenen satırlar denetlenir; gönderim tarafı da (webpush.ts) denetler.
-- ---------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'push_endpoint_host') then
    alter table public.push_subscriptions add constraint push_endpoint_host
      check (endpoint ~* '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:443)?/')
      not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 9) Reddedilen ürünlerin fotoğrafları: 30 gün sonra ürün satırından ayrılır; dosyaları, gece temizliğinin MEVCUT
--    "sahipsiz_fotograf" dalı (1 günden eski, hiçbir ürüne bağlı olmayan dosya) depodan siler. Herkese açık kovada
--    reddedilen (ör. uygunsuz) görseller artık sonsuza dek kalmaz. Silinen ürünler zaten satır silinerek bu dala düşer.
--    Satıcı reddedilen ürünü düzenleyip yeniden gönderirse fotoğraf yeniden yüklemesi gerekir (30 gün sonrası).
-- ---------------------------------------------------------------------
create or replace function public.purge_rejected_product_photos(p_days int default 30)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update public.products set photos = '{}'
   where status::text = 'reddedildi' and cardinality(photos) > 0
     and coalesce(moderated_at, created_at) < now() - make_interval(days => greatest(coalesce(p_days, 30), 7));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_rejected_product_photos(int) from public, anon, authenticated;
grant execute on function public.purge_rejected_product_photos(int) to service_role;

-- ---------------------------------------------------------------------
-- 10) SECURITY DEFINER taraması (tekrar uygulanır: 22'den sonra eklenen işlevler kapsansın)
--     a) search_path'e pg_temp eklenir (yoksa); b) tetikleyici işlevleri istemci RPC'sinden kapatılır
--        (Supabase varsayılan yetkileri yeni işlevleri anon/authenticated'a açar).
-- ---------------------------------------------------------------------
do $$ declare f record; sp text; begin
  for f in select p.oid::regprocedure as sig, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prosecdef
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    select substr(c, length('search_path=') + 1) into sp
      from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%' limit 1;
    if sp is null then
      execute format('alter function %s set search_path = public, pg_temp', f.sig);
    elsif sp !~ 'pg_temp' then
      execute format('alter function %s set search_path = %s, pg_temp', f.sig, sp);
    end if;
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prorettype = 'pg_catalog.trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
