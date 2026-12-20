-- DRAFT TEST ONLY: use a disposable PostgreSQL database, never production.
-- Pinned main: d0b54bfbec7963c593d782b29873c674b8026edc
-- Prerequisites: database/tests/guest_order_request_country_lock_setup.sql,
-- then database/migrations/0024_guest_order_request_country_lock.sql.
-- Expected contract for a future forward migration: exact normalized replay
-- returns original id; conflicting payload is rejected with SQLSTATE 22023
-- and message 'Request key already used for a different order request'.
-- No migration or application behavior change is included in this draft.
\set ON_ERROR_STOP on
begin;
do $$
declare
  s uuid := gen_random_uuid();
  p uuid := gen_random_uuid();
  q uuid := gen_random_uuid();
  k text := 'idempotency-regression-' || gen_random_uuid()::text;
  a jsonb := '{"line1":"Fixture Street","city":"Beirut"}';
  l jsonb;
  original jsonb;
  replay jsonb;
  changed record;
  conflicts integer := 0;
  accepted_changes text[] := array[]::text[];
begin
  insert into public.suppliers(id,country_code,status) values(s,'LB','approved');
  insert into public.products(id,country_code,title,currency,supplier_id,supplier_cost_minor,delivery_cost_minor,review_status,availability,published_at)
    values(p,'LB','Synthetic fixture A','USD',s,100,0,'approved','in_stock',now()),
          (q,'LB','Synthetic fixture B','USD',s,200,0,'approved','in_stock',now());
  insert into public.product_price_rules(country_code,product_id,customer_price_minor,currency)
    values('LB',p,150,'USD'),('LB',q,300,'USD');
  l := jsonb_build_array(jsonb_build_object('productId',p,'quantity',1),jsonb_build_object('productId',q,'quantity',2));
  original := public.create_guest_order_request('LB','Fixture Customer','fixture@example.com','+961000000',a,k,l);
  replay := public.create_guest_order_request('LB',' Fixture Customer ','FIXTURE@example.com',' +961000000 ',a,k,l);
  if replay->>'id' is distinct from original->>'id' then raise exception 'FAIL: normalized exact replay changed order ID'; end if;
  replay := public.create_guest_order_request('LB','Fixture Customer','fixture@example.com','+961000000',a,k,jsonb_build_array(l->1,l->0));
  if replay->>'id' is distinct from original->>'id' then raise exception 'FAIL: equivalent reordered lines changed order ID'; end if;
  -- A price change after acceptance must not turn an exact retry into a new order.
  update public.product_price_rules set customer_price_minor=999 where product_id=p;
  replay := public.create_guest_order_request('LB','Fixture Customer','fixture@example.com','+961000000',a,k,l);
  if replay->>'id' is distinct from original->>'id' or replay->>'total_minor' is distinct from original->>'total_minor' then
    raise exception 'FAIL: exact retry lost original price snapshot';
  end if;
  for changed in select * from (values
    ('quantity','Fixture Customer','fixture@example.com','+961000000',a,jsonb_set(l,'{0,quantity}','2')),
    ('removed product','Fixture Customer','fixture@example.com','+961000000',a,jsonb_build_array(l->0)),
    ('duplicate product','Fixture Customer','fixture@example.com','+961000000',a,jsonb_build_array(l->0,l->0)),
    ('name','Other Customer','fixture@example.com','+961000000',a,l),
    ('email','Fixture Customer','other@example.com','+961000000',a,l),
    ('phone','Fixture Customer','fixture@example.com','+961111111',a,l),
    ('address','Fixture Customer','fixture@example.com','+961000000',jsonb_set(a,'{city}','"Tripoli"'),l)
  ) as cases(label,customer_name,email,phone,address,lines)
  loop
    begin
      perform public.create_guest_order_request('LB',changed.customer_name,changed.email,changed.phone,changed.address,k,changed.lines);
      accepted_changes := array_append(accepted_changes,changed.label);
    exception when sqlstate '22023' then
      if sqlerrm <> 'Request key already used for a different order request' then raise; end if;
      conflicts := conflicts + 1;
    end;
  end loop;
  if cardinality(accepted_changes) > 0 then raise exception 'FAIL: accepted conflicting replays: %',accepted_changes; end if;
  if conflicts <> 7 then raise exception 'FAIL: expected 7 conflicts, got %', conflicts; end if;
  if (select count(*) from public.orders where country_code='LB' and idempotency_key=k) <> 1 then raise exception 'FAIL: duplicate order'; end if;
  if (select count(*) from public.order_items where order_id=(original->>'id')::uuid) <> 2 then raise exception 'FAIL: original order items changed'; end if;
  raise notice 'PASS: exact replay, normalized replay, reordered lines, immutable total, seven conflicts and unchanged row counts';
end $$;
rollback;
