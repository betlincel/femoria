-- =====================================================================
-- Femoria — ÖDEME HESABI ZORUNLULUĞU (SUNUCU TARAFI)
--   Kural: satıcı, ödeme hesabını (profiles.payout_ready = true) bağlamadan YENİ ürün oluşturamaz ya da
--   taslak ürünü yayına alamaz. Daha önce yalnız istemcide (js/views/sat.js) uygulanıyordu.
--
--   • products_payout_required(): BEFORE INSERT OR UPDATE OF status. Hata: SQLSTATE 'FP001'
--     (istemci code === 'FP001' ya da mesaj metniyle yakalar).
--   • Kapsam: YALNIZ INSERT ve taslak -> yayın/inceleme geçişi. Yayındaki ürünün fiyat/stok/açıklama
--     düzenlemesi, moderasyon geçişleri (incelemede/reddedildi <-> satista) ETKİLENMEZ.
--   • Muaf: service_role/postgres (is_end_user() = false), yönetici, admin_moderate_product RPC'si
--     (femoria.mod_rpc = '1'). Mevcut ürünlere dokunulmaz (veri güncellemesi yok).
--   • Sıra: tetikleyici adı "products_a_payout", "products_a_moderation"dan sonra çalışır; moderasyon
--     yeni ürünü 'incelemede'ye çevirmiş olsa da kontrol INSERT'te duruma bakmaz, UPDATE'te OLD.status'a bakar.
--   • payout_ready koruması: profiles_protect (before insert or update, is_end_user) kullanıcının
--     payout_ready'yi değiştirmesini zaten engeller; bu dosya o korumanın yerinde olduğunu doğrular
--     (yoksa kurar) — bkz. bölüm 2.
--   Tekrar tekrar çalıştırılabilir.
-- =====================================================================

-- 1) Tetikleyici işlevi
create or replace function public.products_payout_required()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_check boolean := false;
begin
  -- Güvenilir yazım: service_role / postgres / yönetici / moderasyon RPC'si
  if (not public.is_end_user())
     or public.is_admin()
     or coalesce(current_setting('femoria.mod_rpc', true), '') = '1' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_check := new.status::text <> 'taslak';          -- taslak kaydı serbest; yayına/incelemeye girişte kontrol
  else
    -- yalnız taslaktan yayına/incelemeye geçiş
    v_check := old.status::text = 'taslak' and new.status::text in ('satista', 'incelemede', 'satildi');
  end if;

  if v_check and not coalesce((select p.payout_ready from public.profiles p where p.id = new.seller_id), false) then
    raise exception 'Ürün yayınlamadan önce ödeme hesabınızı bağlamanız gerekiyor.'
      using errcode = 'FP001', hint = 'odeme-hesabi';
  end if;
  return new;
end $$;

revoke execute on function public.products_payout_required() from public, anon, authenticated;

drop trigger if exists products_a_payout on public.products;
create trigger products_a_payout before insert or update of status on public.products
  for each row execute function public.products_payout_required();


-- 2) payout_ready'yi kullanıcı değiştiremesin (savunma): profiles_protect yoksa/eksikse kur.
--    (20261121000022 ile aynı davranış: INSERT'te false, UPDATE'te eski değer; yalnız service_role değiştirir.)
do $$
begin
  if not exists (select 1 from pg_trigger t
                  where t.tgrelid = 'public.profiles'::regclass and t.tgname = 'profiles_protect' and not t.tgisinternal) then
    create trigger profiles_protect before insert or update on public.profiles
      for each row execute function public.profiles_protect_columns();
  end if;
end $$;
