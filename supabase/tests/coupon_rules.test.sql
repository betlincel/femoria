-- Kupon kuralları (migration 42) senaryo testi. Yerel PostgreSQL'de 1→42 migration'dan sonra çalıştırın:
--   psql -d <db> -v ON_ERROR_STOP=1 -f supabase/tests/coupon_rules.test.sql
-- Her kontrol bir assert'tür; başarısız olursa betik hata ile durur. Sonda "TUM KUPON KURAL TESTLERI GECTI" yazar.
\set ON_ERROR_STOP on
\pset tuples_only on
begin;
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-00000000000a','seller@x.com'),('00000000-0000-0000-0000-00000000000b','buyer@x.com'),('00000000-0000-0000-0000-00000000000c','buyer2@x.com');
insert into products(id,seller_id,title,category,price,status,moderation_status,approx_lat,approx_lng,city,district) values
 ('11111111-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','Ürün1','yemek',200,'satista','onaylandi',41,29,'İstanbul','Kadıköy'),
 ('11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000a','Ürün2','yemek',300,'satista','onaylandi',41,29,'İstanbul','Kadıköy');

do $$
declare
  s uuid := '00000000-0000-0000-0000-00000000000a'; b uuid := '00000000-0000-0000-0000-00000000000b';
  msg text; n int; r text; k uuid; cid uuid; ck uuid; oid uuid; conv uuid; u int;

begin
  -- ---- A) Kod uzunluğu / biçim (yalnız yeni kuponlar) ----
  begin insert into coupons(seller_id,code,type,value) values (s,'ABCD','yuzde',10); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg like '%5–20 karakter%', 'A1: 4 karakter reddedilmeli: ' || coalesce(msg, 'KABUL EDILDI');
  begin insert into coupons(seller_id,code,type,value) values (s,'ABCDEFGHIJKLMNOPQRSTU','yuzde',10); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg is not null, 'A2: 21 karakter reddedilmeli';
  begin insert into coupons(seller_id,code,type,value) values (s,'HOŞGELDİN','yuzde',10); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg is not null, 'A3: Türkçe karakter reddedilmeli';
  begin insert into coupons(seller_id,code,type,value) values (s,'-ABCDE','yuzde',10); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg is not null, 'A4: başta tire reddedilmeli';
  insert into coupons(seller_id,code,type,value) values (s,'abcde','yuzde',10) returning id into k;
  assert (select code from coupons where id = k) = 'ABCDE', 'A5: 5 karakter kabul + büyük harf';
  insert into coupons(seller_id,code,type,value) values (s,'YENI-MUSTERI-10','yuzde',10);
  insert into coupons(seller_id,code,type,value) values (s,'A2345678901234567890','yuzde',10);
  -- eski kupon (3 karakter) hâlâ güncellenebilir: tabloya doğrudan eski biçimle yazılır (tetikleyici kapalı), sonra active değişir
  alter table coupons disable trigger coupons_guard_trg;
  insert into coupons(seller_id,code,type,value) values (s,'OLD','yuzde',5) returning id into cid;
  alter table coupons enable trigger coupons_guard_trg;
  update coupons set active = false where id = cid; update coupons set active = true where id = cid;
  assert (select active from coupons where id = cid), 'A6: eski 3 karakterli kupon güncellenebilir';

  -- ---- B) Sabit tutar %50 tavanı (en ucuz ürün 200 TL -> en çok 100 TL) ----
  begin insert into coupons(seller_id,code,type,value) values (s,'TUTAR101','tutar',101); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg like '%en çok %50%', 'B1: 101 TL reddedilmeli: ' || coalesce(msg, 'KABUL');
  insert into coupons(seller_id,code,type,value) values (s,'TUTAR100','tutar',100);
  begin insert into coupons(seller_id,code,type,value,min_basket) values (s,'TUTARMB','tutar',60,100); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg like '%en çok %50%', 'B2: min_basket 100 -> en çok 50; 60 reddedilmeli: ' || coalesce(msg, 'KABUL');
  insert into coupons(seller_id,code,type,value,min_basket) values (s,'TUTARMB2','tutar',50,100);
  begin insert into coupons(seller_id,code,type,value) values (s,'YUZDE51','yuzde',51); msg := null;
  exception when others then msg := sqlerrm; end;
  assert msg is not null, 'B3: yüzde 51 reddedilmeli';

  -- ---- C) İade: sipariş + kullanım kaydı kur ----
  insert into conversations(product_id,buyer_id,seller_id) values ('11111111-0000-0000-0000-000000000001', b, s) returning id into conv;
  insert into coupons(seller_id,code,type,value,max_uses,per_user_limit) values (s,'IADE-TEST','yuzde',10,5,1) returning id into cid;
  for u in 1..5 loop
    insert into checkouts(id,buyer_id,total,status) values (gen_random_uuid(), b, 180, 'odendi') returning id into ck;
    insert into orders(id,conversation_id,product_id,buyer_id,seller_id,quantity,unit_price,delivery,created_by,checkout_id,coupon_id,discount_amount,payment_status,status,payout_status)
      values (gen_random_uuid(),conv,'11111111-0000-0000-0000-000000000001',b,s,1,200,'elden',b,ck,cid,20,'odendi','anlasildi','bekliyor');
    update coupons set used_count = used_count + 1 where id = cid;
    insert into coupon_redemptions(coupon_id,user_id,checkout_id,amount,status) values (cid,b,ck,20,'kullanildi');
  end loop;
  assert (select used_count from coupons where id = cid) = 5, 'C0: sayaç 5';
  -- iyzico iadesi yapılmadı (payment_status hâlâ odendi): hak verilmez
  select id into oid from orders where coupon_id = cid order by created_at, id limit 1;
  assert public.coupon_refund_order(oid, 'seller') = 'iade_yok', 'C1: iade tamamlanmadan hak verilmemeli';
  update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
  -- alıcının kendi iptali: hak verilmez
  assert public.coupon_refund_order(oid, 'buyer') = 'yetkisiz', 'C2: buyer yetkisiz';
  assert (select used_count from coupons where id = cid) = 5, 'C2b: sayaç değişmedi';
  -- satıcı iptali: hak geri
  assert public.coupon_refund_order(oid, 'seller') = 'geri_verildi', 'C3: satıcı iadesinde hak geri verilmeli';
  assert (select used_count from coupons where id = cid) = 4, 'C3b: sayaç 4';
  assert (select status from coupon_redemptions where checkout_id = (select checkout_id from orders where id = oid)) = 'iade', 'C3c: kayıt iade';
  -- idempotent
  assert public.coupon_refund_order(oid, 'auto') = 'zaten', 'C4: ikinci çağrı zaten';
  assert (select used_count from coupons where id = cid) = 4, 'C4b: sayaç yine 4';
  -- 2. ve 3. iade (30 günde 3 hak)
  for oid in select id from orders where coupon_id = cid and payment_status = 'odendi' order by created_at, id limit 2 loop
    update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
    assert public.coupon_refund_order(oid, 'auto') = 'geri_verildi', 'C5: 2./3. iadede hak geri';
  end loop;
  assert (select used_count from coupons where id = cid) = 2, 'C5b: sayaç 2';
  -- 4. iade: hak geri VERİLMEZ
  select id into oid from orders where coupon_id = cid and payment_status = 'odendi' order by created_at, id limit 1;
  update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
  assert public.coupon_refund_order(oid, 'seller') = 'limit', 'C6: 4. iadede limit';
  assert (select used_count from coupons where id = cid) = 2, 'C6b: sayaç 2 kaldı';
  assert (select status from coupon_redemptions where checkout_id = (select checkout_id from orders where id = oid)) = 'kullanildi', 'C6c: kayıt kullanıldı kaldı';
  assert public.coupon_refund_order(oid, 'seller') = 'zaten', 'C6d: tekrar çağrı zaten';
  -- 30 gün geçince yeniden verilir
  update coupon_refund_log set at = now() - interval '31 days' where user_id = b;
  select id into oid from orders where coupon_id = cid and payment_status = 'odendi' limit 1;
  update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
  assert public.coupon_refund_order(oid, 'seller') = 'geri_verildi', 'C7: 30 gün sonra tekrar geri verilir';
  -- sayaç 0'ın altına inmez
  update coupons set used_count = 0 where id = cid;
  select id into oid from orders where coupon_id = cid and payment_status = 'odendi' limit 1;
  update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
  perform public.coupon_refund_order(oid, 'seller');
  assert (select used_count from coupons where id = cid) = 0, 'C8: sayaç 0 altına inmez';

  -- ---- D) per_user_limit hakkı kullanıcıya döner ----
  insert into coupons(seller_id,code,type,value,per_user_limit) values (s,'LIMIT-1','yuzde',10,1) returning id into cid;
  insert into checkouts(id,buyer_id,total,status) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000c', 180, 'odendi') returning id into ck;
  insert into conversations(product_id,buyer_id,seller_id) values ('11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c', s) returning id into conv;
  insert into orders(id,conversation_id,product_id,buyer_id,seller_id,quantity,unit_price,delivery,created_by,checkout_id,coupon_id,discount_amount,payment_status,status,payout_status)
    values (gen_random_uuid(),conv,'11111111-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000c',s,1,200,'elden','00000000-0000-0000-0000-00000000000c',ck,cid,20,'odendi','anlasildi','bekliyor') returning id into oid;
  update coupons set used_count = 1 where id = cid;
  insert into coupon_redemptions(coupon_id,user_id,checkout_id,order_id,amount,status) values (cid,'00000000-0000-0000-0000-00000000000c',ck,oid,20,'kullanildi');
  update orders set payment_status='iade', status='iptal', payout_status='iade' where id = oid;
  perform public.coupon_refund_order(oid, 'seller');
  assert (select count(*) from coupon_redemptions where coupon_id = cid and user_id = '00000000-0000-0000-0000-00000000000c' and status in ('rezerve','kullanildi')) = 0,
    'D1: per_user_limit hakkı döndü (aktif kullanım yok)';
  -- ---- E) "İlk sipariş": iade edilen sipariş sayılmaz ----
  assert not public._has_completed_order('00000000-0000-0000-0000-00000000000c'), 'E1: yalnız iade edilmiş sipariş varsa hâlâ ilk sipariş';
  assert not public._has_completed_order(b), 'E2a: tüm siparişleri iade edilen alıcı hâlâ ilk sipariş';
  insert into orders(id,conversation_id,product_id,buyer_id,seller_id,quantity,unit_price,delivery,created_by,payment_status,status)
    values (gen_random_uuid(),(select id from conversations where buyer_id = b limit 1),'11111111-0000-0000-0000-000000000001',b,s,1,200,'elden',b,'odendi','anlasildi');
  assert public._has_completed_order(b), 'E2: iade edilmemiş ödenmiş sipariş varsa ilk sipariş değil';
  raise notice 'TUM KUPON KURAL TESTLERI GECTI';
end $$;
rollback;
