-- Yorumlar ürüne bağlanır: ürün sayfasında o ürünün yorumları gösterilebilsin.
alter table public.reviews add column if not exists product_id uuid references public.products (id) on delete set null;
create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);

-- Eski yorumlar: siparişteki üründen doldur
update public.reviews r set product_id = o.product_id
  from public.orders o where o.id = r.order_id and r.product_id is null;

create or replace function public.reviews_fill()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = new.order_id;
  if not found or o.buyer_id <> new.reviewer_id or o.status <> 'teslim_edildi' then
    raise exception 'Yalnızca teslim aldığınız siparişi puanlayabilirsiniz';
  end if;
  new.seller_id := o.seller_id;
  new.product_id := o.product_id;
  new.product_title := coalesce((select title from public.products where id = o.product_id),
                                (select product_title from public.conversations where id = o.conversation_id));
  new.comment := nullif(trim(new.comment), '');
  new.created_at := now();
  return new;
end $$;
