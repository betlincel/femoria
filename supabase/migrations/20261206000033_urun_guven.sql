-- Ürün sayfası güven bilgisi: satıcının ortalama yanıt süresi.
-- Yalnızca toplu, kişisel olmayan bir sayı döner (dakika); örnek sayısı yetersizse null.
-- Tekrar tekrar çalıştırılabilir; tablo/RLS değişmez.
create or replace function public.seller_response_time(p_seller uuid)
returns json language sql stable security definer set search_path = public, pg_temp as $$
  with first_buyer as (
    select m.conversation_id, min(m.created_at) as t
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
     where c.seller_id = p_seller and m.sender_id = c.buyer_id
       and m.created_at > now() - interval '90 days'
     group by m.conversation_id
  ), replies as (
    select fb.conversation_id,
           extract(epoch from (min(m.created_at) - fb.t)) / 60.0 as minutes
      from first_buyer fb
      join public.messages m on m.conversation_id = fb.conversation_id
       and m.sender_id = p_seller and m.created_at > fb.t
     group by fb.conversation_id, fb.t
  )
  select json_build_object(
    'samples', count(*),
    'median_minutes', case when count(*) >= 3
      then round((percentile_cont(0.5) within group (order by minutes))::numeric) end
  ) from replies;
$$;
revoke all on function public.seller_response_time(uuid) from public;
grant execute on function public.seller_response_time(uuid) to anon, authenticated;
