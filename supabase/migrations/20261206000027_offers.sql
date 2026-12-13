-- =====================================================================
-- Femoria — ÖZEL SİPARİŞ / TEKLİF AKIŞI (2026-12)
--   Alıcı sohbette "şu renkte, şu ölçüde yapar mısınız?" diye yazar; satıcı sohbet içinde bir TEKLİF hazırlar
--   (ne yapılacak, fiyat, hazırlanma süresi, kargo, geçerlilik). Alıcı kabul edip ödemeye geçer.
--
--   NOT: public.offers zaten var (alıcının fiyat PAZARLIĞI, 20261114000015). Bu özellik ondan ayrı olduğu için
--   tablo adı public.custom_offers'tır; ikisi karışmaz.
--
--   • Yazma yalnız security definer RPC'lerden: create_offer, withdraw_offer, reject_offer.
--     Doğrudan INSERT/UPDATE/DELETE yetkisi yok; okuma yalnız sohbetin iki tarafına (RLS).
--   • Ödeme: odeme Edge Function'ı (mode "offer_checkout") fiyatı/kargoyu BU tablodan okur; istemciye güvenmez.
--     claim_custom_offer / release_custom_offer / complete_custom_offer yalnız service_role'dedir.
--   • Süre dolumu sunucu saatiyle (now()) denetlenir; "bekliyor" kalan eski satırlar da okunurken/ödemede
--     "suresi_doldu" sayılır, yeni teklif açılırken kalıcı olarak işaretlenir.
--   • Stok: teklifle satın alma ürünün stoğunu AZALTMAZ (kişiye özel üretim; ilan satışta kalır).
--   Tekrar tekrar çalıştırılabilir.
-- =====================================================================

create table if not exists public.custom_offers (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  product_id      uuid references public.products (id) on delete set null,
  seller_id       uuid not null references public.profiles (id) on delete cascade,
  buyer_id        uuid not null references public.profiles (id) on delete cascade,
  title           text not null check (char_length(title) between 3 and 80),
  description     text check (char_length(description) <= 600),
  price           numeric(10, 2) not null check (price between 1 and 9999999),
  shipping_mode   text not null default 'dahil' check (shipping_mode in ('dahil', 'alici', 'elden')),
  shipping_fee    numeric(10, 2) not null default 0 check (shipping_fee between 0 and 9999),
  ready_days      int not null check (ready_days between 1 and 60),
  expires_at      timestamptz not null,
  status          text not null default 'bekliyor'
                  check (status in ('bekliyor', 'kabul', 'satin_alindi', 'suresi_doldu', 'geri_cekildi', 'reddedildi')),
  hold_until      timestamptz,          -- 'kabul' = alıcı ödemeye geçti; bu süre dolana kadar teklif kilitli
  accepted_at     timestamptz,
  purchased_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (seller_id <> buyer_id),
  check ((shipping_mode = 'alici' and shipping_fee > 0) or (shipping_mode <> 'alici' and shipping_fee = 0))
);
-- Aynı sohbette aynı anda tek açık teklif
create unique index if not exists custom_offers_one_open on public.custom_offers (conversation_id)
  where status in ('bekliyor', 'kabul');
create index if not exists custom_offers_conv_idx   on public.custom_offers (conversation_id, created_at desc);
create index if not exists custom_offers_seller_idx on public.custom_offers (seller_id, created_at desc);
create index if not exists custom_offers_buyer_idx  on public.custom_offers (buyer_id, created_at desc);

alter table public.custom_offers enable row level security;
drop policy if exists "özel teklif: taraflar görür" on public.custom_offers;
create policy "özel teklif: taraflar görür" on public.custom_offers for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()));
revoke all on public.custom_offers from anon, authenticated;
grant select on public.custom_offers to authenticated;
grant all on public.custom_offers to service_role;

-- Sohbet mesajı teklif kartına bağlanır (kind = 'sistem'; yalnız RPC yazar, istemci INSERT yetkisi bu sütunda yok)
alter table public.messages add column if not exists custom_offer_id uuid references public.custom_offers (id) on delete set null;
create index if not exists messages_custom_offer_idx on public.messages (custom_offer_id) where custom_offer_id is not null;

-- Sipariş: hangi özel teklifle verildi + kartta gösterilecek ad
alter table public.orders add column if not exists custom_offer_id uuid references public.custom_offers (id) on delete set null;
alter table public.orders add column if not exists item_title text check (char_length(item_title) <= 120);
create index if not exists orders_custom_offer_idx on public.orders (custom_offer_id) where custom_offer_id is not null;

-- Bildirimlerde özel siparişin kendi adı görünsün
create or replace function public.order_title(o public.orders)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(o.item_title,
                  (select title from public.products where id = o.product_id),
                  (select product_title from public.conversations where id = o.conversation_id), 'Ürün');
$$;
revoke execute on function public.order_title(public.orders) from public, anon, authenticated;

-- Güncel durum (sunucu saatiyle): süresi dolan "bekliyor", süresi dolan ödeme kilidi
create or replace function public.custom_offer_state(o public.custom_offers)
returns text language sql stable set search_path = public, pg_temp as $$
  select case
    when o.status = 'bekliyor' and o.expires_at <= now() then 'suresi_doldu'
    when o.status = 'kabul' and coalesce(o.hold_until, now()) <= now()
         then case when o.expires_at <= now() then 'suresi_doldu' else 'bekliyor' end
    else o.status end
$$;
revoke execute on function public.custom_offer_state(public.custom_offers) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Satıcı: teklif hazırla
-- ---------------------------------------------------------------------
create or replace function public.create_offer(
  p_conversation_id uuid, p_title text, p_description text, p_price numeric,
  p_shipping_mode text, p_shipping_fee numeric, p_ready_days int, p_valid_days int)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  c       public.conversations%rowtype;
  p       public.products%rowtype;
  v_title text := left(trim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), 200);
  v_desc  text := nullif(left(trim(regexp_replace(coalesce(p_description, ''), '[\t ]+', ' ', 'g')), 2000), '');
  v_fee   numeric(10, 2);
  v_id    uuid;
  v_name  text;
  v_exp   timestamptz;
begin
  if v_uid is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;

  select * into c from public.conversations where id = p_conversation_id for update; -- aynı sohbette eşzamanlı oluşturmayı sıraya sokar
  if not found or c.seller_id <> v_uid then raise exception 'Bu sohbette teklif hazırlayamazsınız'; end if;
  select * into p from public.products where id = c.product_id;
  if not found or p.seller_id <> v_uid then raise exception 'Teklif yalnızca kendi ürününüzün sohbetinde hazırlanır'; end if;
  if p.status in ('taslak', 'kaldirildi') then raise exception 'Bu ürün satışta değil'; end if;
  if public.is_blocked_between(v_uid, c.buyer_id) then raise exception 'Bu kişiye teklif gönderemezsiniz'; end if;
  if not coalesce((select payout_ready from public.profiles where id = v_uid), false) then
    raise exception 'Teklif hazırlamak için önce ödeme hesabınızı tanımlayın';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 80 then raise exception 'Ne yapılacağını 3-80 karakterle yazın'; end if;
  if v_desc is not null and char_length(v_desc) > 600 then raise exception 'Açıklama en çok 600 karakter olabilir'; end if;
  if public.message_shield_flags(v_title || ' ' || coalesce(v_desc, '')) && array['iban', 'telefon']
     or (v_title || ' ' || coalesce(v_desc, '')) ~* '(iban|havale|eft)' then
    raise exception 'Teklif metnine telefon ya da IBAN yazmayın; ödeme Femoria üzerinden yapılır';
  end if;
  if p_price is null or p_price < 1 or p_price > 9999999 then raise exception 'Fiyat 1 ile 9.999.999 TL arasında olmalı'; end if;
  if p_shipping_mode not in ('dahil', 'alici', 'elden') then raise exception 'Kargo seçeneğini seçin'; end if;
  v_fee := case when p_shipping_mode = 'alici' then round(coalesce(p_shipping_fee, 0), 2) else 0 end;
  if p_shipping_mode = 'alici' and (v_fee <= 0 or v_fee > 9999) then raise exception 'Kargo tutarı 1 ile 9.999 TL arasında olmalı'; end if;
  if p_ready_days is null or p_ready_days < 1 or p_ready_days > 60 then raise exception 'Hazırlık süresi 1 ile 60 gün arasında olmalı'; end if;
  if p_valid_days is null or p_valid_days < 1 or p_valid_days > 14 then raise exception 'Teklif en az 1, en çok 14 gün geçerli olabilir'; end if;

  if (select count(*) from public.custom_offers where seller_id = v_uid and created_at > now() - interval '1 hour') >= 10
     or (select count(*) from public.custom_offers where seller_id = v_uid and created_at > now() - interval '1 day') >= 40 then
    raise exception 'Çok sayıda teklif hazırladınız. Bir süre sonra tekrar deneyin.';
  end if;

  -- Süresi dolmuş eski teklifler kalıcı olarak işaretlenir (tek açık teklif kuralı onları tutmasın)
  update public.custom_offers set status = 'suresi_doldu', hold_until = null, updated_at = now()
   where conversation_id = c.id and expires_at <= now()
     and (status = 'bekliyor' or (status = 'kabul' and coalesce(hold_until, now()) <= now()));
  if exists (select 1 from public.custom_offers where conversation_id = c.id and status in ('bekliyor', 'kabul')) then
    raise exception 'Bu sohbette zaten açık bir teklif var. Yenisini hazırlamak için önce onu geri çekin.';
  end if;

  v_exp := now() + make_interval(days => p_valid_days);
  insert into public.custom_offers (conversation_id, product_id, seller_id, buyer_id, title, description, price,
                                    shipping_mode, shipping_fee, ready_days, expires_at)
  values (c.id, c.product_id, v_uid, c.buyer_id, v_title, v_desc, round(p_price, 2), p_shipping_mode, v_fee, p_ready_days, v_exp)
  returning id into v_id;

  insert into public.messages (conversation_id, sender_id, kind, body, custom_offer_id)
  values (c.id, null, 'sistem', 'Özel sipariş teklifi', v_id);
  update public.conversations set last_message_at = now() where id = c.id;

  select coalesce(left(full_name, 40), 'Satıcı') into v_name from public.profiles where id = v_uid;
  perform public.notify(c.buyer_id, 'ozel_teklif', format('%s size özel sipariş teklifi hazırladı', v_name),
    format('"%s" için %s TL tutarında bir teklif var. Teklif %s tarihine kadar geçerli.', left(v_title, 80),
      to_char(round(p_price, 2) + v_fee, 'FM999999990.##'), to_char(v_exp at time zone 'Europe/Istanbul', 'DD.MM.YYYY')),
    '/sohbet/' || c.id);
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Satıcı: teklifi geri çek (alıcı ödemeye geçmeden)
-- ---------------------------------------------------------------------
create or replace function public.withdraw_offer(p_offer_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.custom_offers%rowtype; s text;
begin
  if auth.uid() is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;
  select * into o from public.custom_offers where id = p_offer_id for update;
  if not found or o.seller_id <> auth.uid() then raise exception 'Teklif bulunamadı'; end if;
  s := public.custom_offer_state(o);
  if s = 'kabul' then raise exception 'Alıcı şu anda ödeme sayfasında; birkaç dakika sonra tekrar deneyin'; end if;
  if s <> 'bekliyor' then raise exception 'Bu teklif artık geri çekilemez'; end if;
  update public.custom_offers set status = 'geri_cekildi', hold_until = null, updated_at = now() where id = o.id;
  perform public.post_system_note(o.conversation_id, 'Satıcı teklifi geri çekti.');
  return 'geri_cekildi';
end $$;

-- ---------------------------------------------------------------------
-- Alıcı: teklifi reddet
-- ---------------------------------------------------------------------
create or replace function public.reject_offer(p_offer_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.custom_offers%rowtype; s text;
begin
  if auth.uid() is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;
  select * into o from public.custom_offers where id = p_offer_id for update;
  if not found or o.buyer_id <> auth.uid() then raise exception 'Teklif bulunamadı'; end if;
  s := public.custom_offer_state(o);
  if s = 'kabul' then raise exception 'Bu teklif için ödeme başlatıldı; birkaç dakika sonra tekrar deneyin'; end if;
  if s <> 'bekliyor' then raise exception 'Bu teklif artık reddedilemez'; end if;
  update public.custom_offers set status = 'reddedildi', hold_until = null, updated_at = now() where id = o.id;
  perform public.post_system_note(o.conversation_id, 'Alıcı teklifi kabul etmedi.');
  perform public.notify(o.seller_id, 'ozel_teklif', 'Özel sipariş teklifiniz kabul edilmedi',
    format('"%s" teklifi alıcı tarafından kabul edilmedi. İsterseniz sohbetten yeni bir teklif hazırlayabilirsiniz.', left(o.title, 80)),
    '/sohbet/' || o.conversation_id);
  return 'reddedildi';
end $$;

-- ---------------------------------------------------------------------
-- Sohbetin (ya da tek) teklifleri; durum sunucu saatine göre hesaplanır. Yalnız sohbetin iki tarafı.
-- ---------------------------------------------------------------------
create or replace function public.list_custom_offers(p_conversation_id uuid default null, p_offer_id uuid default null)
returns table (
  id uuid, conversation_id uuid, product_id uuid, seller_id uuid, buyer_id uuid, title text, description text,
  price numeric, shipping_mode text, shipping_fee numeric, ready_days int, expires_at timestamptz,
  status text, seconds_left int, order_id uuid, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select o.id, o.conversation_id, o.product_id, o.seller_id, o.buyer_id, o.title, o.description,
         o.price, o.shipping_mode, o.shipping_fee, o.ready_days, o.expires_at,
         public.custom_offer_state(o),
         greatest(0, floor(extract(epoch from (o.expires_at - now()))))::int,
         (select ord.id from public.orders ord where ord.custom_offer_id = o.id and ord.payment_status in ('odendi', 'iade')
           order by ord.created_at desc limit 1),
         o.created_at
    from public.custom_offers o
   where auth.uid() in (o.buyer_id, o.seller_id)
     and (p_conversation_id is null or o.conversation_id = p_conversation_id)
     and (p_offer_id is null or o.id = p_offer_id)
     and (p_conversation_id is not null or p_offer_id is not null)
   order by o.created_at desc
   limit 50
$$;

-- ---------------------------------------------------------------------
-- Ödeme akışı (yalnız service_role: odeme / odeme-sonuc Edge Function'ları)
-- ---------------------------------------------------------------------
-- Teklifi ödeme için kilitler (45 dk). Hata iletileri "TEKLIF:" ile başlar; işlev bunları kullanıcıya gösterir.
create or replace function public.claim_custom_offer(p_offer_id uuid, p_buyer uuid)
returns public.custom_offers language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.custom_offers%rowtype; s text; first_time boolean;
begin
  select * into o from public.custom_offers where id = p_offer_id for update;
  if not found or o.buyer_id <> p_buyer then raise exception 'TEKLIF: Teklif bulunamadı'; end if;
  s := public.custom_offer_state(o);
  if s = 'satin_alindi' or exists (select 1 from public.orders where custom_offer_id = o.id and payment_status = 'odendi') then
    raise exception 'TEKLIF: Bu teklif zaten satın alınmış'; end if;
  if s = 'geri_cekildi' then raise exception 'TEKLIF: Satıcı bu teklifi geri çekti'; end if;
  if s = 'reddedildi' then raise exception 'TEKLIF: Bu teklifi daha önce kabul etmediniz'; end if;
  if s = 'suresi_doldu' then raise exception 'TEKLIF: Teklifin süresi doldu. Satıcıdan yeni bir teklif isteyebilirsiniz'; end if;
  if s = 'kabul' then raise exception 'TEKLIF: Bu teklif için ödeme zaten başlatılmış. Birkaç dakika sonra tekrar deneyin'; end if;
  first_time := o.accepted_at is null;
  update public.custom_offers
     set status = 'kabul', hold_until = now() + interval '45 minutes', accepted_at = coalesce(accepted_at, now()), updated_at = now()
   where id = o.id returning * into o;
  if first_time then
    perform public.notify(o.seller_id, 'ozel_teklif', 'Teklifinizi kabul etti',
      format('Alıcı "%s" teklifinizi kabul etti ve ödemeye geçti. Ödeme tamamlanınca size ayrıca haber vereceğiz.', left(o.title, 80)),
      '/sohbet/' || o.conversation_id);
  end if;
  return o;
end $$;

-- Ödeme olmadı / yarım kaldı: teklif yeniden "bekliyor" (süresi dolmadıysa) olur; kilitli kalmaz
create or replace function public.release_custom_offer(p_offer_id uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.custom_offers o
     set status = case when o.expires_at <= now() then 'suresi_doldu' else 'bekliyor' end, hold_until = null, updated_at = now()
   where o.id = p_offer_id and o.status = 'kabul'
     and not exists (select 1 from public.orders x where x.custom_offer_id = o.id and x.payment_status = 'odendi')
$$;

-- Ödeme başarılı: teklif satın alındı (tekrar çağrılması güvenli)
create or replace function public.complete_custom_offer(p_offer_id uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.custom_offers
     set status = 'satin_alindi', purchased_at = coalesce(purchased_at, now()), hold_until = null, updated_at = now()
   where id = p_offer_id and status in ('bekliyor', 'kabul')
$$;

-- ---------------------------------------------------------------------
-- İzinler
-- ---------------------------------------------------------------------
revoke execute on function public.create_offer(uuid, text, text, numeric, text, numeric, int, int) from public, anon;
revoke execute on function public.withdraw_offer(uuid) from public, anon;
revoke execute on function public.reject_offer(uuid) from public, anon;
revoke execute on function public.list_custom_offers(uuid, uuid) from public, anon;
grant  execute on function public.create_offer(uuid, text, text, numeric, text, numeric, int, int) to authenticated;
grant  execute on function public.withdraw_offer(uuid) to authenticated;
grant  execute on function public.reject_offer(uuid) to authenticated;
grant  execute on function public.list_custom_offers(uuid, uuid) to authenticated;

revoke execute on function public.claim_custom_offer(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.release_custom_offer(uuid) from public, anon, authenticated;
revoke execute on function public.complete_custom_offer(uuid) from public, anon, authenticated;
grant  execute on function public.claim_custom_offer(uuid, uuid) to service_role;
grant  execute on function public.release_custom_offer(uuid) to service_role;
grant  execute on function public.complete_custom_offer(uuid) to service_role;

-- Canlı güncelleme (teklif durumu sohbette anında değişsin)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.custom_offers;
  end if;
exception when duplicate_object then null;
end $$;
