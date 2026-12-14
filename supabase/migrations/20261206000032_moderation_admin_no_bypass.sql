-- =====================================================================
-- Femoria — ÜRÜN MODERASYONU: YÖNETİCİ MUAFİYETİNİN KALDIRILMASI
--   Sorun: products_moderation() yöneticiyi (is_admin()) tümden muaf tutuyordu; yönetici hesabıyla eklenen
--   ürün denetime girmeden 'satista' + 'onaylandi' oluyordu.
--   Çözüm:
--     • Yönetici KENDİ ürününde (seller_id = auth.uid()) son kullanıcı gibi davranılır: yeni ürün 'incelemede'
--       başlar, içerik değişince yeniden incelemeye girer.
--     • Yönetici BAŞKASININ ürününde ayrıcalıklı kalır (kaldırma, yönetim işlemleri).
--     • Yönetici onayı/reddi yalnız admin_moderate_product ile: RPC işlem-yerel 'femoria.mod_rpc' bayrağını
--       kurar, tetikleyici yalnız o bayrakla yöneticiyi kendi ürününde de ayrıcalıklı sayar.
--   Mevcut ürünlere DOKUNULMAZ (veri güncellemesi yok). Tekrar tekrar çalıştırılabilir. 31 değiştirilmedi.
-- =====================================================================

-- 1) Tetikleyici
create or replace function public.products_moderation()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_priv    boolean := (not public.is_end_user())
                       or (public.is_admin()
                           and (auth.uid() is distinct from new.seller_id
                                or coalesce(current_setting('femoria.mod_rpc', true), '') = '1'));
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

-- 2) Yönetici kararı RPC'si
create or replace function public.admin_moderate_product(p_id uuid, p_decision text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.products;
  v_reason text := nullif(btrim(left(coalesce(p_reason, ''), 500)), '');
  v_new text;
begin
  perform public.admin_guard();
  perform set_config('femoria.mod_rpc', '1', true);   -- yalnız bu işlem: tetikleyici yönetici kararını ayrıcalıklı sayar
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
  perform set_config('femoria.mod_rpc', '', true);
  return jsonb_build_object('status', r.status, 'moderation_status', r.moderation_status);
end $$;

revoke all on function public.admin_moderate_product(uuid, text, text) from public, anon;
grant execute on function public.admin_moderate_product(uuid, text, text) to authenticated;
revoke execute on function public.products_moderation() from public, anon, authenticated;
