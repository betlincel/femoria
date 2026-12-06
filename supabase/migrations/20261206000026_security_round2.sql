-- =====================================================================
-- Femoria — güvenlik denetimi, 5. tur (2026-12)
-- Ayrıntılı bulgu listesi: docs/guvenlik-denetimi-2026-12.md
--
--   1) Ürün: voice_transcript / konum metinleri ve fiyat üst sınırı yoktu (200 KB'lık ürün satırı kanıtlandı);
--      photos[] içine başka kullanıcının dosya yolu ya da dış adres yazılabiliyordu
--                                                  → products_guard genişletildi
--   2) Profil: avatar_url yalnız kendi avatars klasörünü gösterebilir; kvkk_version sınırlandı
--   3) public_profiles: anonim kullanıcı TÜM üyelerin (alıcılar dahil) ad/biyografi listesini çekebiliyordu
--                                                  → yalnız satıcılar, yorum yazanlar ve kendi sohbet/takip ilişkileri
--   4) Yorum: aynı alıcı aynı ürünü birden çok kez puanlayabiliyordu; günlük yorum sınırı yoktu
--   5) E-posta bildirimi mesaj metnini taşıyordu (Femoria imzalı oltalama / içerik enjeksiyonu)
--                                                  → metin kaldırıldı, yalnız "yeni mesaj" bildirimi
--   6) district_demand: anonim çağrılabiliyordu, telefon/IBAN/adres içeren aramalar listeleniyordu
--   7) Storage: herkese açık kovalarda LIST (select) politikası tüm kullanıcı klasörlerini sayıyordu;
--      avatar dosyaları için gece temizliği yoktu (KVKK: silinen/eskiyen avatar kalıyordu)
--   8) Hesap silme: arama talepleri / geri bildirim / ölçüm kayıtları (serbest metin) kalıyordu
--   9) Favori / takip / engel: hız ve toplam sınırı yoktu; satıcı kendi ürününü beğenerek sıralamayı şişirebiliyordu
--  10) Yarış/kilit işlevlerinde search_path'e pg_temp eklendi; price_suggestion yalnız oturumlu kullanıcıya açıldı
--
-- Mevcut migration'lar değiştirilmedi. Tekrar tekrar çalıştırılabilir.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) ÜRÜN: metin boyutu + fotoğraf yolu doğrulaması
-- ---------------------------------------------------------------------
create or replace function public.products_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_end_user() then
    if tg_op = 'INSERT' then
      new.sold_count     := 0;
      new.favorite_count := 0;
      new.review_count   := 0;
      new.published_at   := null;        -- products_location tetikleyicisi satışa çıkış anını yazar
      new.created_at     := now();
      if (select count(*) from public.products
           where seller_id = new.seller_id and created_at > now() - interval '1 hour') >= 20 then
        raise exception 'Çok sık ürün ekliyorsunuz. Bir süre sonra tekrar deneyin.';
      end if;
      if (select count(*) from public.products where seller_id = new.seller_id) >= 500 then
        raise exception 'Ürün sayısı sınırına ulaştınız.';
      end if;
    else
      new.published_at := old.published_at;   -- öne çıkmak için tarih oynatılamaz
      new.created_at   := old.created_at;
    end if;

    if new.price > 1000000 then
      raise exception 'Fiyat 1.000.000 TL''yi aşamaz';
    end if;

    -- Serbest metin alanları: kontrol karakteri ve uzunluk temizliği (herkese açık okunan satırı şişirmeyi engeller)
    new.voice_transcript := nullif(left(btrim(regexp_replace(coalesce(new.voice_transcript, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')), 2000), '');
    new.city         := nullif(left(btrim(regexp_replace(coalesce(new.city, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
    new.district     := nullif(left(btrim(regexp_replace(coalesce(new.district, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
    new.neighborhood := nullif(left(btrim(regexp_replace(coalesce(new.neighborhood, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');

    -- Fotoğraflar yalnız satıcının kendi klasöründeki dosya yolları olabilir ("<satıcı_id>/<dosya>");
    -- dış adres (izleme pikseli), başka kullanıcının dosyası ya da yol gezinme dizisi sessizce atılır.
    new.photos := coalesce(array(
      select p from unnest(new.photos) with ordinality as t(p, n)
       where p ~ ('^' || new.seller_id::text || '/[A-Za-z0-9._-]{1,120}$') and p !~ '\.\.'
       order by n), '{}'::text[]);
  end if;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 2) PROFİL: avatar adresi yalnız kendi klasörü; kvkk_version sınırı
-- ---------------------------------------------------------------------
create or replace function public.profiles_sanitize()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.full_name := nullif(left(btrim(regexp_replace(coalesce(new.full_name, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
  new.bio := nullif(left(regexp_replace(coalesce(new.bio, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'), 600), '');
  new.kvkk_version := nullif(left(new.kvkk_version, 20), '');
  if new.avatar_url is not null and (
       new.avatar_url !~* '^https://'
       or length(new.avatar_url) > 500
       or (public.is_end_user()
           and position('/storage/v1/object/public/avatars/' || new.id::text || '/' in new.avatar_url) = 0)
     ) then
    new.avatar_url := null;
  end if;
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 3) public_profiles: yalnız görünmesi gereken kişiler
--    (kendisi · satıcılar · yorum yazan/alan · sohbet karşı tarafı · takip ettiklerim)
--    Sütunlar aynı; görünüm sahibi yetkisiyle çalışır (profiles RLS'ini bilerek atlar), bu yüzden süzgeç burada.
-- ---------------------------------------------------------------------
create or replace view public.public_profiles as
  select p.id, p.full_name, p.avatar_url, p.phone_verified, p.identity_verified,
         p.cooperative_name, p.created_at, p.email_verified, p.bio, p.payout_ready
    from public.profiles p
   where p.id = auth.uid()
      or exists (select 1 from public.products x where x.seller_id = p.id and x.status in ('satista', 'satildi'))
      or exists (select 1 from public.conversations c
                  where (c.buyer_id = p.id and c.seller_id = auth.uid())
                     or (c.seller_id = p.id and c.buyer_id = auth.uid()))
      or exists (select 1 from public.reviews r where r.reviewer_id = p.id or r.seller_id = p.id)
      or exists (select 1 from public.follows f where f.seller_id = p.id and f.follower_id = auth.uid());
grant select on public.public_profiles to anon, authenticated;

create index if not exists reviews_reviewer_idx on public.reviews (reviewer_id, created_at desc);
create index if not exists conversations_seller_buyer_idx on public.conversations (seller_id, buyer_id);


-- ---------------------------------------------------------------------
-- 4) YORUM: ürün başına tek yorum + günlük sınır (puan şişirme)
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
  end if;
  new.seller_id := o.seller_id;
  new.product_id := o.product_id;
  new.product_title := coalesce((select title from public.products where id = o.product_id),
                                (select product_title from public.conversations where id = o.conversation_id));
  new.comment := nullif(trim(regexp_replace(coalesce(new.comment, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')), '');
  new.created_at := now();
  return new;
end $$;

do $$
begin
  if exists (select 1 from public.reviews where product_id is not null group by reviewer_id, product_id having count(*) > 1) then
    raise notice 'Aynı ürünü birden çok kez puanlayan alıcı var; tekil dizin oluşturulmadı (tetikleyici yeni kayıtları yine de engeller).';
  else
    create unique index if not exists reviews_one_per_product_uniq on public.reviews (reviewer_id, product_id)
      where product_id is not null;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- 5) E-POSTA BİLDİRİMİ: mesaj metni taşınmaz
--    (e-posta Femoria imzasıyla gider; kullanıcı yazdığı metin oltalama / bağlantı enjeksiyonu için kullanılabilirdi;
--     ayrıca özel yazışma e-posta kanalına çıkmasın)
-- ---------------------------------------------------------------------
create or replace function public.messages_notify()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.conversations%rowtype; v_to uuid; v_name text;
begin
  if new.sender_id is null or new.kind not in ('metin', 'hazir', 'ses') then return new; end if;
  select * into c from public.conversations where id = new.conversation_id;
  if not found then return new; end if;
  v_to := case when new.sender_id = c.buyer_id then c.seller_id else c.buyer_id end;
  if exists (select 1 from public.notifications where user_id = v_to and kind = 'mesaj'
               and link = '/sohbet/' || c.id and created_at > now() - interval '30 minutes') then
    return new;
  end if;
  select coalesce(left(full_name, 40), 'Bir komşunuz') into v_name from public.profiles where id = new.sender_id;
  perform public.notify(v_to, 'mesaj', format('%s size yazdı', v_name),
    format('"%s" hakkında yeni bir mesajınız var. Okumak için Femoria''ya girip sohbeti açın.', left(coalesce(c.product_title, 'ürün'), 80)),
    '/sohbet/' || c.id);
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 6) district_demand: yalnız oturumlu kullanıcı; kişisel bilgi içeren aramalar listelenmez
-- ---------------------------------------------------------------------
create or replace function public.district_demand(p_city text, p_district text, p_days int default 30)
returns table (query text, people int)
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(trim(r.query)) as query, count(distinct coalesce(r.user_id::text, r.id::text))::int as people
    from public.search_requests r
   where r.city = p_city and r.district = p_district
     and r.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90))
     and cardinality(public.message_shield_flags(r.query)) = 0
     and r.query !~* '(https?://|www\.|@)'
   group by 1
   order by 2 desc
   limit 20
$$;
revoke execute on function public.district_demand(text, text, int) from public, anon;
grant  execute on function public.district_demand(text, text, int) to authenticated;
revoke execute on function public.price_suggestion(text, text) from public, anon;
grant  execute on function public.price_suggestion(text, text) to authenticated;


-- ---------------------------------------------------------------------
-- 7) STORAGE: herkese açık kovalarda LIST kapatıldı + avatar temizliği
--    Herkese açık kovadaki dosyalar adresle (getPublicUrl) RLS'siz okunur; select politikası yalnız LIST/indirme
--    API'sini açıyordu ve her kullanıcının klasör adını (kullanıcı kimliğini) sayıyordu.
-- ---------------------------------------------------------------------
drop policy if exists "fotoğraf: herkes okur" on storage.objects;
drop policy if exists "fotoğraf: kendi klasörünü okur" on storage.objects;
create policy "fotoğraf: kendi klasörünü okur" on storage.objects for select to authenticated
  using (bucket_id in ('product-photos', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.storage_cleanup_candidates()
returns table (bucket text, path text, product_id uuid, reason text)
language sql stable security definer set search_path = public, storage, pg_temp as $$
  select 'product-photos', o.name, null::uuid, 'sahipsiz_fotograf'
    from storage.objects o
   where o.bucket_id = 'product-photos'
     and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.products p where o.name = any (p.photos))
  union all
  select 'voice-messages', o.name, null::uuid, 'sohbeti_silinmis_ses'
    from storage.objects o
   where o.bucket_id = 'voice-messages'
     and o.created_at < now() - interval '1 day'
     and not exists (
       select 1 from public.conversations c where c.id::text = split_part(o.name, '/', 1)
     )
  union all
  -- Profilinde artık kullanılmayan (eski) ya da hesabı silinmiş kullanıcıya ait avatar dosyaları
  select 'avatars', o.name, null::uuid, 'sahipsiz_avatar'
    from storage.objects o
   where o.bucket_id = 'avatars'
     and o.created_at < now() - interval '2 days'
     and not exists (
       select 1 from public.profiles p
        where p.id::text = split_part(o.name, '/', 1)
          and p.avatar_url is not null
          and right(p.avatar_url, length(o.name)) = o.name
     )
$$;
revoke execute on function public.storage_cleanup_candidates() from public, anon, authenticated;
grant  execute on function public.storage_cleanup_candidates() to service_role;


-- ---------------------------------------------------------------------
-- 8) HESAP SİLME (KVKK): serbest metin içeren kayıtlar da silinir
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth, storage, pg_temp as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Giriş yapmanız gerekiyor';
  end if;
  if exists (
    select 1 from public.orders o
     where (o.buyer_id = uid or o.seller_id = uid)
       and ((o.payment_status = 'odendi' and o.payout_status in ('bekliyor', 'isleniyor'))
            or o.dispute_status = 'acik'
            or (o.payment_status = 'bekliyor' and o.created_at > now() - interval '2 hours'))
  ) then
    raise exception 'Devam eden ödemeli siparişleriniz var. Siparişler tamamlanınca ya da iptal edilince hesabınızı silebilirsiniz.';
  end if;
  -- Hesaba bağlı serbest metin kayıtları (FK "set null" olduğundan kendiliğinden silinmezdi)
  delete from public.search_requests where user_id = uid;
  delete from public.assistant_feedback where user_id = uid;
  delete from public.events where user_id = uid;
  -- Dosya nesneleri Storage API ile silinmelidir (istemci önce kendi klasörünü temizler).
  delete from auth.users where id = uid;  -- profil ve bağlı veriler cascade ile silinir
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;


-- ---------------------------------------------------------------------
-- 9) FAVORİ / TAKİP / ENGEL: hız + toplam sınırı; kendi ürününü beğenerek sayaç şişirme
-- ---------------------------------------------------------------------
create or replace function public.favorites_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_end_user() then
    if (select count(*) from public.favorites where user_id = new.user_id and created_at > now() - interval '1 minute') >= 40 then
      raise exception 'Çok hızlı işlem yapıyorsunuz. Biraz bekleyin.';
    end if;
    if (select count(*) from public.favorites where user_id = new.user_id) >= 2000 then
      raise exception 'Favori sınırına ulaştınız.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists favorites_a_guard on public.favorites;
create trigger favorites_a_guard before insert on public.favorites
  for each row execute function public.favorites_guard();

create or replace function public.follows_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_end_user() then
    if (select count(*) from public.follows where follower_id = new.follower_id and created_at > now() - interval '1 minute') >= 40 then
      raise exception 'Çok hızlı işlem yapıyorsunuz. Biraz bekleyin.';
    end if;
    if (select count(*) from public.follows where follower_id = new.follower_id) >= 1000 then
      raise exception 'Takip sınırına ulaştınız.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists follows_a_guard on public.follows;
create trigger follows_a_guard before insert on public.follows
  for each row execute function public.follows_guard();

create or replace function public.blocks_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_end_user() and (select count(*) from public.blocks where blocker_id = new.blocker_id) >= 1000 then
    raise exception 'Engel sınırına ulaştınız.';
  end if;
  return new;
end $$;
drop trigger if exists blocks_a_guard on public.blocks;
create trigger blocks_a_guard before insert on public.blocks
  for each row execute function public.blocks_guard();

-- Satıcı kendi ürününü favorilese sayaç artmaz (sıralama şişirme); silme de simetrik olsun
create or replace function public.favorites_count_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.products where id = new.product_id and seller_id = new.user_id) then
      perform public.bump_counter(new.product_id, 'favorite_count', 1);
    end if;
  else
    if not exists (select 1 from public.products where id = old.product_id and seller_id = old.user_id) then
      perform public.bump_counter(old.product_id, 'favorite_count', -1);
    end if;
  end if;
  return null;
end $$;


-- ---------------------------------------------------------------------
-- 10) İŞLEV SERTLEŞTİRME
-- ---------------------------------------------------------------------
-- 2. migration'daki kilit / hız sınırı işlevlerinde search_path'e pg_temp eklenmemişti
alter function public.claim_order_payout(uuid)          set search_path = public, pg_temp;
alter function public.release_order_payout(uuid)        set search_path = public, pg_temp;
alter function public.release_stale_payout_claims()     set search_path = public, pg_temp;
alter function public.rate_hit(text, text, int, int)    set search_path = public, pg_temp;
alter function public.purge_rate_hits()                 set search_path = public, pg_temp;

-- Yeni tetikleyici işlevleri doğrudan çağrılamaz
revoke execute on function public.favorites_guard()  from public, anon, authenticated;
revoke execute on function public.follows_guard()    from public, anon, authenticated;
revoke execute on function public.blocks_guard()     from public, anon, authenticated;
revoke execute on function public.favorites_count_trg() from public, anon, authenticated;
revoke execute on function public.messages_notify()  from public, anon, authenticated;
revoke execute on function public.reviews_fill()     from public, anon, authenticated;
revoke execute on function public.products_guard()   from public, anon, authenticated;
revoke execute on function public.profiles_sanitize() from public, anon, authenticated;
