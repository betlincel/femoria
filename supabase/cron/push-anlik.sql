-- =====================================================================
-- Femoria — ANLIK web push tetikleyicisi (İSTEĞE BAĞLI; bir kez, SQL Editor'de çalıştırın)
--   Yeni bir bildirim eklenince, kullanıcının push aboneliği varsa push-gonder işlevini çağırır.
--   Bu olmadan da push çalışır: zamanlayici 5 dakikada bir kuyruğu gönderir (en geç 5 dk gecikme).
--
-- Bu dosya bir migration DEĞİLDİR; gizli değer İÇERMEZ. Değerler Vault'tan çalışma anında okunur:
--   'femoria_project_url'        (zamanlayici-schedule.sql / purge-schedule.sql ile zaten tanımlı)
--   'femoria_zamanlayici_secret' (zamanlayici-schedule.sql ile tanımlı; ZAMANLAYICI_SECRET ile aynı)
-- Önce: pg_net açık, `supabase functions deploy push-gonder --no-verify-jwt`, VAPID_* secret'ları tanımlı.
-- Güvenlik: işlev SECURITY DEFINER, istemciye kapalı; hata verirse bildirim eklemeyi ASLA engellemez.
-- Kaldırmak için: drop trigger notifications_push_ping on public.notifications;
-- =====================================================================

create extension if not exists pg_net;

create or replace function public.notifications_push_ping()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_url text; v_secret text;
begin
  if new.user_id is null or new.push_sent_at is not null then return null; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return null; end if;
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'femoria_project_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'femoria_zamanlayici_secret' limit 1;
  if v_url is null or v_secret is null then return null; end if;
  perform net.http_post(
    url     := v_url || '/functions/v1/push-gonder',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body    := jsonb_build_object('notification_id', new.id),
    timeout_milliseconds := 10000);
  return null;
exception when others then
  return null;   -- push başarısız olsa da bildirimin kendisi kaydedilir; zamanlayici yedek olarak gönderir
end $$;
revoke execute on function public.notifications_push_ping() from public, anon, authenticated;

drop trigger if exists notifications_push_ping on public.notifications;
create trigger notifications_push_ping after insert on public.notifications
  for each row execute function public.notifications_push_ping();
