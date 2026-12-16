-- =====================================================================
-- Femoria — onay kayıtları (consents): kullanıcının hangi metni, hangi SÜRÜMÜYLE, ne zaman onayladığı
--
-- Neden: profiles.kvkk_version / kvkk_accepted_at yalnız SON aydınlatma onayını tutar. Mesafeli satış / ön bilgilendirme
-- (her ödemede), satıcı sözleşmesi (ödeme hesabı bağlanırken) ve kullanım koşulları için kanıt niteliğinde, geriye
-- doğru silinmeyen, eklenebilir (append-only) bir kayıt gerekir. Sürümler js/legal.js (LEGAL_VERSION) ve js/kvkk.js (KVKK_VERSION).
--
--   record_consent(p_kind, p_version, p_ref): oturumdaki kullanıcı için kayıt ekler (aynı kind+version+ref ise tekrar yazmaz).
--   Kullanıcı kendi kayıtlarını okur; yönetici hepsini okur. Doğrudan INSERT/UPDATE/DELETE yok (yalnız işlev).
-- Tekrar çalıştırılabilir (idempotent). GERİ ALMA: drop function public.record_consent(text,text,uuid); drop table public.consents;
-- =====================================================================

create table if not exists public.consents (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('kvkk', 'kullanim_kosullari', 'mesafeli_satis', 'on_bilgilendirme', 'iade', 'satici_sozlesmesi')),
  version     text not null check (char_length(version) between 1 and 20),
  ref_id      uuid,                       -- ilgili sipariş/sepet kimliği (varsa)
  accepted_at timestamptz not null default now()
);

create unique index if not exists consents_user_kind_version_ref_uniq
  on public.consents (user_id, kind, version, coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists consents_user_idx on public.consents (user_id, accepted_at desc);

alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;

drop policy if exists consents_select_own on public.consents;
create policy consents_select_own on public.consents for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create or replace function public.record_consent(p_kind text, p_version text, p_ref uuid default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Oturum gerekli' using errcode = '28000'; end if;
  if p_kind not in ('kvkk', 'kullanim_kosullari', 'mesafeli_satis', 'on_bilgilendirme', 'iade', 'satici_sozlesmesi') then
    raise exception 'Geçersiz onay türü' using errcode = '22023';
  end if;
  if p_version is null or char_length(p_version) not between 1 and 20 then
    raise exception 'Geçersiz sürüm' using errcode = '22023';
  end if;
  insert into public.consents (user_id, kind, version, ref_id) values (v_uid, p_kind, p_version, p_ref)
  on conflict do nothing;
end $$;

revoke all on function public.record_consent(text, text, uuid) from public, anon;
grant execute on function public.record_consent(text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Aydınlatma (KVKK) onayı zaten profiles.kvkk_version/kvkk_accepted_at'e yazılıyor (kayıtta ve onay ekranında).
-- Her yeni değer consents'e de düşsün (giriş/kayıt ekranına dokunmadan): tetikleyici + mevcut kayıtların taşınması.
-- ---------------------------------------------------------------------
create or replace function public.profiles_consent_log()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.kvkk_version is not null and new.kvkk_accepted_at is not null
     and (tg_op = 'INSERT' or new.kvkk_version is distinct from old.kvkk_version or new.kvkk_accepted_at is distinct from old.kvkk_accepted_at) then
    insert into public.consents (user_id, kind, version, accepted_at)
    values (new.id, 'kvkk', left(new.kvkk_version, 20), new.kvkk_accepted_at)
    on conflict do nothing;
  end if;
  return null;
end $$;

drop trigger if exists profiles_a_consent_log on public.profiles;
create trigger profiles_a_consent_log after insert or update of kvkk_version, kvkk_accepted_at on public.profiles
  for each row execute function public.profiles_consent_log();

insert into public.consents (user_id, kind, version, accepted_at)
select id, 'kvkk', left(kvkk_version, 20), kvkk_accepted_at from public.profiles
where kvkk_version is not null and kvkk_accepted_at is not null
on conflict do nothing;
