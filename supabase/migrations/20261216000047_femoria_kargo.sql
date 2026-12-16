-- =====================================================================
-- Femoria — ARACILI KARGO (ara model): satıcı alıcının adresini GÖRMEZ
--   Akış: ödeme -> satıcı "Paketi hazırladım" -> yönetici kargo firmasında gönderi açar, "gönderi kodu"nu girer ->
--         satıcı kodla şubeye bırakır, "Şubeye bıraktım" der (sipariş "kargoda") -> yönetici takip numarasını ekler.
--   • order_addresses: alıcı adresi ayrı tablo; yalnız ALICI ve YÖNETİCİ okur (satıcı okuyamaz).
--     orders.shipping_address, tetikleyiciyle order_addresses'e taşınır ve orders'ta hep NULL kalır
--     (odeme Edge Function'ı ve order_pay aynı şekilde yazmaya devam eder; mevcut kayıtlar geri doldurulur).
--   • orders: pack_ready_at, drop_company, drop_code, drop_set_at, drop_confirmed_at
--   • RPC: mark_pack_ready, confirm_dropoff (satıcı); admin_shipments, admin_set_dropoff, admin_set_tracking (yönetici)
--   • set_shipment: kargo ile teslimde satıcı artık kendi takip numarasını giremez (elden teslim aynen çalışır).
--   Tekrar tekrar çalıştırılabilir.
-- =====================================================================

-- 1) Adres tablosu
create table if not exists public.order_addresses (
  order_id   uuid primary key references public.orders(id) on delete cascade deferrable initially deferred,
  buyer_id   uuid not null,
  address    jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.order_addresses enable row level security;
revoke all on public.order_addresses from anon, authenticated;
grant select on public.order_addresses to authenticated;
drop policy if exists "order_addresses: alıcı ve yönetici okur" on public.order_addresses;
create policy "order_addresses: alıcı ve yönetici okur" on public.order_addresses for select to authenticated
  using (buyer_id = auth.uid() or public.is_admin());

-- 2) orders.shipping_address -> order_addresses (her yazımda)
create or replace function public.orders_move_address() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.shipping_address is not null then
    insert into public.order_addresses (order_id, buyer_id, address)
    values (new.id, new.buyer_id, new.shipping_address)
    on conflict (order_id) do update set address = excluded.address;
    new.shipping_address := null;
  end if;
  return new;
end $$;
revoke execute on function public.orders_move_address() from public, anon, authenticated;
drop trigger if exists orders_a1_move_address on public.orders;
create trigger orders_a1_move_address before insert or update of shipping_address on public.orders
  for each row execute function public.orders_move_address();

-- mevcut kayıtlar
insert into public.order_addresses (order_id, buyer_id, address)
  select id, buyer_id, shipping_address from public.orders where shipping_address is not null
  on conflict (order_id) do nothing;
update public.orders set shipping_address = null where shipping_address is not null;

-- 3) Gönderim alanları
alter table public.orders add column if not exists pack_ready_at     timestamptz;
alter table public.orders add column if not exists drop_company      text check (char_length(drop_company) <= 60);
alter table public.orders add column if not exists drop_code         text check (char_length(drop_code) <= 60);
alter table public.orders add column if not exists drop_set_at       timestamptz;
alter table public.orders add column if not exists drop_confirmed_at timestamptz;

-- 4) Satıcı: paketi hazırladım
create or replace function public.mark_pack_ready(p_order_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.seller_id <> auth.uid() then raise exception 'Sipariş bulunamadı'; end if;
  if o.delivery <> 'kargo' or o.payment_status <> 'odendi' or o.status <> 'anlasildi' or o.payout_status <> 'bekliyor'
     or coalesce(o.shipping_status, 'hazirlaniyor') <> 'hazirlaniyor' then
    raise exception 'Bu sipariş için paket hazırlandı olarak işaretlenemez';
  end if;
  update public.orders set pack_ready_at = coalesce(pack_ready_at, now()) where id = o.id;
end $$;
revoke execute on function public.mark_pack_ready(uuid) from public, anon;
grant execute on function public.mark_pack_ready(uuid) to authenticated;

-- 5) Satıcı: şubeye bıraktım (sipariş "kargoda" olur; alıcıya mevcut tetikleyici bildirir)
create or replace function public.confirm_dropoff(p_order_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.seller_id <> auth.uid() then raise exception 'Sipariş bulunamadı'; end if;
  if o.delivery <> 'kargo' or o.payment_status <> 'odendi' or o.status <> 'anlasildi' or o.payout_status <> 'bekliyor'
     or coalesce(o.shipping_status, 'hazirlaniyor') <> 'hazirlaniyor' then
    raise exception 'Bu sipariş için şubeye bırakma onaylanamaz';
  end if;
  if o.drop_code is null then raise exception 'Gönderi kodu henüz hazır değil. Femoria ekibi kodu eklediğinde bildirim alırsınız.'; end if;
  update public.orders
     set shipping_status = 'kargoda', cargo_company = o.drop_company, shipped_at = coalesce(shipped_at, now()), drop_confirmed_at = now()
   where id = o.id;
  perform public.post_system_note(o.conversation_id, format('Ürün kargo şubesine bırakıldı (%s). Takip numarası eklenince bildirim alırsınız.', coalesce(o.drop_company, 'kargo')));
end $$;
revoke execute on function public.confirm_dropoff(uuid) from public, anon;
grant execute on function public.confirm_dropoff(uuid) to authenticated;

-- 6) set_shipment: kargo ile teslimde satıcı takip numarası giremez (adresi bilmez; gönderiyi Femoria açar)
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
  if o.delivery = 'kargo' then
    raise exception 'Kargo gönderisini Femoria hazırlar: "Paketi hazırladım" deyin, gönderi kodunu bekleyin.';
  end if;
  update public.orders
     set shipping_status = 'kargoda', cargo_company = nullif(trim(p_company), ''),
         tracking_no = nullif(trim(p_tracking), ''), shipped_at = coalesce(shipped_at, now())
   where id = o.id;
  perform public.post_system_note(o.conversation_id, 'Satıcı ürünü teslime hazırladı. Teslim aldığınızda "Teslim aldım" deyin.');
end $$;

-- 7) Yönetici: gönderim listesi (adres YALNIZ burada, yöneticiye döner)
create or replace function public.admin_shipments(p_status text default 'bekleyen')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_at) from (
    select o.id, o.quantity, o.shipping_status, o.cargo_company, o.tracking_no, o.paid_at,
           o.pack_ready_at, o.drop_company, o.drop_code, o.drop_set_at, o.drop_confirmed_at,
           coalesce(o.item_title, p.title, c.product_title, 'Ürün') as product_title,
           sp.full_name as seller_name, bp.full_name as buyer_name,
           a.address, coalesce(o.pack_ready_at, o.paid_at) as sort_at
      from public.orders o
      left join public.products p on p.id = o.product_id
      left join public.conversations c on c.id = o.conversation_id
      left join public.profiles sp on sp.id = o.seller_id
      left join public.profiles bp on bp.id = o.buyer_id
      left join public.order_addresses a on a.order_id = o.id
     where o.delivery = 'kargo' and o.payment_status = 'odendi' and o.status = 'anlasildi'
       and ((p_status = 'bekleyen' and coalesce(o.shipping_status, 'hazirlaniyor') = 'hazirlaniyor')
         or (p_status = 'yolda' and o.shipping_status = 'kargoda'))
     limit 200) x), '[]'::jsonb);
end $$;
revoke execute on function public.admin_shipments(text) from public, anon;
grant execute on function public.admin_shipments(text) to authenticated;

-- 8) Yönetici: kargo firması + gönderi kodu gir -> satıcıya bildirim
create or replace function public.admin_set_dropoff(p_order_id uuid, p_company text, p_code text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype; v_c text := nullif(btrim(coalesce(p_company, '')), ''); v_k text := nullif(btrim(coalesce(p_code, '')), '');
begin
  perform public.admin_guard();
  if v_c is null or v_k is null then raise exception 'Kargo firması ve gönderi kodu gerekli'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Sipariş bulunamadı'; end if;
  if o.delivery <> 'kargo' or o.payment_status <> 'odendi' or o.status <> 'anlasildi'
     or coalesce(o.shipping_status, 'hazirlaniyor') <> 'hazirlaniyor' then
    raise exception 'Bu sipariş için gönderi kodu eklenemez';
  end if;
  update public.orders set drop_company = left(v_c, 60), drop_code = left(v_k, 60), drop_set_at = now() where id = o.id;
  perform public._admin_audit(auth.uid(), 'shipment_dropoff', 'order', o.id::text, null,
    jsonb_build_object('company', v_c, 'seller_id', o.seller_id));
  perform public.notify(o.seller_id, 'yeni_siparis', 'Paketinizi şubeye bırakabilirsiniz',
    format('%s şubesine gidip gönderi kodunu söyleyin: %s. Bırakınca uygulamadan "Şubeye bıraktım" deyin.', left(v_c, 60), left(v_k, 60)),
    '/siparislerim?sekme=satislarim');
end $$;
revoke execute on function public.admin_set_dropoff(uuid, text, text) from public, anon;
grant execute on function public.admin_set_dropoff(uuid, text, text) to authenticated;

-- 9) Yönetici: takip numarası ekle -> alıcıya bildirim
create or replace function public.admin_set_tracking(p_order_id uuid, p_tracking text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype; v_t text := nullif(btrim(coalesce(p_tracking, '')), '');
begin
  perform public.admin_guard();
  if v_t is null then raise exception 'Takip numarası gerekli'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Sipariş bulunamadı'; end if;
  if o.delivery <> 'kargo' or o.shipping_status <> 'kargoda' or o.status <> 'anlasildi' then
    raise exception 'Takip numarası yalnız kargodaki siparişe eklenir';
  end if;
  update public.orders set tracking_no = left(v_t, 60) where id = o.id;
  perform public._admin_audit(auth.uid(), 'shipment_tracking', 'order', o.id::text, null, jsonb_build_object('buyer_id', o.buyer_id));
  perform public.notify(o.buyer_id, 'kargoda', 'Takip numaranız hazır',
    format('Siparişiniz yolda: %s, takip no %s.', coalesce(o.cargo_company, 'Kargo'), left(v_t, 60)), '/siparis/' || o.id);
end $$;
revoke execute on function public.admin_set_tracking(uuid, text) from public, anon;
grant execute on function public.admin_set_tracking(uuid, text) to authenticated;
