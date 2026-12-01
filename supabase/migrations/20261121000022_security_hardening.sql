-- =====================================================================
-- Femoria — güvenlik sağlamlaştırma (veritabanı denetimi sonrası)
--
-- Denetimde yerel test veritabanında saldırıyla KANITLANAN açıklar ve kapatılışı:
--   1) Ürün eklerken sold_count/favorite_count/review_count/published_at istemciden verilebiliyordu
--      (sıralama manipülasyonu)                      → ekleme tetikleyicisi + sütun düzeyinde yetki
--   2) Profil satırı yokken INSERT ile payout_ready/identity_verified/cooperative_name verilebiliyordu
--                                                      → INSERT/UPDATE koruma tetikleyicisi + INSERT yetkisi kaldırıldı
--   3) Ödenmemiş (payment_status='bekliyor') sipariş: satıcı agree_order + mark_order_delivered ile
--      ÖDEMESİZ "teslim_edildi" yapabiliyordu (sold_count/rozet şişirme, itiraz yolunu kapatma)
--                                                      → bu RPC'ler yalnız nakit/elden (payment_status='yok') siparişe
--   4) Ödenmiş siparişi cancel_order RPC'si iade olmadan 'iptal'e çekiyordu (para emanette takılı)
--   5) Sesli mesajı karşı taraf da düzenleyebiliyordu (transcript/body/sender_id/created_at sahteciliği)
--   6) Mesajda created_at/order_id/flags sahteciliği; mesaj, sohbet, ürün, teklif, sipariş kartı,
--      şikayet spam'i için hız sınırı yoktu
--   7) reports.note / events.props / geri bildirim alanları sınırsızdı (depolama şişirme: 50 şikayet = 238 MB)
--   8) is_blocked_between / is_trusted_buyer anon dahil çağrılabiliyordu (kim kimi engelledi sorgusu)
--   9) Ödenmiş siparişi olan kullanıcı hesabını silince sipariş kayıtları (cascade) yok oluyordu
--  10) Tablolarda anon/authenticated için TRUNCATE/REFERENCES/TRIGGER dahil "ALL" yetkisi vardı
--  11) Storage: kullanıcı başına dosya sayısı sınırsız; sesli mesaj dosya adı kimlik doğrulamasız
--
-- Mevcut migration'lar değiştirilmedi. Tekrar tekrar çalıştırılabilir.
-- NOT: Yeni tablo/RPC eklerken artık açıkça "grant" gerekir (varsayılan yetkiler kaldırıldı).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0) Yardımcı: istemciden (JWT'li kullanıcı) mi geliyor?
--    service_role / postgres / auth sistemi (JWT'siz) için kısıtlamalar uygulanmaz.
-- ---------------------------------------------------------------------
create or replace function public.is_end_user()
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(auth.role(), '') = 'authenticated'
$$;


-- ---------------------------------------------------------------------
-- 1) PROFİL: INSERT + UPDATE korumaları, metin temizliği
-- ---------------------------------------------------------------------
create or replace function public.profiles_protect_columns()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if public.is_end_user() then
    if tg_op = 'INSERT' then
      -- Profil normalde auth.users tetikleyicisiyle açılır; elle eklenirse yetki alanları sıfırdır.
      new.phone_verified    := false;
      new.email_verified    := false;
      new.identity_verified := false;
      new.cooperative_name  := null;
      new.payout_ready      := false;
      new.mentor_id         := null;
      new.created_at        := now();
      new.kvkk_accepted_at  := case when new.kvkk_version is not null then now() end;
      new.location_consent_at := case when new.location_consent_at is not null then now() end;
    else
      new.phone_verified    := old.phone_verified;
      new.email_verified    := old.email_verified;
      new.identity_verified := old.identity_verified;
      new.cooperative_name  := old.cooperative_name;
      new.payout_ready      := old.payout_ready;
      new.mentor_id         := old.mentor_id;
      new.created_at        := old.created_at;
      -- Aydınlatma metni onay zamanı sunucu saatiyle yazılır (istemci geriye/ileriye tarih yazamaz).
      if new.kvkk_version is distinct from old.kvkk_version then
        new.kvkk_accepted_at := case when new.kvkk_version is null then null else now() end;
      else
        new.kvkk_accepted_at := old.kvkk_accepted_at;
      end if;
      if new.location_consent_at is distinct from old.location_consent_at then
        new.location_consent_at := case when new.location_consent_at is null then null else now() end;
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before insert or update on public.profiles
  for each row execute function public.profiles_protect_columns();

-- Ad/biyografi/avatar: kontrol karakteri ve uzunluk temizliği (e-posta başlığı enjeksiyonu, depolama şişirme).
-- Hatayla reddetmez, sessizce kısaltır; böylece üyelik (handle_new_user) asla bu yüzden çökmez.
create or replace function public.profiles_sanitize()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.full_name := nullif(left(btrim(regexp_replace(coalesce(new.full_name, ''), '[[:cntrl:]]', ' ', 'g')), 80), '');
  new.bio := nullif(left(regexp_replace(coalesce(new.bio, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]', '', 'g'), 600), '');
  if new.avatar_url is not null and (new.avatar_url !~* '^https://' or length(new.avatar_url) > 500) then
    new.avatar_url := null;
  end if;
  return new;
end $$;

drop trigger if exists profiles_sanitize on public.profiles;
create trigger profiles_sanitize before insert or update on public.profiles
  for each row execute function public.profiles_sanitize();


-- ---------------------------------------------------------------------
-- 2) ÜRÜN: sayaç / yayın tarihi sahteciliği + ekleme hız sınırı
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
  end if;
  return new;
end $$;

-- "products_a_" öneki: products_location tetikleyicisinden ÖNCE çalışsın
drop trigger if exists products_a_guard on public.products;
create trigger products_a_guard before insert or update on public.products
  for each row execute function public.products_guard();


-- ---------------------------------------------------------------------
-- 3) MESAJ: sahtecilik koruması, hız sınırı, sesli mesaj düzenleme kısıtı
-- ---------------------------------------------------------------------
create index if not exists messages_sender_created_idx on public.messages (sender_id, created_at desc)
  where sender_id is not null;

create or replace function public.messages_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if public.is_end_user() and new.kind in ('metin', 'hazir', 'ses') then
    new.created_at := now();
    new.order_id   := null;       -- sipariş kartı mesajını yalnız propose_order yazar
    new.flags      := '{}';       -- 'metin'/'hazir' için kalkan tetikleyicisi yeniden hesaplar
    new.transcript := null;       -- yazıya çeviri sonradan tek sefer eklenir
    if new.kind = 'ses' then
      if new.audio_path is null or new.audio_path not like new.conversation_id::text || '/%' or length(new.audio_path) > 300 then
        raise exception 'Geçersiz ses dosyası yolu';
      end if;
    else
      new.audio_path := null;
    end if;
    select count(*) into n from public.messages
     where sender_id = new.sender_id and kind in ('metin', 'hazir', 'ses') and created_at > now() - interval '1 minute';
    if n >= 20 then
      raise exception 'Çok hızlı mesaj gönderiyorsunuz. Biraz bekleyin.';
    end if;
    select count(*) into n from public.messages
     where sender_id = new.sender_id and kind in ('metin', 'hazir', 'ses') and created_at > now() - interval '1 hour';
    if n >= 300 then
      raise exception 'Saatlik mesaj sınırına ulaştınız. Daha sonra tekrar deneyin.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists messages_a_guard on public.messages;
create trigger messages_a_guard before insert on public.messages
  for each row execute function public.messages_guard();

-- Güncelleme: yalnız transcript, yalnız bir kez (başkasının sesli mesajı yeniden yazılamaz).
create or replace function public.messages_guard_update()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if public.is_end_user() then
    new.conversation_id := old.conversation_id;
    new.sender_id  := old.sender_id;
    new.kind       := old.kind;
    new.body       := old.body;
    new.audio_path := old.audio_path;
    new.order_id   := old.order_id;
    new.flags      := old.flags;
    new.created_at := old.created_at;
    if old.transcript is not null then
      new.transcript := old.transcript;
    else
      new.transcript := left(new.transcript, 2000);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists messages_a_guard_upd on public.messages;
create trigger messages_a_guard_upd before update on public.messages
  for each row execute function public.messages_guard_update();


-- ---------------------------------------------------------------------
-- 4) SOHBET başlatma hız sınırı
-- ---------------------------------------------------------------------
create index if not exists conversations_buyer_created_idx on public.conversations (buyer_id, created_at desc);

create or replace function public.conversations_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_end_user()
     and (select count(*) from public.conversations
           where buyer_id = new.buyer_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Çok fazla yeni sohbet başlattınız. Bir süre sonra tekrar deneyin.';
  end if;
  return new;
end $$;

drop trigger if exists conversations_a_guard on public.conversations;
create trigger conversations_a_guard before insert on public.conversations
  for each row execute function public.conversations_guard();


-- ---------------------------------------------------------------------
-- 5) ŞİKAYET / ÖLÇÜM / GERİ BİLDİRİM: boyut sınırı + hız sınırı
-- ---------------------------------------------------------------------
create or replace function public.reports_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.reason := left(coalesce(nullif(btrim(new.reason), ''), 'Rahatsız oldum'), 100);
  new.note   := nullif(left(new.note, 1000), '');
  if public.is_end_user() then
    new.created_at := now();
    if new.reporter_id = new.reported_id then
      raise exception 'Kendinizi şikayet edemezsiniz';
    end if;
    if new.conversation_id is not null and not exists (
         select 1 from public.conversations c
          where c.id = new.conversation_id and auth.uid() in (c.buyer_id, c.seller_id)) then
      raise exception 'Geçersiz sohbet';
    end if;
    if (select count(*) from public.reports
         where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'Günlük şikayet sınırına ulaştınız.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists reports_a_guard on public.reports;
create trigger reports_a_guard before insert on public.reports
  for each row execute function public.reports_guard();
create index if not exists reports_reporter_created_idx on public.reports (reporter_id, created_at desc);

create or replace function public.events_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.session_id := left(new.session_id, 64);
  if octet_length(new.props::text) > 4000 then
    new.props := jsonb_build_object('truncated', true);
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists events_a_guard on public.events;
create trigger events_a_guard before insert on public.events
  for each row execute function public.events_guard();

create index if not exists search_requests_user_created_idx on public.search_requests (user_id, created_at desc)
  where user_id is not null;
create or replace function public.search_requests_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.city := left(new.city, 80); new.district := left(new.district, 80); new.neighborhood := left(new.neighborhood, 80);
  new.created_at := now();
  if new.user_id is not null and public.is_end_user()
     and (select count(*) from public.search_requests
           where user_id = new.user_id and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Çok fazla arama kaydı';
  end if;
  return new;
end $$;
drop trigger if exists search_requests_a_guard on public.search_requests;
create trigger search_requests_a_guard before insert on public.search_requests
  for each row execute function public.search_requests_guard();

create index if not exists assistant_feedback_user_created_idx on public.assistant_feedback (user_id, created_at desc)
  where user_id is not null;
create or replace function public.assistant_feedback_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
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
drop trigger if exists assistant_feedback_a_guard on public.assistant_feedback;
create trigger assistant_feedback_a_guard before insert on public.assistant_feedback
  for each row execute function public.assistant_feedback_guard();

-- Yorum zamanı sunucudan (öne/geriye tarih yazılamaz)
create or replace function public.reviews_fill()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = new.order_id;
  if not found or o.buyer_id <> new.reviewer_id or o.status <> 'teslim_edildi' then
    raise exception 'Yalnızca teslim aldığınız siparişi puanlayabilirsiniz';
  end if;
  new.seller_id := o.seller_id;
  new.product_title := coalesce((select title from public.products where id = o.product_id),
                                (select product_title from public.conversations where id = o.conversation_id));
  new.comment := nullif(trim(new.comment), '');
  new.created_at := now();
  return new;
end $$;


-- ---------------------------------------------------------------------
-- 6) SİPARİŞ DURUM MAKİNESİ: online ödemeli siparişler yalnız Edge Function (service_role) ile ilerler
-- ---------------------------------------------------------------------
create or replace function public.agree_order(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or auth.uid() not in (o.buyer_id, o.seller_id) then
    raise exception 'Sipariş bulunamadı';
  end if;
  if o.payment_status <> 'yok' then
    raise exception 'Online ödemeli siparişler ödeme sayfasından yönetilir';
  end if;
  if o.status <> 'teklif' then
    return o;
  end if;

  update public.orders
     set buyer_agreed  = buyer_agreed  or auth.uid() = buyer_id,
         seller_agreed = seller_agreed or auth.uid() = seller_id
   where id = p_order_id
   returning * into o;

  if o.buyer_agreed and o.seller_agreed then
    update public.orders set status = 'anlasildi', agreed_at = now()
     where id = p_order_id returning * into o;
    insert into public.messages (conversation_id, sender_id, kind, body, order_id)
    values (o.conversation_id, null, 'sistem', 'Anlaştınız. Sipariş kaydedildi.', o.id);
  end if;
  return o;
end $$;

create or replace function public.cancel_order(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  if exists (select 1 from public.orders where id = p_order_id and payment_status <> 'yok') then
    raise exception 'Online ödemeli siparişler "Siparişlerim" sayfasından iptal edilir';
  end if;
  update public.orders set status = 'iptal'
   where id = p_order_id and auth.uid() in (buyer_id, seller_id)
     and status in ('teklif', 'anlasildi') and payment_status = 'yok'
   returning * into o;
  if not found then
    raise exception 'Sipariş iptal edilemedi';
  end if;
  insert into public.messages (conversation_id, sender_id, kind, body, order_id)
  values (o.conversation_id, null, 'sistem', 'Sipariş iptal edildi.', o.id);
  return o;
end $$;

create or replace function public.mark_order_delivered(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  if exists (select 1 from public.orders where id = p_order_id and payment_status <> 'yok') then
    raise exception 'Online ödemeli siparişlerde teslim onayı "Siparişlerim" sayfasından verilir';
  end if;
  update public.orders set status = 'teslim_edildi', delivered_at = now()
   where id = p_order_id and auth.uid() in (buyer_id, seller_id)
     and status = 'anlasildi' and payment_status = 'yok'
   returning * into o;
  if not found then
    raise exception 'Önce iki tarafın da "Anlaştık" demesi gerekiyor';
  end if;
  insert into public.messages (conversation_id, sender_id, kind, body, order_id)
  values (o.conversation_id, null, 'sistem', 'Teslim edildi. Hayırlı olsun.', o.id);

  perform public.refresh_badges(o.seller_id);
  perform public.refresh_badges(mentor_id) from public.profiles
    where id = o.seller_id and mentor_id is not null;
  return o;
end $$;

-- Sipariş kartı: parametre doğrulama + hız sınırı
create or replace function public.propose_order(
  p_conversation_id uuid,
  p_quantity        int,
  p_unit_price      numeric,
  p_delivery        public.delivery_method,
  p_promised_date   date default null
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c     public.conversations%rowtype;
  v_id  uuid;
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if auth.uid() is null then
    raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 999 then
    raise exception 'Adet 1 ile 999 arasında olmalı';
  end if;
  if p_unit_price is null or p_unit_price < 0 or p_unit_price > 1000000 then
    raise exception 'Fiyat geçerli aralıkta olmalı';
  end if;
  if p_delivery is null then
    raise exception 'Teslim yöntemini seçin';
  end if;
  if p_promised_date is not null and (p_promised_date < v_today - 1 or p_promised_date > v_today + 365) then
    raise exception 'Teslim tarihi geçerli aralıkta olmalı';
  end if;
  if not public.can_message(p_conversation_id) then
    raise exception 'Bu sohbette sipariş kartı oluşturamazsınız';
  end if;
  select * into c from public.conversations where id = p_conversation_id;
  if c.product_id is null then
    raise exception 'Bu ürün satıcı tarafından kaldırıldı';
  end if;
  if (select count(*) from public.orders
       where conversation_id = c.id and status = 'teklif' and payment_status = 'yok') >= 3 then
    raise exception 'Bu sohbette bekleyen çok sayıda sipariş kartı var';
  end if;
  if (select count(*) from public.orders
       where created_by = auth.uid() and payment_status = 'yok' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Çok fazla sipariş kartı oluşturdunuz. Bir süre sonra tekrar deneyin.';
  end if;

  insert into public.orders (conversation_id, product_id, buyer_id, seller_id, quantity,
                             unit_price, delivery, promised_date, buyer_agreed, seller_agreed)
  values (c.id, c.product_id, c.buyer_id, c.seller_id, p_quantity, round(p_unit_price, 2), p_delivery,
          p_promised_date, auth.uid() = c.buyer_id, auth.uid() = c.seller_id)
  returning id into v_id;

  insert into public.messages (conversation_id, sender_id, kind, body, order_id)
  values (c.id, auth.uid(), 'siparis', 'Sipariş kartı', v_id);

  return v_id;
end $$;

-- Sorun bildirimi: admin kapattıktan sonra aynı sipariş için yeniden açılıp ödeme süresiz bekletilemez
create or replace function public.open_dispute(p_order_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.buyer_id <> auth.uid() then raise exception 'Sipariş bulunamadı'; end if;
  if o.payment_status <> 'odendi' or o.payout_status <> 'bekliyor' or o.status in ('iptal', 'teslim_edildi') then
    raise exception 'Bu sipariş için sorun bildirilemez';
  end if;
  if o.dispute_status = 'acik' then raise exception 'Bu sipariş için zaten açık bir sorun bildiriminiz var'; end if;
  if o.dispute_status = 'kapandi' then
    raise exception 'Bu sipariş için sorun bildirimi daha önce incelendi ve kapatıldı';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Sorunu seçin'; end if;
  update public.orders
     set dispute_status = 'acik', dispute_reason = left(trim(p_reason), 60),
         dispute_note = nullif(left(trim(coalesce(p_note, '')), 1000), ''), disputed_at = now()
   where id = o.id;
  perform public.post_system_note(o.conversation_id,
    format('Alıcı sorun bildirdi: %s. Ödeme, sorun çözülene kadar satıcıya aktarılmayacak.', left(trim(p_reason), 60)));
end $$;

-- Kargo: yalnız anlaşılmış (iptal/teslim edilmemiş) ödenmiş siparişte
create or replace function public.set_shipment(p_order_id uuid, p_company text, p_tracking text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.seller_id <> auth.uid() then raise exception 'Sipariş bulunamadı'; end if;
  if o.payment_status <> 'odendi' or o.status <> 'anlasildi' or o.payout_status <> 'bekliyor'
     or coalesce(o.shipping_status, 'hazirlaniyor') not in ('hazirlaniyor', 'kargoda') then
    raise exception 'Bu sipariş kargoya verilemez';
  end if;
  if o.delivery = 'kargo' and (coalesce(trim(p_company), '') = '' or coalesce(trim(p_tracking), '') = '') then
    raise exception 'Kargo firması ve takip numarası gerekli';
  end if;
  update public.orders
     set shipping_status = 'kargoda', cargo_company = nullif(trim(p_company), ''),
         tracking_no = nullif(trim(p_tracking), ''), shipped_at = coalesce(shipped_at, now())
   where id = o.id;
  perform public.post_system_note(o.conversation_id,
    case when o.delivery = 'kargo'
         then format('Ürün kargoya verildi: %s, takip no %s.', trim(p_company), trim(p_tracking))
         else 'Satıcı ürünü teslime hazırladı. Teslim aldığınızda "Teslim aldım" deyin.' end);
end $$;


-- ---------------------------------------------------------------------
-- 7) TEKLİF spam'i: alıcı başına saatlik / ürün başına günlük sınır
-- ---------------------------------------------------------------------
create or replace function public.make_offer(p_product_id uuid, p_amount numeric)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p      public.products%rowtype;
  v_conv uuid;
  v_id   uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmanız gerekiyor' using errcode = '28000'; end if;
  select * into p from public.products where id = p_product_id and status = 'satista';
  if not found then raise exception 'Bu ürün artık satışta değil'; end if;
  if p.seller_id = auth.uid() then raise exception 'Kendi ürününüze teklif veremezsiniz'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Geçerli bir tutar yazın'; end if;
  p_amount := round(p_amount, 2);
  if p_amount >= p.price then raise exception 'Teklif, ürün fiyatından düşük olmalı'; end if;
  if p_amount < p.price * 0.5 then raise exception 'Teklif, fiyatın en az yarısı olmalı'; end if;
  if (select count(*) from public.offers where buyer_id = auth.uid() and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Çok fazla teklif verdiniz. Bir süre sonra tekrar deneyin.';
  end if;
  if (select count(*) from public.offers
       where buyer_id = auth.uid() and product_id = p_product_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Bu ürün için bugün en fazla 3 teklif verebilirsiniz.';
  end if;

  v_conv := public.start_conversation(p_product_id);  -- engel ve "güvendiğim kişiler" kontrolüyle

  update public.offers set status = 'iptal', updated_at = now()
   where product_id = p_product_id and buyer_id = auth.uid() and status in ('bekliyor', 'karsi', 'kabul');

  insert into public.offers (product_id, buyer_id, seller_id, conversation_id, amount, expires_at)
  values (p_product_id, auth.uid(), p.seller_id, v_conv, p_amount, now() + interval '48 hours')
  returning id into v_id;

  perform public.post_system_note(v_conv, format('%s TL teklif verildi. Satıcının cevabı bekleniyor.', to_char(p_amount, 'FM999999990.##')));
  return v_id;
end $$;


-- ---------------------------------------------------------------------
-- 8) STOK: adet doğrulaması (service_role çağırır; negatif adetle stok üretilemez)
-- ---------------------------------------------------------------------
create or replace function public.reserve_stock(p_items jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare it jsonb; v_title text; v_qty int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'Geçersiz adet'; end if;
    update public.products
       set stock = stock - v_qty
     where id = (it ->> 'product_id')::uuid and status = 'satista' and stock >= v_qty;
    if not found then
      select title into v_title from public.products where id = (it ->> 'product_id')::uuid;
      raise exception 'STOK: "%" için yeterli stok kalmadı', coalesce(v_title, 'Ürün');
    end if;
  end loop;
end $$;

create or replace function public.release_stock(p_items jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare it jsonb; v_qty int;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'Geçersiz adet'; end if;
    update public.products
       set stock = least(stock + v_qty, 999),
           status = case when status = 'satildi' and stock = 0 then 'satista' else status end
     where id = (it ->> 'product_id')::uuid;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 9) HESAP SİLME: devam eden ödemeli sipariş / açık sorun varken silinemez
--    (cascade, emanetteki ödemenin kaydını yok eder; iyzico onayı/iadesi yapılamaz hale gelirdi)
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
       and ((o.payment_status = 'odendi' and o.payout_status = 'bekliyor')
            or o.dispute_status = 'acik'
            or (o.payment_status = 'bekliyor' and o.created_at > now() - interval '2 hours'))
  ) then
    raise exception 'Devam eden ödemeli siparişleriniz var. Siparişler tamamlanınca ya da iptal edilince hesabınızı silebilirsiniz.';
  end if;
  -- Dosya nesneleri Storage API ile silinmelidir (istemci önce kendi klasörünü temizler).
  delete from auth.users where id = uid;  -- profil ve bağlı veriler cascade ile silinir
end $$;


-- ---------------------------------------------------------------------
-- 10) FONKSİYON YETKİLERİ
-- ---------------------------------------------------------------------
-- Yalnız içeriden (başka işlevler / service_role) kullanılan yardımcılar
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_trusted_buyer(uuid)        from public, anon, authenticated;
grant  execute on function public.is_blocked_between(uuid, uuid) to service_role;
grant  execute on function public.is_trusted_buyer(uuid)         to service_role;

-- Oturumsuz çağrılması anlamsız olanlar
revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.is_participant(uuid) from public, anon;
revoke execute on function public.can_message(uuid) from public, anon;
grant  execute on function public.mark_conversation_read(uuid) to authenticated;
grant  execute on function public.is_participant(uuid) to authenticated;   -- RLS / storage politikaları kullanır
grant  execute on function public.can_message(uuid) to authenticated;      -- RLS politikası kullanır

-- Yeni işlevler
revoke execute on function public.is_end_user() from public, anon;
grant  execute on function public.is_end_user() to authenticated, service_role;
revoke execute on function public.reserve_stock(jsonb) from public, anon, authenticated;
revoke execute on function public.release_stock(jsonb) from public, anon, authenticated;
grant  execute on function public.reserve_stock(jsonb) to service_role;
grant  execute on function public.release_stock(jsonb) to service_role;
revoke execute on function public.make_offer(uuid, numeric) from public, anon;
grant  execute on function public.make_offer(uuid, numeric) to authenticated;
revoke execute on function public.propose_order(uuid, int, numeric, public.delivery_method, date) from public, anon;
grant  execute on function public.propose_order(uuid, int, numeric, public.delivery_method, date) to authenticated;

-- Tetikleyici işlevleri doğrudan çağrılamaz (tetikleyici çalışırken EXECUTE yetkisi aranmaz)
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- SECURITY DEFINER işlevlerinde search_path sonuna pg_temp eklenir (geçici tablo/nesne gölgelemesini engeller)
do $$ declare f record; sp text; begin
  for f in select p.oid::regprocedure as sig, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prosecdef loop
    select substr(c, length('search_path=') + 1) into sp
      from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%' limit 1;
    if sp is null then
      execute format('alter function %s set search_path = public, pg_temp', f.sig);
    elsif sp !~ 'pg_temp' then
      execute format('alter function %s set search_path = %s, pg_temp', f.sig, sp);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 11) TABLO YETKİLERİ: en az yetki (RLS'e ek olarak sütun düzeyinde)
--     Eski durum: anon/authenticated için "ALL" (TRUNCATE, REFERENCES, TRIGGER dahil).
--     Kullanıcı sayaç/yetki/zaman sütunlarını yazamaz; yazma yetkisi yalnız istemcinin kullandığı sütunlara.
-- ---------------------------------------------------------------------
do $$ declare t record; begin
  for t in select c.relname from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f') loop
    execute format('revoke all on public.%I from anon, authenticated', t.relname);
  end loop;
end $$;

-- Bundan sonra eklenecek tablolar varsayılan olarak anon/authenticated'a açılmaz
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- Herkese açık okuma
grant select on public.categories, public.locations, public.badges, public.user_badges, public.announcements,
                public.reviews, public.products, public.public_profiles, public.product_listing
  to anon, authenticated;

-- Oturumlu okuma (satırlar RLS ile sahibine/katılımcıya daraltılır)
grant select on public.profiles, public.conversations, public.messages, public.orders, public.offers,
                public.checkouts, public.notifications, public.blocks, public.reports,
                public.favorites, public.follows
  to authenticated;
grant select (user_id, contact_name, iban_last4, created_at, updated_at) on public.payout_accounts to authenticated;

-- Profil: yalnız kullanıcının düzenleyebildiği sütunlar (doğrulama/ödeme/rozet/tarih sütunları hariç; INSERT yok)
grant update (full_name, avatar_url, bio, gender, font_scale, tts_enabled, notifications_enabled,
              quiet_hours_enabled, only_trusted_messages, kvkk_version, kvkk_accepted_at, location_consent_at)
  on public.profiles to authenticated;

-- Ürün: sayaç, yayın tarihi, oluşturma tarihi sütunları kullanıcıya kapalı
grant insert (seller_id, title, description, category, price, delivery, photos, status, voice_transcript,
              approx_lat, approx_lng, city, district, neighborhood, stock)
  on public.products to authenticated;
grant update (title, description, category, price, delivery, photos, status, voice_transcript,
              approx_lat, approx_lng, city, district, neighborhood, stock)
  on public.products to authenticated;
grant delete on public.products to authenticated;

-- Mesaj: yalnız gönderim alanları; güncelleme yalnız transcript
grant insert (conversation_id, sender_id, kind, body, audio_path, transcript) on public.messages to authenticated;
grant update (transcript) on public.messages to authenticated;

-- Güven / sosyal
grant insert, delete on public.blocks to authenticated;
grant insert (reporter_id, reported_id, conversation_id, product_id, reason, note) on public.reports to authenticated;
grant insert (user_id, product_id), delete on public.favorites to authenticated;
grant insert (follower_id, seller_id), delete on public.follows to authenticated;
grant insert (order_id, reviewer_id, rating, comment), delete on public.reviews to authenticated;

-- Ölçüm / talep / geri bildirim: yalnız yazma, yalnız bilinen sütunlar (anon dahil)
grant insert (user_id, session_id, name, props) on public.events to anon, authenticated;
grant insert (user_id, query, category, city, district, neighborhood) on public.search_requests to anon, authenticated;
grant insert (user_id, session_id, question_key, answer) on public.assistant_feedback to anon, authenticated;

-- admins, ai_image_usage: hiçbir istemci rolüne yetki yok (yalnız service_role / SECURITY DEFINER işlevler)


-- ---------------------------------------------------------------------
-- 12) STORAGE: kova sınırlarını zorla, kullanıcı başına dosya kotası, sesli mesaj adı doğrulaması
-- ---------------------------------------------------------------------
-- Kova daha önce panelden elle açıldıysa "on conflict do nothing" sınırları uygulamamıştı
update storage.buckets set public = true,  file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'product-photos';
update storage.buckets set public = true,  file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'avatars';
update storage.buckets set public = false, file_size_limit = 5242880, allowed_mime_types = array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'] where id = 'voice-messages';

-- Fotoğraf yükleme: yalnız kendi klasörüne ve kota dahilinde (ürün fotoğrafı 600, avatar 40 dosya)
drop policy if exists "fotoğraf: kendi klasörüne yükler" on storage.objects;
drop policy if exists "ürün fotoğrafı: kendi klasörüne yükler" on storage.objects;
create policy "ürün fotoğrafı: kendi klasörüne yükler" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select count(*) from storage.objects o
          where o.bucket_id = 'product-photos' and o.name like auth.uid()::text || '/%') < 600
  );
drop policy if exists "avatar: kendi klasörüne yükler" on storage.objects;
create policy "avatar: kendi klasörüne yükler" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select count(*) from storage.objects o
          where o.bucket_id = 'avatars' and o.name like auth.uid()::text || '/%') < 40
  );

-- Güncelleme: açık WITH CHECK (dosya başka klasöre/kovaya taşınamaz)
drop policy if exists "fotoğraf: kendi dosyasını günceller" on storage.objects;
create policy "fotoğraf: kendi dosyasını günceller" on storage.objects for update to authenticated
  using (bucket_id in ('product-photos', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id in ('product-photos', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

-- Sesli mesaj yükleme: sohbet katılımcısı + dosya adı "<kullanıcı_id>-..." ile başlamalı
-- (başkası adına dosya üretilemez; silme politikasıyla da uyumlu)
drop policy if exists "ses: katılımcı yükler" on storage.objects;
create policy "ses: katılımcı yükler" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'voice-messages'
    and public.is_participant(((storage.foldername(name))[1])::uuid)
    and storage.filename(name) like auth.uid()::text || '-%'
  );
