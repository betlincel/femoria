-- =====================================================================
-- Femoria — ÜRÜN MODERASYONU
--   Yeni ürün hemen vitrine çıkmaz: önce "incelemede" olur. Yapay zekâ (urun-denetim işlevi) metni ve
--   fotoğrafları denetler: uygunsa "satista", açıkça uygunsuzsa "reddedildi", emin değilse yönetici kuyruğu.
--
--   • product_status enum'una 'incelemede' ve 'reddedildi' eklenir.
--   • products: moderation_status / moderation_reason / moderated_at / moderated_by / moderated_hash /
--     content_hash ve iç sütunlar (deneme sayısı, kilit). Yapay zekânın ayrıntılı notu ve işaretleri
--     istemciye AÇIK DEĞİL: product_moderation_log tablosunda (yalnız yönetici RPC'si ve service_role okur).
--   • products_a_moderation tetikleyicisi: istemci ne gönderirse göndersin yeni ürün 'incelemede' başlar;
--     onaysız içerik 'satista'/'satildi' olamaz; yayındaki ürünün başlık/açıklama/fotoğraf/kategori
--     alanı değişirse yeniden incelemeye girer (fiyat, stok, teslimat değişince girmez).
--   • service_role RPC'leri: moderate_claim, moderate_pending, moderate_apply, moderate_fail.
--   • Yönetici RPC'leri: admin_moderation_queue, admin_moderation_recent, admin_moderate_product.
--   • Mevcut ürünler OLDUĞU GİBİ kalır (moderation_status='onaylandi', moderated_by='sistem').
--
-- NOT (enum): Postgres'te yeni enum değeri, eklendiği işlem bitmeden kullanılamaz. Bu dosyada yeni değerler
-- yalnız işlev gövdelerinde (çalışma anında çözülür) geçer; görünüm / indeks / politika / varsayılan
-- değerde KULLANILMAZ. Bu yüzden tek dosya, tek işlem içinde güvenle çalışır.
-- Tekrar tekrar çalıştırılabilir. Mevcut migration'lar değiştirilmedi.
-- =====================================================================

alter type public.product_status add value if not exists 'incelemede';
alter type public.product_status add value if not exists 'reddedildi';


-- ---------------------------------------------------------------------
-- 1) SÜTUNLAR
-- ---------------------------------------------------------------------
alter table public.products add column if not exists moderation_reason       text;
alter table public.products add column if not exists moderated_at            timestamptz;
alter table public.products add column if not exists moderated_by            text;
alter table public.products add column if not exists moderated_hash          text;   -- onaylanan içeriğin özeti
alter table public.products add column if not exists content_hash            text;   -- başlık+açıklama+kategori+fotoğraf özeti
alter table public.products add column if not exists moderation_attempts     int not null default 0;
alter table public.products add column if not exists moderation_submitted_at timestamptz;
alter table public.products add column if not exists moderation_last_try_at  timestamptz;
alter table public.products add column if not exists moderation_locked_until timestamptz;

do $$ begin
  alter table public.products add constraint products_moderated_by_ok check (moderated_by is null or moderated_by in ('ai', 'admin', 'sistem'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.products add constraint products_moderation_reason_len check (moderation_reason is null or char_length(moderation_reason) <= 600);
exception when duplicate_object then null; end $$;

-- İçerik özeti (başlık + açıklama + kategori + fotoğraf listesi). İçerik değişince yeniden inceleme için.
create or replace function public.product_content_hash(p_title text, p_description text, p_category text, p_photos text[])
returns text language sql immutable set search_path = public, pg_temp as $$
  select md5(concat_ws(E'\x1f', coalesce(p_title, ''), coalesce(p_description, ''), coalesce(p_category, ''),
                       coalesce(array_to_string(p_photos, ','), '')))
$$;

-- moderation_status: yalnız ilk çalıştırmada eklenir; mevcut tüm ürünler 'onaylandi' olarak başlar
-- (geriye dönük bozulma yok), sonraki ürünlerin varsayılanı 'beklemede'.
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'products' and column_name = 'moderation_status') then
    alter table public.products add column moderation_status text not null default 'onaylandi';
    alter table public.products alter column moderation_status set default 'beklemede';
    alter table public.products disable trigger user;           -- updated_at / sayaç tetikleyicileri çalışmasın
    update public.products
       set moderated_by = 'sistem', moderated_at = now(),
           content_hash = public.product_content_hash(title, description, category, photos),
           moderated_hash = public.product_content_hash(title, description, category, photos)
     where status::text <> 'taslak';
    update public.products
       set moderation_status = 'beklemede',
           content_hash = public.product_content_hash(title, description, category, photos)
     where status::text = 'taslak';
    alter table public.products enable trigger user;
  end if;
end $$;

do $$ begin
  alter table public.products add constraint products_moderation_status_ok
    check (moderation_status in ('beklemede', 'onaylandi', 'reddedildi', 'elle_inceleme'));
exception when duplicate_object then null; end $$;

create index if not exists products_moderation_idx on public.products (moderation_status, moderation_submitted_at);

-- Karar günlüğü: yapay zekâ nedenleri / işaretleri burada (istemciye açık değil)
create table if not exists public.product_moderation_log (
  id           bigint generated always as identity primary key,
  product_id   uuid not null references public.products (id) on delete cascade,
  content_hash text,
  decision     text not null check (decision in ('onay', 'ret', 'elle', 'hata')),
  decided_by   text not null check (decided_by in ('ai', 'admin', 'sistem')),
  reason       text,
  flags        jsonb not null default '{}'::jsonb,
  admin_id     uuid,
  created_at   timestamptz not null default now()
);
create index if not exists product_moderation_log_product_idx on public.product_moderation_log (product_id, created_at desc);
create index if not exists product_moderation_log_time_idx    on public.product_moderation_log (created_at desc);
alter table public.product_moderation_log enable row level security;
revoke all on public.product_moderation_log from anon, authenticated;
do $$ begin
  execute 'revoke all on sequence public.product_moderation_log_id_seq from anon, authenticated';
exception when others then null; end $$;


-- ---------------------------------------------------------------------
-- 2) TETİKLEYİCİ: istemci durumu / moderasyon sütunlarını belirleyemez
--    Ad "products_a_moderation": products_a_guard'dan SONRA, products_b_* ve products_location'dan ÖNCE çalışır.
--    Kısıtlar yalnız son kullanıcıya (authenticated, yönetici değil) uygulanır; service_role / postgres / yönetici muaf.
-- ---------------------------------------------------------------------
create or replace function public.products_moderation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_priv    boolean := (not public.is_end_user()) or public.is_admin();
  v_changed boolean;
  v_ok      boolean;
begin
  new.content_hash := public.product_content_hash(new.title, new.description, new.category, new.photos);

  -- ---------- Güvenilir yazım (yönetici, service_role, seed) ----------
  if v_priv then
    if tg_op = 'INSERT' and new.status::text = 'satista' and new.moderation_status = 'beklemede' then
      new.moderation_status := 'onaylandi';
      new.moderated_by      := case when public.is_end_user() then 'admin' else 'sistem' end;
      new.moderated_at      := now();
      new.moderated_hash    := new.content_hash;
    end if;
    if new.status::text = 'incelemede' and new.moderation_submitted_at is null then
      new.moderation_submitted_at := now();
    end if;
    return new;
  end if;

  -- ---------- Son kullanıcı ----------
  if tg_op = 'INSERT' then
    new.status := 'incelemede';
    new.moderation_status := 'beklemede';
    new.moderation_reason := null; new.moderated_at := null; new.moderated_by := null; new.moderated_hash := null;
    new.moderation_attempts := 0; new.moderation_last_try_at := null; new.moderation_locked_until := null;
    new.moderation_submitted_at := now();
    return new;
  end if;

  -- UPDATE: moderasyon sütunları istemciden değiştirilemez
  new.moderation_status       := old.moderation_status;
  new.moderation_reason       := old.moderation_reason;
  new.moderated_at            := old.moderated_at;
  new.moderated_by            := old.moderated_by;
  new.moderated_hash          := old.moderated_hash;
  new.moderation_attempts     := old.moderation_attempts;
  new.moderation_submitted_at := old.moderation_submitted_at;
  new.moderation_last_try_at  := old.moderation_last_try_at;
  new.moderation_locked_until := old.moderation_locked_until;

  v_changed := new.content_hash is distinct from old.content_hash;
  v_ok := new.moderation_status = 'onaylandi' and new.moderated_hash is not distinct from new.content_hash;

  -- İncelemedeki ürünü satıcı reddedemez / taslağa çekemez
  if old.status::text = 'incelemede' and new.status::text in ('reddedildi', 'taslak') then
    new.status := old.status;
  end if;

  -- Yönetici reddettiği ürünü içeriği aynıyken yeniden göndermek yok
  if old.status::text = 'reddedildi' and new.status::text = 'incelemede' and not v_changed and old.moderated_by = 'admin' then
    raise exception 'Bu ürün yönetici tarafından reddedildi. Yeniden göndermeden önce başlık, açıklama ya da fotoğrafı düzenleyin.';
  end if;

  -- Reddedilen ürünün içeriği düzenlenirse yeniden incelemeye girer
  if old.status::text = 'reddedildi' and new.status::text = 'reddedildi' and v_changed then
    new.status := 'incelemede';
  end if;

  -- Onaysız içerik yayına çıkamaz; onaylı içerik değişirse yeniden incelemeye girer
  if new.status::text in ('satista', 'satildi') and not v_ok then
    if old.status::text in ('incelemede', 'reddedildi') and not v_changed then
      raise exception 'Bu ürün henüz onaylanmadı; onaylanınca kendiliğinden yayına çıkar.';
    end if;
    new.status := 'incelemede';
  end if;

  -- İncelemeye (yeniden) girerken durum sıfırlanır
  if new.status::text = 'incelemede' and (old.status::text is distinct from 'incelemede' or v_changed) then
    new.moderation_status := 'beklemede';
    new.moderation_reason := null; new.moderated_at := null; new.moderated_by := null;
    new.moderation_attempts := 0; new.moderation_last_try_at := null; new.moderation_locked_until := null;
    new.moderation_submitted_at := now();
  end if;

  return new;
end $$;

drop trigger if exists products_a_moderation on public.products;
create trigger products_a_moderation before insert or update on public.products
  for each row execute function public.products_moderation();
revoke execute on function public.products_moderation() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3) service_role RPC'leri (yapay zekâ işlevi çağırır)
-- ---------------------------------------------------------------------
-- Ürünü denetime alır (3 dk kilit: istemci ve zamanlayıcı aynı ürünü iki kez işlemesin). Alınamazsa null.
create or replace function public.moderate_claim(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.products;
begin
  update public.products
     set moderation_locked_until = now() + interval '3 minutes', moderation_last_try_at = now()
   where id = p_id and status::text = 'incelemede' and moderation_status = 'beklemede'
     and (moderation_locked_until is null or moderation_locked_until < now())
  returning * into r;
  if r.id is null then return null; end if;
  return jsonb_build_object(
    'id', r.id, 'seller_id', r.seller_id, 'title', r.title, 'description', r.description,
    'category', r.category, 'category_name', (select name from public.categories where slug = r.category),
    'photos', to_jsonb(r.photos), 'price', r.price, 'content_hash', r.content_hash, 'attempts', r.moderation_attempts);
end $$;

-- Zamanlayıcı için: 2 dakikadır sonuçlanmamış ürünler
create or replace function public.moderate_pending(p_limit int default 5)
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.products
   where status::text = 'incelemede' and moderation_status = 'beklemede'
     and moderation_submitted_at < now() - interval '2 minutes'
     and (moderation_locked_until is null or moderation_locked_until < now())
     and (moderation_last_try_at is null or moderation_last_try_at < now() - interval '2 minutes')
   order by moderation_submitted_at
   limit greatest(1, least(coalesce(p_limit, 5), 20))
$$;

-- Kararı uygular. Ürün hâlâ 'incelemede' ve içerik özeti aynıysa (moderasyon sürerken değişmediyse) geçerlidir.
-- p_decision: 'onayla' | 'reddet' | 'elle'. p_flags: iç kullanım (nedenler, işaretler, model); istemciye verilmez.
create or replace function public.moderate_apply(p_id uuid, p_hash text, p_decision text, p_reason text, p_flags jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.products;
  v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 500)), '');
  v_new text;
begin
  if p_decision not in ('onayla', 'reddet', 'elle') then raise exception 'Geçersiz karar'; end if;
  select * into r from public.products where id = p_id for update;
  if r.id is null or r.status::text <> 'incelemede' or r.moderation_status <> 'beklemede'
     or r.content_hash is distinct from p_hash then
    return jsonb_build_object('applied', false, 'status', r.status, 'moderation_status', r.moderation_status);
  end if;

  if p_decision = 'onayla' then
    v_new := case when r.stock <= 0 then 'satildi' else 'satista' end;
    update public.products
       set status = v_new::public.product_status, moderation_status = 'onaylandi', moderation_reason = null,
           moderated_at = now(), moderated_by = 'ai', moderated_hash = r.content_hash, moderation_locked_until = null
     where id = r.id;
    insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags)
      values (r.id, r.content_hash, 'onay', 'ai', null, coalesce(p_flags, '{}'::jsonb));
    perform public.notify(r.seller_id, 'ilan', 'Ürününüz yayında',
      format('"%s" ürününüz incelendi ve vitrine çıktı. Hayırlı olsun!', r.title), '/urun/' || r.id);
  elsif p_decision = 'reddet' then
    v_reason := coalesce(v_reason, 'Ürün, Femoria''nın el emeği ürün kurallarına uygun görünmüyor.');
    update public.products
       set status = 'reddedildi'::public.product_status, moderation_status = 'reddedildi', moderation_reason = v_reason,
           moderated_at = now(), moderated_by = 'ai', moderation_locked_until = null
     where id = r.id;
    insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags)
      values (r.id, r.content_hash, 'ret', 'ai', v_reason, coalesce(p_flags, '{}'::jsonb));
    perform public.notify(r.seller_id, 'ilan', 'Ürününüz yayınlanamadı',
      format('"%s" ürününüz şu nedenle yayına alınamadı: %s Düzenleyip yeniden gönderebilirsiniz.', r.title, v_reason),
      '/sat?duzenle=' || r.id);
  else  -- elle
    update public.products set moderation_status = 'elle_inceleme', moderation_locked_until = null where id = r.id;
    insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags)
      values (r.id, r.content_hash, 'elle', 'ai', v_reason, coalesce(p_flags, '{}'::jsonb));
  end if;

  select * into r from public.products where id = p_id;
  return jsonb_build_object('applied', true, 'status', r.status, 'moderation_status', r.moderation_status,
                            'reason', r.moderation_reason);
end $$;

-- Yapay zekâ hatası / zaman aşımı: deneme sayısı artar; 3. başarısızlıkta ürün yönetici kuyruğuna düşer
create or replace function public.moderate_fail(p_id uuid, p_hash text, p_error text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.products;
begin
  update public.products
     set moderation_attempts = moderation_attempts + 1, moderation_locked_until = null, moderation_last_try_at = now(),
         moderation_status = case when moderation_attempts + 1 >= 3 then 'elle_inceleme' else moderation_status end
   where id = p_id and status::text = 'incelemede' and moderation_status = 'beklemede' and content_hash is not distinct from p_hash
  returning * into r;
  if r.id is null then return jsonb_build_object('applied', false); end if;
  insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags)
    values (r.id, r.content_hash, 'hata', 'ai', null,
            jsonb_build_object('error', left(coalesce(p_error, ''), 200), 'attempts', r.moderation_attempts));
  return jsonb_build_object('applied', true, 'attempts', r.moderation_attempts, 'moderation_status', r.moderation_status,
                            'status', r.status);
end $$;


-- ---------------------------------------------------------------------
-- 4) Yönetici RPC'leri
-- ---------------------------------------------------------------------
-- Kuyruk: elle inceleme bekleyenler + yapay zekâ sırasındakiler
create or replace function public.admin_moderation_queue()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.manual desc, x.submitted_at) from (
    select p.id, p.title, p.description, p.category, p.price, p.photos, p.seller_id, s.full_name as seller_name,
           p.moderation_status, p.moderation_attempts as attempts, p.moderation_submitted_at as submitted_at,
           (p.moderation_status = 'elle_inceleme') as manual,
           l.flags -> 'reasons'  as ai_reasons,
           l.flags ->> 'ai_decision' as ai_decision,
           l.flags -> 'categories_flagged' as ai_flagged,
           l.flags ->> 'suggested_category' as ai_suggested_category,
           l.flags ->> 'error' as ai_error
      from public.products p
      left join public.profiles s on s.id = p.seller_id
      left join lateral (select flags from public.product_moderation_log
                          where product_id = p.id and decided_by = 'ai' order by id desc limit 1) l on true
     where p.status::text = 'incelemede'
     order by (p.moderation_status = 'elle_inceleme') desc, p.moderation_submitted_at
     limit 100) x), '[]'::jsonb);
end $$;

-- Son 50 yapay zekâ kararı (onay / ret / elle) + ürünün şimdiki durumu
create or replace function public.admin_moderation_recent()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.admin_guard();
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into v from (
    select l.id as log_id, l.created_at, l.decision, l.reason, l.flags -> 'reasons' as ai_reasons,
           p.id, p.title, p.photos, p.status, p.moderation_status, p.moderated_by, s.full_name as seller_name
      from public.product_moderation_log l
      join public.products p on p.id = l.product_id
      left join public.profiles s on s.id = p.seller_id
     where l.decided_by = 'ai' and l.decision in ('onay', 'ret', 'elle')
     order by l.id desc limit 50) x;
  return jsonb_build_object('items', v,
    'approved', (select count(*) from jsonb_array_elements(v) e where e ->> 'decision' = 'onay'),
    'rejected', (select count(*) from jsonb_array_elements(v) e where e ->> 'decision' = 'ret'),
    'manual',   (select count(*) from jsonb_array_elements(v) e where e ->> 'decision' = 'elle'));
end $$;

-- Yönetici kararı: 'onayla' (incelemede ya da reddedilmiş ürün) | 'reddet' (incelemede ya da yayındaki ürün)
create or replace function public.admin_moderate_product(p_id uuid, p_decision text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.products;
  v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 500)), '');
  v_new text;
begin
  perform public.admin_guard();
  if p_decision not in ('onayla', 'reddet') then raise exception 'Geçersiz karar'; end if;
  select * into r from public.products where id = p_id for update;
  if r.id is null then raise exception 'Ürün bulunamadı'; end if;

  if p_decision = 'onayla' then
    if r.status::text not in ('incelemede', 'reddedildi') then raise exception 'Bu ürün onay bekleyen ya da reddedilmiş bir ürün değil'; end if;
    v_new := case when r.stock <= 0 then 'satildi' else 'satista' end;
    update public.products
       set status = v_new::public.product_status, moderation_status = 'onaylandi', moderation_reason = null,
           moderated_at = now(), moderated_by = 'admin', moderated_hash = r.content_hash, moderation_locked_until = null
     where id = r.id;
    insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags, admin_id)
      values (r.id, r.content_hash, 'onay', 'admin', null, '{}'::jsonb, auth.uid());
    perform public.notify(r.seller_id, 'ilan', 'Ürününüz yayında',
      format('"%s" ürününüz incelendi ve vitrine çıktı. Hayırlı olsun!', r.title), '/urun/' || r.id);
  else
    if r.status::text not in ('incelemede', 'satista') then raise exception 'Bu ürün reddedilemez'; end if;
    v_reason := coalesce(v_reason, 'Ürün, Femoria''nın el emeği ürün kurallarına uygun görünmüyor.');
    update public.products
       set status = 'reddedildi'::public.product_status, moderation_status = 'reddedildi', moderation_reason = v_reason,
           moderated_at = now(), moderated_by = 'admin', moderation_locked_until = null
     where id = r.id;
    insert into public.product_moderation_log (product_id, content_hash, decision, decided_by, reason, flags, admin_id)
      values (r.id, r.content_hash, 'ret', 'admin', v_reason, '{}'::jsonb, auth.uid());
    perform public.notify(r.seller_id, 'ilan', 'Ürününüz yayınlanamadı',
      format('"%s" ürününüz şu nedenle yayına alınamadı: %s Düzenleyip yeniden gönderebilirsiniz.', r.title, v_reason),
      '/sat?duzenle=' || r.id);
  end if;
  select * into r from public.products where id = p_id;
  return jsonb_build_object('status', r.status, 'moderation_status', r.moderation_status);
end $$;


-- ---------------------------------------------------------------------
-- 5) YETKİLER
-- ---------------------------------------------------------------------
revoke all on function public.product_content_hash(text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.product_content_hash(text, text, text, text[]) to service_role;

revoke all on function public.moderate_claim(uuid)                              from public, anon, authenticated;
revoke all on function public.moderate_pending(int)                             from public, anon, authenticated;
revoke all on function public.moderate_apply(uuid, text, text, text, jsonb)     from public, anon, authenticated;
revoke all on function public.moderate_fail(uuid, text, text)                   from public, anon, authenticated;
grant execute on function public.moderate_claim(uuid)                           to service_role;
grant execute on function public.moderate_pending(int)                          to service_role;
grant execute on function public.moderate_apply(uuid, text, text, text, jsonb)  to service_role;
grant execute on function public.moderate_fail(uuid, text, text)                to service_role;

revoke all on function public.admin_moderation_queue()                          from public, anon;
revoke all on function public.admin_moderation_recent()                         from public, anon;
revoke all on function public.admin_moderate_product(uuid, text, text)          from public, anon;
grant execute on function public.admin_moderation_queue()                       to authenticated;
grant execute on function public.admin_moderation_recent()                      to authenticated;
grant execute on function public.admin_moderate_product(uuid, text, text)       to authenticated;
-- (admin_* işlevleri ayrıca içeride admin_guard() ile yönetici olup olmadığını denetler)
