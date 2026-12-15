-- Güvenlik turu 3 senaryo testi. Yerel PostgreSQL'de (Supabase auth/storage yer tutucularıyla) 1→40 migration'dan sonra çalıştırın:
--   psql -d <db> -f supabase/tests/security_round3.test.sql   (beklenen çıktılar satır etiketlerinde yazılıdır)
\set ON_ERROR_STOP off
\pset tuples_only on
-- seed (postgres = privileged)
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-00000000000a','seller@x.com'),('00000000-0000-0000-0000-00000000000b','buyer@x.com'),('00000000-0000-0000-0000-00000000000c','buyer2@x.com');
select count(*) as profiles from profiles;
insert into products(id,seller_id,title,category,price,status,moderation_status,approx_lat,approx_lng,city,district) values
 ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Ürün1','yemek',200,'satista','onaylandi',41,29,'İstanbul','Kadıköy'),
 ('11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','Ürün2','yemek',300,'satista','onaylandi',41,29,'İstanbul','Kadıköy');
insert into coupons(seller_id,code,type,value) values ('00000000-0000-0000-0000-00000000000a','ABC123','yuzde',10);
-- 1) guess cost & attempts (service_role path coupon_quote)
select 'quote-wrong' , public.coupon_quote('00000000-0000-0000-0000-00000000000b','ZZZ999','[{"product_id":"11111111-0000-0000-0000-000000000001","qty":1,"unit":200}]');
select 'attempts after 1 wrong', count(*) from coupon_attempts;
select 'quote-ok', public.coupon_quote('00000000-0000-0000-0000-00000000000b','ABC123','[{"product_id":"11111111-0000-0000-0000-000000000001","qty":1,"unit":200}]');
select 'attempts', count(*) from coupon_attempts;
do $$ begin for i in 1..8 loop perform public.coupon_quote('00000000-0000-0000-0000-00000000000b','Q'||i,'[{"product_id":"11111111-0000-0000-0000-000000000001","qty":1,"unit":200}]'); end loop; end $$;
select 'blocked after 8', public.coupon_quote('00000000-0000-0000-0000-00000000000b','ABC123','[{"product_id":"11111111-0000-0000-0000-000000000001","qty":1,"unit":200}]');
-- 2) reserve + stale release
insert into checkouts(id,buyer_id,total,status,created_at) values ('22222222-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c',180,'bekliyor',now()-interval '4 hours');
select public.coupon_reserve((select id from coupons limit 1),'00000000-0000-0000-0000-00000000000c','22222222-0000-0000-0000-000000000001',20);
select 'used_count after reserve', used_count from coupons;
insert into checkouts(id,buyer_id,total,status) values ('22222222-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c',180,'bekliyor');
select public.coupon_reserve((select id from coupons limit 1),'00000000-0000-0000-0000-00000000000c','22222222-0000-0000-0000-000000000002',20);
select 'reserve after stale (should succeed), used_count', used_count from coupons;
select 'redemptions', status, count(*) from coupon_redemptions group by status;
-- 3) views throttle with header
select set_config('request.headers','{"cf-connecting-ip":"1.2.3.4"}',false);
do $$ begin for i in 1..5 loop perform public.track_product_view('11111111-0000-0000-0000-000000000001'); end loop; end $$;
select 'views same ip same product x5', views from product_view_counts;
select set_config('request.headers','{"cf-connecting-ip":"1.2.3.5"}',false);
select public.track_product_view('11111111-0000-0000-0000-000000000001');
select 'views second ip', views from product_view_counts;
-- 4) client errors
select public.log_client_error('fail for john@x.com token=abc123 call 05321234567','at x (https://a/b.js:1:2)','/urun/1?code=zzz','UA','ctx','sig-abc1');
select message, route from client_errors;
select public.log_client_error('other message','','/','','','sig-abc1');
select 'count after squat', count from client_errors where sig='sig-abc1';
select set_config('request.headers','{"cf-connecting-ip":"9.9.9.9"}',false);
do $$ declare i int; begin for i in 1..30 loop perform public.log_client_error('m'||i,'','/','','','sigsig'||i); end loop; end $$;
select 'errors from one ip (max 20 + 1)', count(*) from client_errors;
-- 5) events throttle
do $$ declare i int; begin for i in 1..130 loop insert into events(name,session_id,props) values ('x','s','{}'); end loop; end $$;
select 'events rows for ip (<=120)', count(*) from events;
-- 6) order secret divert
insert into conversations(product_id,buyer_id,seller_id) values ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a');
insert into orders(conversation_id,product_id,buyer_id,seller_id,quantity,unit_price,delivery,created_by) select id,product_id,buyer_id,seller_id,1,200,'elden',buyer_id from conversations;
update orders set iyzico_tx_id='TX123';
select 'orders col', iyzico_tx_id from orders; select 'secret', iyzico_tx_id from order_secrets;
-- 7) push constraint
select set_config('request.headers','',false);
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000b','https://evil.example.com/x/yyyyyyyyyyyy',repeat('a',87),repeat('b',22));
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000b','https://fcm.googleapis.com@evil.com/x/yyyyyyyyyyyy',repeat('a',87),repeat('b',22));
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000b','https://fcm.googleapis.com/fcm/send/yyyyyyyyyyyy',repeat('a',87),repeat('b',22));
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-00000000000b','https://updates.push.services.mozilla.com/wpush/v2/yyyyyyyy',repeat('a',87),repeat('b',22));
select 'push rows (expect 2)', count(*) from push_subscriptions;
-- 8) rejected photos
update products set status='reddedildi', photos=array['00000000-0000-0000-0000-00000000000a/x.jpg'], moderated_at=now()-interval '40 days' where id='11111111-0000-0000-0000-000000000002';
select 'purged rows', public.purge_rejected_product_photos();
select 'photos after', photos from products where id='11111111-0000-0000-0000-000000000002';
