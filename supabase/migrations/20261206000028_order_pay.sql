-- =====================================================================
-- Femoria — SOHBET SİPARİŞ KARTINDAN KARTLA ÖDEME (2026-12)
--   Sohbette "Siparişi gönder" ile açılmış (payment_status = 'yok') bir sipariş, satıcı sonradan ödeme hesabı
--   açtıysa alıcı tarafından aynı karttan KARTLA ödenebilir. Yeni çift sipariş OLUŞTURULMAZ: odeme Edge Function'ı
--   (mode "order_checkout") bu siparişi ödemeye bağlar, odeme-sonuc başarıda aynı siparişi 'odendi' yapar.
--
--   Tasarım: ödeme sürerken siparişin payment_status'u 'yok' KALIR (zamanlayıcının "bekliyor" süpürmeleri ve
--   başarısız ödemedeki "iptal" kuralı bu siparişi bozamasın); ödemeye bağlılık orders.checkout_id ile tutulur.
--     "Kilitli" = checkout_id dolu + o ödeme 'bekliyor' ya da 'odendi'. Başarısız ödemede bağ kaldırılır.
--   • claim_order_pay: siparişi atomik sahiplenir (satır kilidi): alıcı, durum, satıcı anlaşmış mı, ürün satışta mı,
--     satıcı ödeme alabiliyor mu, tutar sunucudaki unit_price*quantity ile eşleşiyor mu, ikinci eşzamanlı ödeme yok.
--   • release_order_pay_by_checkout: ödeme başarısız / süresi dolmuşsa bağı kaldırır (sipariş eski haline döner).
--   • orders_pay_guard: ödeme sürerken istemci (authenticated) siparişi iptal / teslim edildi yapamaz.
--   Yalnız service_role çağırır. Tekrar tekrar çalıştırılabilir. Mevcut migration'lar değişmez.
-- =====================================================================

create or replace function public.claim_order_pay(
  p_order_id uuid, p_buyer uuid, p_checkout_id uuid, p_total numeric, p_shipping jsonb)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype; v_status text; v_pay text;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.buyer_id <> p_buyer then raise exception 'SIPARIS: Sipariş bulunamadı'; end if;
  if o.payment_status = 'odendi' then raise exception 'SIPARIS: Bu sipariş zaten ödenmiş'; end if;
  if o.payment_status = 'iade' then raise exception 'SIPARIS: Bu siparişin ödemesi iade edilmiş'; end if;
  if o.payment_status <> 'yok' then raise exception 'SIPARIS: Bu sipariş kartla ödemeye uygun değil'; end if;
  if o.status = 'iptal' then raise exception 'SIPARIS: Bu sipariş iptal edilmiş'; end if;
  if o.status not in ('teklif', 'anlasildi') then raise exception 'SIPARIS: Bu sipariş artık ödemeye açık değil'; end if;
  -- Fiyatı alıcı tek başına yazmış olabilir: satıcı kartı onaylamadan (Anlaştık) kartla ödeme açılmaz
  if not o.seller_agreed then raise exception 'SIPARIS: Satıcı henüz "Anlaştık" demedi; önce satıcının onayını bekleyin'; end if;
  if o.delivery not in ('elden', 'kargo') then raise exception 'SIPARIS: Önce teslim şeklini (elden ya da kargo) netleştirin'; end if;
  if o.product_id is null then raise exception 'SIPARIS: Bu ürün satıcı tarafından kaldırıldı'; end if;
  if o.buyer_id = o.seller_id then raise exception 'SIPARIS: Kendi ürününüzü satın alamazsınız'; end if;

  -- Eşzamanlı / yarım kalmış ödeme: bağlı ödeme sürüyorsa (ya da ödenmiş ama işlenmemişse) ikincisi açılmaz
  if o.checkout_id is not null then
    select status into v_pay from public.checkouts where id = o.checkout_id;
    if v_pay in ('bekliyor', 'odendi') then
      raise exception 'SIPARIS: Bu sipariş için ödeme zaten başlatılmış. Yarım kaldıysa birkaç dakika sonra tekrar deneyin';
    end if;
  end if;

  if round(o.unit_price * o.quantity, 2) <> round(p_total, 2) then raise exception 'SIPARIS: Sipariş tutarı değişmiş; sayfayı yenileyin'; end if;
  if o.unit_price * o.quantity < 1 then raise exception 'SIPARIS: Ücretsiz / 1 TL altı siparişler online ödenemez; satıcıya yazın'; end if;

  select status::text into v_status from public.products where id = o.product_id;
  if v_status is distinct from 'satista' then raise exception 'SIPARIS: Bu ürün artık satışta değil'; end if;
  if not coalesce((select payout_ready from public.profiles where id = o.seller_id), false) then
    raise exception 'SIPARIS: Bu satıcı henüz online ödeme almıyor';
  end if;
  if public.is_blocked_between(o.buyer_id, o.seller_id) then raise exception 'SIPARIS: Bu satıcıyla alışveriş yapamazsınız'; end if;

  update public.orders
     set checkout_id = p_checkout_id,
         shipping_address = case when o.delivery = 'kargo' then p_shipping else o.shipping_address end
   where id = o.id
   returning * into o;
  return o;
end $$;

-- Ödeme başarısız / iptal / süresi doldu: sipariş ödemeden ayrılır, eski haline (kartla ödenebilir) döner
create or replace function public.release_order_pay_by_checkout(p_checkout_id uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.orders set checkout_id = null
   where checkout_id = p_checkout_id and payment_status = 'yok'
$$;

-- Ödeme sürerken (bağlı ödeme var, henüz 'odendi' değil) istemci siparişi iptal edemez / teslim edildi yapamaz.
-- Edge Function'lar (service_role) etkilenmez.
create or replace function public.orders_pay_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if old.checkout_id is not null and old.payment_status = 'yok'
     and new.status in ('iptal', 'teslim_edildi') and new.status is distinct from old.status
     and coalesce(auth.role(), '') <> 'service_role'
     and exists (select 1 from public.checkouts c where c.id = old.checkout_id and c.status in ('bekliyor', 'odendi')) then
    raise exception 'Bu siparişin kart ödemesi sürüyor; tamamlanana ya da süresi dolana kadar iptal edilemez';
  end if;
  return new;
end $$;
drop trigger if exists orders_pay_guard on public.orders;
create trigger orders_pay_guard before update on public.orders
  for each row execute function public.orders_pay_guard();

-- İzinler: yalnız service_role
revoke all on function public.claim_order_pay(uuid, uuid, uuid, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.release_order_pay_by_checkout(uuid) from public, anon, authenticated;
grant execute on function public.claim_order_pay(uuid, uuid, uuid, numeric, jsonb) to service_role;
grant execute on function public.release_order_pay_by_checkout(uuid) to service_role;
