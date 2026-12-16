-- =====================================================================
-- Femoria — Arkadaşını getir (davet)
--
-- Ödül YOK: para/kupon vaadi yapılmaz. Yalnızca "kim kimi davet etti" takibi ve
-- davet edene "Davetiniz ile biri katıldı" bildirimi.
--
--   1) profiles.referral_code  benzersiz, 8 karakter, tahmin edilemez (CSPRNG: gen_random_uuid baytları),
--                              her yeni profile otomatik verilir, mevcut kullanıcılara doldurulur.
--      profiles.referred_by    davet eden (kendi kendine / ikinci kez yazılamaz).
--      Kullanıcı bu iki sütunu doğrudan DEĞİŞTİREMEZ (sütun yetkisi yok); yalnız RPC yazar.
--   2) apply_referral(p_code)  security definer; kendi kodunu kullanamaz, bir kullanıcı yalnız bir kez,
--                              yalnız yeni hesap (7 gün), geçersiz kod SESSİZCE yok sayılır,
--                              hız sınırı (dakikada 5 / saatte 20 deneme), davet edenin kimliğini DÖNDÜRMEZ.
--   3) referral_count()        yalnız SAYI: kaç kişi benim davetimle katıldı.
--   4) notification_category   'davet_katildi' → 'hesap'  (zamanlayici/index.ts categoryOf ile aynı tutulur;
--                              'oneri' değildir, yani ticari ileti rızası gerekmez).
-- Tekrar çalıştırılabilir (idempotent).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Sütunlar + kod üretici
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists referral_code text;
alter table public.profiles add column if not exists referred_by uuid references public.profiles (id) on delete set null;

-- 8 karakter; ayırt edilmesi zor harfler/rakamlar (0 O 1 I) yok, 32 karakterlik alfabe = sapmasız (256 % 32 = 0)
create or replace function public.gen_referral_code()
returns text language plpgsql volatile set search_path = public, pg_temp as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
  tries int := 0;
begin
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');   -- 16 bayt CSPRNG
    code := '';
    for i in 0..7 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where referral_code = code);
    tries := tries + 1;
    if tries > 20 then raise exception 'Davet kodu üretilemedi'; end if;
  end loop;
  return code;
end $$;
revoke execute on function public.gen_referral_code() from public, anon, authenticated;

-- Mevcut kullanıcılar (satır satır: aynı komutta üretilen kodlar birbirini görsün)
do $$
declare r record;
begin
  for r in select id from public.profiles where referral_code is null loop
    update public.profiles set referral_code = public.gen_referral_code() where id = r.id and referral_code is null;
  end loop;
end $$;

-- Yeni profiller otomatik kod alır (varsayılan sütun ifadesi)
alter table public.profiles alter column referral_code set default public.gen_referral_code();
alter table public.profiles alter column referral_code set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_referral_code_format') then
    alter table public.profiles add constraint profiles_referral_code_format check (referral_code ~ '^[A-Z2-9]{8}$');
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_referred_not_self') then
    alter table public.profiles add constraint profiles_referred_not_self check (referred_by is null or referred_by <> id);
  end if;
end $$;
create unique index if not exists profiles_referral_code_key on public.profiles (referral_code);
create index if not exists profiles_referred_by_idx on public.profiles (referred_by) where referred_by is not null;

-- ---------------------------------------------------------------------
-- 2) Bildirim kategorisi (migration 37'deki işlevin tüm dalları korunur)
-- ---------------------------------------------------------------------
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case p_kind
    when 'mesaj' then 'mesaj'
    when 'teklif' then 'teklif'
    when 'ozel_teklif' then 'teklif'
    when 'fiyat_dustu' then 'fiyat'
    when 'oneri' then 'oneri'
    when 'takip_urun' then 'oneri'
    when 'hos_geldin' then 'hesap'
    when 'davet_katildi' then 'hesap'   -- davetle biri katıldı: hesap haberi, ticari ileti değil
    when 'yonetici_sorun' then 'yonetim'
    else 'siparis'
  end
$$;

-- ---------------------------------------------------------------------
-- 3) Daveti uygula: sessiz, tek seferlik, sızdırmaz
-- ---------------------------------------------------------------------
create or replace function public.apply_referral(p_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_me uuid := auth.uid();
  v_code text;
  v_inviter uuid;
begin
  if v_me is null then return; end if;
  v_code := upper(btrim(coalesce(p_code, '')));
  if v_code !~ '^[A-Z2-9]{8}$' then return; end if;   -- biçim bozuksa sessizce yok say

  -- Kod tahmini yapılamasın: deneme sayısı sınırlı (geçerli/geçersiz fark etmez)
  if public.rate_hit(v_me::text, 'referral', 5, 20) then
    raise exception 'Çok hızlı işlem yapıyorsunuz. Biraz bekleyin.';
  end if;

  -- Yalnız yeni hesap ve yalnız bir kez (satır kilitlenir; eşzamanlı iki çağrıdan biri kazanır)
  perform 1 from public.profiles
   where id = v_me and referred_by is null and created_at > now() - interval '7 days'
   for update;
  if not found then return; end if;

  select id into v_inviter from public.profiles where referral_code = v_code;
  if v_inviter is null or v_inviter = v_me then return; end if;   -- geçersiz kod ya da kendi kodu: sessiz

  update public.profiles set referred_by = v_inviter where id = v_me and referred_by is null;

  perform public.notify(v_inviter, 'davet_katildi',
    'Davetiniz ile biri katıldı',
    'Gönderdiğiniz davet bağlantısıyla Femoria''ya yeni biri katıldı. Teşekkür ederiz.',
    '/profil');
end $$;
revoke all on function public.apply_referral(text) from public, anon;
grant execute on function public.apply_referral(text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4) Yalnız sayı: davetimle katılanlar (kimlik dönmez)
-- ---------------------------------------------------------------------
create or replace function public.referral_count()
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.profiles where referred_by = auth.uid()
$$;
revoke all on function public.referral_count() from public, anon;
grant execute on function public.referral_count() to authenticated, service_role;
