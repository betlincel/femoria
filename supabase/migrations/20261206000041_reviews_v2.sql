-- =====================================================================
-- Femoria — Satın alma sonrası deneyim: Yorumlar v2
--   1) reviews: fotoğraflar (en çok 3), satıcı yanıtı (300 karakter), yanıt zamanı
--   2) Storage: 'review-photos' kovası (herkes okur; yalnız teslim almış alıcı kendi klasörüne yükler)
--   3) reviews_fill: eski doğrulamalar korunur (yalnız KENDİ teslim edilmiş siparişi, ürün başına tek yorum,
--      günlük sınır) + fotoğraf yolu doğrulaması + metinde telefon / bağlantı / küfür maskeleme
--   4) reply_review(): yalnız o yorumun satıcısı, bir kez, 300 karakter; yorum sahibine bildirim
--   5) Puan dağılımı: review_rating_dist(satıcı | ürün)
--   6) Değerlendirme isteği bildirimi: orders.review_prompted_at + remind_review_prompts() (sipariş başına EN FAZLA BİR)
--      ve notification_category(): yeni türler (degerlendirme_istegi, yorum_yaniti) 'siparis' kategorisinde
-- Tekrar çalıştırılabilir (idempotent). Eski migration'lara dokunmaz.
-- NOT: notification_category() ve reviews_fill() burada TAM yeniden tanımlanır; 41'den sonra bu işlevleri
--      değiştiren bir migration eklenirse bu sürümü temel almalıdır.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Sütunlar
-- ---------------------------------------------------------------------
alter table public.reviews add column if not exists photos            text[] not null default '{}';
alter table public.reviews add column if not exists seller_reply      text;
alter table public.reviews add column if not exists seller_replied_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_photos_max3' and conrelid = 'public.reviews'::regclass) then
    alter table public.reviews add constraint reviews_photos_max3 check (coalesce(cardinality(photos), 0) <= 3);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reviews_seller_reply_len' and conrelid = 'public.reviews'::regclass) then
    alter table public.reviews add constraint reviews_seller_reply_len check (seller_reply is null or char_length(seller_reply) between 1 and 300);
  end if;
end $$;

-- Değerlendirme isteği en fazla bir kez gönderilir
alter table public.orders add column if not exists review_prompted_at timestamptz;
create index if not exists orders_review_prompt_idx on public.orders (delivered_at)
  where status = 'teslim_edildi' and review_prompted_at is null;

-- İstemci yalnız kendi alanlarını yazar: fotoğraflar eklenir; seller_reply / seller_replied_at yalnız reply_review() ile
grant insert (photos) on public.reviews to authenticated;
revoke update on public.reviews from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) Storage: review-photos (herkese açık okuma; yazma yalnız yazarın klasörüne)
--    Yol: <kullanıcı_id>/<sipariş_id>/<dosya>.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "yorum fotoğrafı: herkes okur" on storage.objects;
create policy "yorum fotoğrafı: herkes okur" on storage.objects for select
  using (bucket_id = 'review-photos');

-- Yükleme: yalnız kendi klasörüne VE en az bir teslim edilmiş siparişi olan alıcı (kovayı dosya barındırmak için kullanamaz)
drop policy if exists "yorum fotoğrafı: alıcı kendi klasörüne yükler" on storage.objects;
create policy "yorum fotoğrafı: alıcı kendi klasörüne yükler" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.orders o where o.buyer_id = (select auth.uid()) and o.status = 'teslim_edildi')
  );

drop policy if exists "yorum fotoğrafı: yazar siler" on storage.objects;
create policy "yorum fotoğrafı: yazar siler" on storage.objects for delete to authenticated
  using (bucket_id = 'review-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- 3) Metin süzgeci: telefon, bağlantı / alan adı, küfür → "***"
--    (istemcideki js/reviews.js maskContact() ile aynı kurallar; asıl güvence burası)
-- ---------------------------------------------------------------------
create or replace function public.mask_contact(p_text text)
returns text language plpgsql immutable set search_path = public, pg_temp as $$
declare t text := p_text;
begin
  if t is null then return null; end if;
  -- Bağlantılar: http(s)://..., www....
  t := regexp_replace(t, '(https?://|www\.)[^\s]+', '***', 'gi');
  -- Alan adı gibi görünenler: ornek.com, firma.com.tr, adi.net/yol
  t := regexp_replace(t, '[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|info|biz|xyz|tk|ru|shop|store|site|online|link|me|io|co|tr)(/[^\s]*)?(?![a-z0-9-])', '***', 'gi');
  -- Telefon: +90 5xx xxx xx xx, 05xx..., 5xx...; ayraçlı ya da bitişik (10-11 hane)
  t := regexp_replace(t, '(\+?\s*90[\s.\-]*)?0?[\s.\-]*\(?5[0-9]{2}\)?[\s.\-]*[0-9]{3}[\s.\-]*[0-9]{2}[\s.\-]*[0-9]{2}', '***', 'g');
  -- Hesap / kart numarası uzunluğunda rakam dizileri (IBAN, kart)
  t := regexp_replace(t, '(tr\s?)?[0-9][0-9\s\-]{12,}[0-9]', '***', 'gi');
  -- Küfür: uzun kökler (ek alabilir) ve kısa kelimeler (yalnız tam kelime; "akşam" gibi sözcükler etkilenmez)
  t := regexp_replace(t, '(^|[^a-zA-ZçğıöşüÇĞİÖŞÜ])(orospu|yarrak|amc[iıİ]k|s[iıİ]kt[iıİ]r|s[iıİ]ke[yr][iıİ]|s[iıİ]k[iıİ]k|ibne|pezevenk|gavat|[sş]erefsiz|kahpe|fahi[sş]e)[a-zA-ZçğıöşüÇĞİÖŞÜ]*', E'\\1***', 'gi');
  t := regexp_replace(t, '(^|[^a-zA-ZçğıöşüÇĞİÖŞÜ])(amk|amq|aq|pi[cç]|g[oö]t)(?![a-zA-ZçğıöşüÇĞİÖŞÜ])', E'\\1***', 'gi');
  return t;
end $$;
revoke execute on function public.mask_contact(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3b) reviews_fill: yalnız KENDİ tamamlanmış siparişi + (eski kurallar) + fotoğraf yolu + maskeleme
-- ---------------------------------------------------------------------
create or replace function public.reviews_fill()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders%rowtype;
  p text;
  n int := 0;
  clean text[] := '{}';
  pat text;
begin
  select * into o from public.orders where id = new.order_id;
  if not found or o.buyer_id <> new.reviewer_id or o.status <> 'teslim_edildi' then
    raise exception 'Yalnızca teslim aldığınız siparişi puanlayabilirsiniz';
  end if;
  if public.is_end_user() and new.reviewer_id is distinct from auth.uid() then
    raise exception 'Yalnızca kendi adınıza yorum yazabilirsiniz';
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
    -- (migration 40, T12) ödemesiz/elden siparişlerde aynı satıcıya 30 günde en çok 5 yorum
    if o.payment_status is distinct from 'odendi' and (select count(*) from public.reviews r
         where r.reviewer_id = new.reviewer_id and r.seller_id = o.seller_id and r.created_at > now() - interval '30 days') >= 5 then
      raise exception 'Aynı satıcıya kısa sürede çok sayıda yorum yazdınız.';
    end if;
  end if;

  -- Fotoğraflar: en çok 3; yalnız bu yazarın bu siparişe ait klasöründen, .jpg
  pat := '^' || new.reviewer_id::text || '/' || new.order_id::text || '/[A-Za-z0-9_.-]{1,80}\.jpg$';
  foreach p in array coalesce(new.photos, '{}') loop
    n := n + 1;
    if n > 3 then raise exception 'En çok 3 fotoğraf ekleyebilirsiniz'; end if;
    if p !~ pat or p ~ '\.\.' then raise exception 'Geçersiz fotoğraf'; end if;
    if not (p = any (clean)) then clean := clean || p; end if;
  end loop;
  new.photos := clean;

  new.seller_id := o.seller_id;
  new.product_id := o.product_id;
  new.product_title := coalesce((select title from public.products where id = o.product_id),
                                (select product_title from public.conversations where id = o.conversation_id));
  new.comment := nullif(trim(regexp_replace(coalesce(new.comment, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g')), '');
  if new.comment is not null then new.comment := nullif(trim(public.mask_contact(new.comment)), ''); end if;
  new.seller_reply := null;          -- yanıt yalnız reply_review() ile
  new.seller_replied_at := null;
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.reviews_fill() from public, anon, authenticated;

drop trigger if exists reviews_fill on public.reviews;
create trigger reviews_fill before insert on public.reviews
  for each row execute function public.reviews_fill();

-- ---------------------------------------------------------------------
-- 4) Satıcı yanıtı: yalnız yorumun satıcısı, yalnız bir kez, 300 karakter; alıcıya bildirim
-- ---------------------------------------------------------------------
create or replace function public.reply_review(p_review_id uuid, p_text text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.reviews%rowtype;
  t text;
  who text;
begin
  if auth.uid() is null then raise exception 'Giriş yapmanız gerekiyor'; end if;
  select * into r from public.reviews where id = p_review_id for update;
  if not found or r.seller_id <> auth.uid() then
    raise exception 'Yalnızca kendi ürünlerinizin yorumlarını yanıtlayabilirsiniz';
  end if;
  if r.seller_reply is not null then raise exception 'Bu yoruma zaten yanıt verdiniz'; end if;
  t := nullif(trim(public.mask_contact(regexp_replace(coalesce(p_text, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'))), '');
  if t is null then raise exception 'Yanıt boş olamaz'; end if;
  if char_length(t) > 300 then raise exception 'Yanıt en çok 300 karakter olabilir'; end if;
  update public.reviews set seller_reply = t, seller_replied_at = now() where id = r.id;
  select coalesce(nullif(full_name, ''), 'Satıcı') into who from public.profiles where id = r.seller_id;
  perform public.notify(r.reviewer_id, 'yorum_yaniti', format('%s yorumunuza yanıt verdi', coalesce(who, 'Satıcı')),
    format('"%s" için yazdığınız yoruma satıcıdan yanıt geldi.', coalesce(r.product_title, 'Ürün')),
    case when r.product_id is not null then '/urun/' || r.product_id::text else '/magaza/' || r.seller_id::text end);
end $$;
revoke execute on function public.reply_review(uuid, text) from public, anon;
grant  execute on function public.reply_review(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5) Puan dağılımı (1..5 → adet). Satıcı ya da ürün verilir; ikisi de yoksa boş.
-- ---------------------------------------------------------------------
create or replace function public.review_rating_dist(p_seller uuid default null, p_product uuid default null)
returns json language sql stable set search_path = public, pg_temp as $$
  select json_build_object(
    '1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2),
    '3', count(*) filter (where rating = 3), '4', count(*) filter (where rating = 4),
    '5', count(*) filter (where rating = 5))
  from public.reviews
  where (p_seller is not null and seller_id = p_seller) or (p_product is not null and product_id = p_product);
$$;
revoke execute on function public.review_rating_dist(uuid, uuid) from public;
grant  execute on function public.review_rating_dist(uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) Bildirim kategorisi + değerlendirme isteği (sipariş başına en fazla BİR)
-- ---------------------------------------------------------------------
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case p_kind
    when 'mesaj' then 'mesaj'
    when 'teklif' then 'teklif'
    when 'ozel_teklif' then 'teklif'
    when 'fiyat_dustu' then 'fiyat'
    when 'oneri' then 'oneri'
    when 'takip_urun' then 'oneri'     -- (migration 37) takip ettiğiniz satıcının yeni ürünü
    when 'hos_geldin' then 'hesap'
    when 'yonetici_sorun' then 'yonetim'
    when 'degerlendirme_istegi' then 'siparis'   -- "Siparişinizi değerlendirir misiniz?" (kullanıcı 'siparis' kategorisini kapatabilir)
    when 'yorum_yaniti' then 'siparis'           -- satıcı yorumuna yanıt verdi
    else 'siparis'            -- yeni_siparis, kargoda, odeme_onaylandi, iptal, sorun, hatırlatmalar, ilan, odeme_hesabi ...
  end
$$;

-- Teslim edilmiş, henüz değerlendirilmemiş, son 14 günde teslim edilmiş siparişlerin alıcısına bir kez sorar.
-- review_prompted_at işaretlendiği için aynı siparişe ikinci bildirim GİTMEZ. Zamanlayıcı (service_role) çağırır.
create or replace function public.remind_review_prompts(p_limit int default 100)
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n int := 0; t text;
begin
  for r in
    select o.id, o.buyer_id, o.product_id, o.conversation_id
      from public.orders o
     where o.status = 'teslim_edildi' and o.review_prompted_at is null
       and coalesce(o.delivered_at, o.confirmed_at) between now() - interval '14 days' and now()
       and not exists (select 1 from public.reviews v where v.order_id = o.id)
     order by coalesce(o.delivered_at, o.confirmed_at)
     limit least(greatest(coalesce(p_limit, 100), 1), 200)
       for update of o skip locked
  loop
    t := coalesce((select title from public.products where id = r.product_id),
                  (select product_title from public.conversations where id = r.conversation_id), 'Ürün');
    perform public.notify(r.buyer_id, 'degerlendirme_istegi', 'Siparişinizi değerlendirir misiniz?',
      format('"%s" siparişiniz tamamlandı. Birkaç saniyede puan verip fotoğraf ekleyebilirsiniz; yorumunuz diğer alıcılara yol gösterir ve üreticiye destek olur.', t),
      '/degerlendir/' || r.id::text);
    update public.orders set review_prompted_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.remind_review_prompts(int) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) Doğrulama (kurulum sonunda uyarı verir, migration'ı durdurmaz)
-- ---------------------------------------------------------------------
do $$
declare bad int;
begin
  if not exists (select 1 from storage.buckets where id = 'review-photos' and public) then
    raise warning 'review-photos kovası oluşturulamadı';
  end if;
  select count(*) into bad from information_schema.columns
   where table_schema = 'public' and table_name = 'reviews' and column_name in ('photos', 'seller_reply', 'seller_replied_at');
  if bad <> 3 then raise warning 'reviews sütunları eksik (%/3)', bad; end if;
  if public.mask_contact('Ara 0532 123 45 67 ya da www.ornek.com') like '%0532%' then
    raise warning 'mask_contact telefonu maskelemedi';
  end if;
end $$;
