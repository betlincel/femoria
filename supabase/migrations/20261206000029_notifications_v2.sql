-- =====================================================================
-- Femoria — Bildirimler v2
--   1) Kategori bazlı e-posta tercihi: profiles.notification_prefs (siparis, mesaj, teklif, fiyat, oneri)
--      • Ana anahtar notifications_enabled=false ise zorunlu olmayan hiçbir e-posta gitmez.
--      • 'oneri' (ticari ileti) yalnız açık rıza ile: varsayılan KAPALI, rıza tarihi kaydedilir.
--      • Zorunlu (işlemsel) türler tercihten bağımsız gider: iptal/iade, sorun, ödeme hesabı, ilan kaldırma.
--   2) Uygulama içi bildirim merkezi: notifications.read_at, mark_notifications_read()
--   3) Yeni bildirimler: favoride fiyat düşüşü, mesaj bastırma, hoş geldin, ödeme hesabı hatırlatma
--   4) Yardımcılar (yalnız service_role): set_notification_pref, remind_payout_setup,
--      purge_old_notifications, notification_email_allowed
-- Tekrar çalıştırılabilir (idempotent). Eski migration'lara dokunmaz.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Tercih sütunları
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists notification_prefs    jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists commercial_consent_at timestamptz;  -- 'oneri' açık rıza tarihi (kanıt)
alter table public.profiles add column if not exists payout_nudged_at       timestamptz;  -- ödeme hesabı hatırlatması en fazla bir kez

create or replace function public.notif_prefs_valid(p jsonb)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
        where e.key <> all (array['siparis', 'mesaj', 'teklif', 'fiyat', 'oneri'])
           or jsonb_typeof(e.value) <> 'boolean')
$$;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_notification_prefs_ok' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_notification_prefs_ok check (public.notif_prefs_valid(notification_prefs));
  end if;
end $$;

-- Kullanıcı yalnız tercih nesnesini yazar (rıza tarihi ve hatırlatma işareti istemciye kapalı)
grant update (notification_prefs) on public.profiles to authenticated;

-- 'oneri' açıldığında rıza tarihi sunucuda damgalanır, kapatılınca silinir
create or replace function public.profiles_consent_stamp()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(new.notification_prefs ->> 'oneri', '') = 'true' then
    if coalesce(old.notification_prefs ->> 'oneri', '') <> 'true' or old.commercial_consent_at is null then
      new.commercial_consent_at := now();
    else
      new.commercial_consent_at := old.commercial_consent_at;
    end if;
  else
    new.commercial_consent_at := null;
  end if;
  return new;
end $$;
drop trigger if exists profiles_c_consent_stamp on public.profiles;
create trigger profiles_c_consent_stamp before update of notification_prefs on public.profiles
  for each row execute function public.profiles_consent_stamp();

-- ---------------------------------------------------------------------
-- 2) Bildirim türü → kategori, zorunluluk, e-posta izni
-- ---------------------------------------------------------------------
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case p_kind
    when 'mesaj' then 'mesaj'
    when 'teklif' then 'teklif'
    when 'ozel_teklif' then 'teklif'
    when 'fiyat_dustu' then 'fiyat'
    when 'oneri' then 'oneri'
    when 'hos_geldin' then 'hesap'
    when 'yonetici_sorun' then 'yonetim'
    else 'siparis'            -- yeni_siparis, kargoda, odeme_onaylandi, iptal, sorun, hatırlatmalar, ilan, odeme_hesabi ...
  end
$$;

-- İşlemsel + güvenlik: kullanıcı kapatsa da gider
create or replace function public.notification_mandatory(p_kind text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_kind in ('iptal', 'sorun', 'odeme_hesabi', 'ilan', 'yonetici_sorun')
$$;

create or replace function public.notification_email_allowed(p_user uuid, p_kind text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare pr record; cat text := public.notification_category(p_kind);
begin
  if p_user is null or public.notification_mandatory(p_kind) then return true; end if;
  select notifications_enabled, notification_prefs into pr from public.profiles where id = p_user;
  if not found then return true; end if;
  if pr.notifications_enabled = false then return false; end if;           -- ana anahtar kapalı
  if cat in ('hesap', 'yonetim') then return true; end if;
  if cat = 'oneri' then return coalesce(pr.notification_prefs ->> 'oneri', '') = 'true'; end if;  -- açık rıza şart
  return coalesce(pr.notification_prefs ->> cat, 'true') <> 'false';
end $$;

-- ---------------------------------------------------------------------
-- 3) Bildirim tablosu: okundu işareti + kuyruğa girerken tercih kapısı
-- ---------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'notifications' and column_name = 'read_at') then
    alter table public.notifications add column read_at timestamptz;
    -- Merkez yeni açılıyor: önceki bildirimler okunmuş sayılır (okunmamış sayısı şişmesin)
    update public.notifications set read_at = created_at where read_at is null;
  end if;
end $$;
create index if not exists notifications_unread_idx on public.notifications (user_id, created_at desc)
  where read_at is null and user_id is not null;

create or replace function public.notifications_gate()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.user_id is not null and new.sent_at is null then
    if not public.notification_email_allowed(new.user_id, new.kind) then
      new.sent_at := now(); new.error := 'kullanıcı kapattı';       -- sitede görünür, e-posta kuyruğuna girmez
    elsif new.kind = 'fiyat_dustu'
      and (select count(*) from public.notifications n
            where n.user_id = new.user_id and n.kind = 'fiyat_dustu' and n.created_at > now() - interval '1 day') >= 3 then
      new.sent_at := now(); new.error := 'günlük sınır';              -- günde en fazla 3 fiyat e-postası
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notifications_a_gate on public.notifications;
create trigger notifications_a_gate before insert on public.notifications
  for each row execute function public.notifications_gate();

-- Kullanıcı yalnız kendi bildirimlerini okundu işaretler (hız sınırlı; ids boşsa hepsi)
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid := auth.uid(); n int;
begin
  if v is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;
  if public.rate_hit('notif_read:' || v::text, 'notif_read', 30, 300) then
    raise exception 'Çok sık işlem yaptınız, biraz bekleyin.' using errcode = 'P0001';
  end if;
  update public.notifications set read_at = now()
   where user_id = v and read_at is null
     and (p_ids is null or id = any (p_ids[1:100]));
  get diagnostics n = row_count;
  return n;
end $$;

-- Sohbet okunduğunda o sohbetin 'mesaj' bildirimleri de okunmuş olur
create or replace function public.conversations_read_notifs()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.buyer_last_read_at is distinct from old.buyer_last_read_at then
    update public.notifications set read_at = now()
     where user_id = new.buyer_id and kind = 'mesaj' and link = '/sohbet/' || new.id and read_at is null;
  end if;
  if new.seller_last_read_at is distinct from old.seller_last_read_at then
    update public.notifications set read_at = now()
     where user_id = new.seller_id and kind = 'mesaj' and link = '/sohbet/' || new.id and read_at is null;
  end if;
  return null;
end $$;
drop trigger if exists conversations_read_notifs on public.conversations;
create trigger conversations_read_notifs after update of buyer_last_read_at, seller_last_read_at on public.conversations
  for each row execute function public.conversations_read_notifs();

-- ---------------------------------------------------------------------
-- 4) Favorideki ürünün fiyatı düştü
--    products_b_price_drop (BEFORE) old_price/price_dropped_at'i yazar; bu AFTER tetikleyici onu okur.
--    Toplu: tek INSERT ... SELECT; ürün başına kullanıcıya 3 günde en fazla 1; satıcıya ve engelleyene yok.
-- ---------------------------------------------------------------------
create or replace function public.fmt_tl(p numeric)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case when p = round(p)
    then regexp_replace(round(p)::text, '(\d)(?=(\d{3})+$)', '\1.', 'g')
    else replace(to_char(p, 'FM999999990.00'), '.', ',') end
$$;

create or replace function public.products_price_drop_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_title text;
begin
  if new.status is distinct from 'satista' or new.price_dropped_at is null
     or new.price is null or old.price is null or new.price <= 0 or new.price >= old.price
     or (old.price - new.price) < greatest(1, old.price * 0.02) then   -- 1 TL / %2'den küçük oynamalar bildirilmez
    return new;
  end if;
  v_title := left(coalesce(new.title, 'Ürün'), 60);
  insert into public.notifications (user_id, kind, subject, body, link)
  select f.user_id, 'fiyat_dustu',
         left(format('Favorinizdeki ürünün fiyatı düştü: %s', v_title), 200),
         left(format('Favorinizdeki "%s" ürününün fiyatı %s TL''den %s TL''ye düştü.', v_title, public.fmt_tl(old.price), public.fmt_tl(new.price)), 2000),
         '/urun/' || new.id
    from public.favorites f
   where f.product_id = new.id
     and f.user_id <> new.seller_id
     and not exists (select 1 from public.blocks b where b.blocker_id = f.user_id and b.blocked_id = new.seller_id)
     and not exists (select 1 from public.notifications n
                      where n.user_id = f.user_id and n.kind = 'fiyat_dustu'
                        and n.link = '/urun/' || new.id and n.created_at > now() - interval '3 days')
   order by f.created_at desc
   limit 5000;
  return new;
end $$;
drop trigger if exists products_c_price_drop_notify on public.products;
create trigger products_c_price_drop_notify after update of price on public.products
  for each row when (new.price is distinct from old.price)
  execute function public.products_price_drop_notify();

-- ---------------------------------------------------------------------
-- 5) Yeni mesaj: özet bildirim, metin YOK; bastırma:
--    • aynı sohbet için son 30 dakikada, alıcı sohbeti o zamandan beri açmadıysa yeni bildirim üretilmez
--    • alıcı sohbeti son 10 dakikada açtıysa (sohbet sürüyor) üretilmez
-- ---------------------------------------------------------------------
create or replace function public.messages_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.conversations%rowtype; v_to uuid; v_name text; v_read timestamptz;
begin
  if new.sender_id is null or new.kind not in ('metin', 'hazir', 'ses') then return new; end if;
  select * into c from public.conversations where id = new.conversation_id;
  if not found then return new; end if;
  v_to := case when new.sender_id = c.buyer_id then c.seller_id else c.buyer_id end;
  v_read := coalesce(case when v_to = c.buyer_id then c.buyer_last_read_at else c.seller_last_read_at end, '-infinity'::timestamptz);
  if v_read > now() - interval '10 minutes' then return new; end if;
  if exists (select 1 from public.notifications n
              where n.user_id = v_to and n.kind = 'mesaj' and n.link = '/sohbet/' || c.id
                and n.created_at > now() - interval '30 minutes' and n.created_at > v_read) then
    return new;
  end if;
  select coalesce(left(full_name, 40), 'Bir komşunuz') into v_name from public.profiles where id = new.sender_id;
  perform public.notify(v_to, 'mesaj', format('%s size yeni bir mesaj gönderdi', coalesce(v_name, 'Bir komşunuz')),
    format('"%s" hakkında yeni bir mesajınız var. Okumak için Femoria''ya girip sohbeti açın.', left(coalesce(c.product_title, 'ürün'), 80)),
    '/sohbet/' || c.id);
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 6) Hoş geldin (yeni profil; yalnız bir kez). E-posta zamanlayıcıda adres doğrulanınca gider.
-- ---------------------------------------------------------------------
create or replace function public.profiles_welcome()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_first text := nullif(split_part(trim(coalesce(new.full_name, '')), ' ', 1), '');
begin
  if exists (select 1 from public.notifications where user_id = new.id and kind = 'hos_geldin') then return new; end if;
  perform public.notify(new.id, 'hos_geldin', 'Femoria''ya hoş geldiniz',
    case when v_first is null then 'Merhaba, ' else format('Merhaba %s, ', left(v_first, 40)) end ||
    'aramıza katıldığınız için çok sevindik. Femoria, kadınların emeğiyle hazırlanan ürünlerin buluştuğu bir pazar. ' ||
    'İsterseniz çevrenizdeki üreticilerin ürünlerine göz atın, isterseniz kendi mağazanızı açıp ilk ürününüzü birkaç dakikada yayınlayın. ' ||
    'Takıldığınız yerde Ayşe Abla yardıma hazır.',
    '/urunler');
  return new;
end $$;
drop trigger if exists profiles_welcome on public.profiles;
create trigger profiles_welcome after insert on public.profiles
  for each row execute function public.profiles_welcome();

-- ---------------------------------------------------------------------
-- 7) Ödeme hesabı hatırlatması: ürünü yayında ama ödeme hesabı kapalı satıcıya, 3 gün sonra, bir kez
-- ---------------------------------------------------------------------
create or replace function public.remind_payout_setup(p_limit int default 100)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0;
begin
  for r in
    select pr.id from public.profiles pr
     where pr.payout_ready is not true and pr.payout_nudged_at is null
       and exists (select 1 from public.products p
                    where p.seller_id = pr.id and p.status = 'satista' and p.created_at <= now() - interval '3 days')
     order by pr.created_at
     limit least(greatest(coalesce(p_limit, 100), 1), 200)
       for update of pr skip locked
  loop
    perform public.notify(r.id, 'odeme_hatirlatma', 'Ürünleriniz yayında, bir adım kaldı',
      'Ürünleriniz satışta ama ödeme hesabınız henüz hazır değil; bu yüzden alıcılar şu anda kartla ödeyemiyor. ' ||
      'Ödeme hesabınızı birkaç dakikada açabilirsiniz. Bu hatırlatmayı yalnızca bir kez gönderiyoruz.',
      '/odeme-hesabi');
    update public.profiles set payout_nudged_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 8) Bakım ve abonelikten çıkış yardımcıları (yalnız service_role)
-- ---------------------------------------------------------------------
create or replace function public.set_notification_pref(p_user uuid, p_cat text, p_value boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_cat is null or p_cat <> all (array['siparis', 'mesaj', 'teklif', 'fiyat', 'oneri']) then
    raise exception 'Geçersiz kategori';
  end if;
  update public.profiles
     set notification_prefs = coalesce(notification_prefs, '{}'::jsonb) || jsonb_build_object(p_cat, coalesce(p_value, false))
   where id = p_user;
end $$;

create or replace function public.purge_old_notifications()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  delete from public.notifications where created_at < now() - interval '120 days' and sent_at is not null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 9) Yetkiler (yalnız gerektiği kadar)
-- ---------------------------------------------------------------------
revoke execute on function public.profiles_consent_stamp() from public, anon, authenticated;
revoke execute on function public.notifications_gate() from public, anon, authenticated;
revoke execute on function public.conversations_read_notifs() from public, anon, authenticated;
revoke execute on function public.products_price_drop_notify() from public, anon, authenticated;
revoke execute on function public.messages_notify() from public, anon, authenticated;
revoke execute on function public.profiles_welcome() from public, anon, authenticated;
revoke execute on function public.notification_email_allowed(uuid, text) from public, anon, authenticated;
revoke execute on function public.remind_payout_setup(int) from public, anon, authenticated;
revoke execute on function public.set_notification_pref(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.purge_old_notifications() from public, anon, authenticated;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.notification_email_allowed(uuid, text) to service_role;
grant execute on function public.remind_payout_setup(int) to service_role;
grant execute on function public.set_notification_pref(uuid, text, boolean) to service_role;
grant execute on function public.purge_old_notifications() to service_role;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
-- CHECK kısıtı kullanıcı yazarken bu işlevi çağırır (salt hesaplama)
grant execute on function public.notif_prefs_valid(jsonb) to authenticated, service_role;
