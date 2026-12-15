-- =====================================================================
-- Femoria — Satıcı takibi: yeni ürün bildirimi + herkese açık takipçi sayısı
--
-- Takip tablosu ZATEN var: public.follows (migration 15: follower_id, seller_id, created_at,
-- pk(follower_id, seller_id), check follower_id <> seller_id; RLS: kullanıcı yalnız kendi
-- takiplerini okur/ekler/siler; migration 22 sütun yetkileri, migration 26 hız/üst sınır
-- tetikleyicisi). İkinci bir tablo açılmaz; bu migration o tabloyu bildirimle tamamlar.
--
--   1) seller_follower_count(p_seller): yalnız SAYI döner (kimlerin takip ettiği DEĞİL), anon dahil.
--   2) notification_category: 'takip_urun' → 'oneri'  (bildirim tercihleri: ticari ileti rızası olmadan
--      e-posta/push gitmez; site içi bildirim merkezinde yine görünür). Edge Function'daki
--      categoryOf() ile aynı tutulur.
--   3) products_follow_notify: ürün yayına girince (satista + moderasyon onaylı) takipçilere notify()
--      Aşırı bildirimi önleme: satıcı başına en çok 1 bildirim dalgası / saat, ürün başına bir kez.
--
-- Tetikleyici AFTER olduğu için products_a_moderation (BEFORE), moderate_apply ve admin_moderate_product
-- (migration 31/32) bittikten sonraki SON satırı görür; onların notify('ilan') çağrılarıyla çakışmaz.
-- Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Herkese açık takipçi sayısı (kimlik sızdırmaz)
-- ---------------------------------------------------------------------
create or replace function public.seller_follower_count(p_seller uuid)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.follows where seller_id = p_seller
$$;
revoke all on function public.seller_follower_count(uuid) from public;
grant execute on function public.seller_follower_count(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2) Bildirim kategorisi (migration 29'daki işlevin tüm eski dalları korunur)
-- ---------------------------------------------------------------------
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case p_kind
    when 'mesaj' then 'mesaj'
    when 'teklif' then 'teklif'
    when 'ozel_teklif' then 'teklif'
    when 'fiyat_dustu' then 'fiyat'
    when 'oneri' then 'oneri'
    when 'takip_urun' then 'oneri'     -- takip ettiğiniz satıcının yeni ürünü: ticari ileti rızasına bağlı
    when 'hos_geldin' then 'hesap'
    when 'yonetici_sorun' then 'yonetim'
    else 'siparis'
  end
$$;

-- ---------------------------------------------------------------------
-- 3) Saatlik üst sınır kaydı (yalnız tetikleyici yazar/okur; istemciye kapalı)
-- ---------------------------------------------------------------------
create table if not exists public.follow_notify_log (
  seller_id    uuid primary key references public.profiles (id) on delete cascade,
  last_at      timestamptz not null default now(),
  last_product uuid
);
alter table public.follow_notify_log enable row level security;
revoke all on public.follow_notify_log from anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) Yeni ürün yayına girince takipçilere bildirim
-- ---------------------------------------------------------------------
create or replace function public.products_follow_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_store text;
  v_title text := left(coalesce(new.title, 'Yeni ürün'), 80);
  v_claim int;
  r record;
begin
  -- Yalnız ilk kez yayına girerken: yeni kayıt ya da taslak/inceleme/ret → satışta (restok, durum oynaması değil)
  if new.status::text <> 'satista' or new.moderation_status is distinct from 'onaylandi' then return new; end if;
  if tg_op = 'UPDATE' and old.status::text not in ('taslak', 'incelemede', 'reddedildi') then return new; end if;

  -- Aynı ürün için art arda (yayından kaldır-geri al döngüsü) tekrar gitmez
  if exists (select 1 from public.follow_notify_log l where l.seller_id = new.seller_id and l.last_product = new.id) then
    return new;
  end if;
  if not exists (select 1 from public.follows f where f.seller_id = new.seller_id) then return new; end if;

  -- Aynı satıcıdan saatte en çok bir dalga: tek atomik upsert (yarış durumunda yalnız biri kazanır)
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

drop trigger if exists products_d_follow_notify on public.products;
create trigger products_d_follow_notify after insert or update of status, moderation_status on public.products
  for each row execute function public.products_follow_notify();

revoke execute on function public.products_follow_notify() from public, anon, authenticated;
