-- Disposable integrated order lifecycle regression. Never run against production.
-- Requires the existing guest-order fixture and forward migration 0029,
-- then extends only the disposable fixture for 0020/0028 staff authorization.
\set ON_ERROR_STOP on
begin;
do $$
begin
  if current_database() <> 'zeemark_test'
     or to_regclass('auth.users') is not null
     or exists(select 1 from public.orders) then
    raise exception 'Refusing to run outside the empty disposable guest-order fixture';
  end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key, raw_app_meta_data jsonb, raw_user_meta_data jsonb);
alter table public.orders add column updated_at timestamptz not null default now();
alter table public.orders add unique (country_code,id);
\i database/migrations/0020_audited_customer_order_status.sql
\i staff-candidate/supabase/migrations/20261220125500_0028_staff_order_actor_authorization.sql

do $$
declare
  fixture_supplier_id uuid := gen_random_uuid();
  fixture_product_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  manager_id uuid := gen_random_uuid();
  customer_id uuid := gen_random_uuid();
  eg_admin_id uuid := gen_random_uuid();
  k text := 'lifecycle-' || gen_random_uuid()::text;
  addr jsonb := '{"line1":"Fixture Street","city":"Beirut"}';
  lines jsonb;
  created jsonb;
  replay jsonb;
  oid uuid;
  event_statuses text[];
begin
  insert into auth.users values
    (admin_id,'{"role":"catalog_admin","country_code":"LB"}','{}'),
    (manager_id,'{"role":"supplier_manager","country_code":"LB"}','{}'),
    (customer_id,'{"role":"customer","country_code":"LB"}','{"role":"catalog_admin","country_code":"LB"}'),
    (eg_admin_id,'{"role":"catalog_admin","country_code":"EG"}','{}');

  insert into public.suppliers(id,country_code,status) values(fixture_supplier_id,'LB','approved');
  insert into public.products(id,country_code,title,currency,supplier_id,supplier_cost_minor,delivery_cost_minor,review_status,availability,published_at)
    values(fixture_product_id,'LB','Synthetic one-piece product','USD',fixture_supplier_id,100,0,'approved','in_stock',now());
  insert into public.product_price_rules(country_code,product_id,customer_price_minor,currency)
    values('LB',fixture_product_id,150,'USD');
  lines := jsonb_build_array(jsonb_build_object('productId',fixture_product_id,'quantity',1));
  created := public.create_guest_order_request('LB','Fixture Customer','fixture@example.com','+961000000',addr,k,lines);
  oid := (created->>'id')::uuid;
  if created->>'status' is distinct from 'awaiting_supplier_confirmation'
     or (created->>'total_minor')::bigint is distinct from 150::bigint
     or oid is null then raise exception 'FAIL: initial order request'; end if;

  begin
    perform public.record_staff_order_status('LB',oid,customer_id,'accepted','Unauthorized synthetic test');
    raise exception 'FAIL: customer changed order status';
  exception when insufficient_privilege then null; end;
  begin
    perform public.record_staff_order_status('LB',oid,eg_admin_id,'accepted','Cross country synthetic test');
    raise exception 'FAIL: EG administrator changed LB order';
  exception when insufficient_privilege then null; end;
  begin
    perform public.record_staff_order_status('LB',oid,admin_id,'fulfilled','Illegal direct fulfilment');
    raise exception 'FAIL: illegal direct fulfilment';
  exception when raise_exception then
    if sqlerrm <> 'Order status transition is not allowed' then raise; end if;
  end;
  if exists(select 1 from public.order_status_events where order_id=oid)
     or (select status from public.orders where id=oid) <> 'awaiting_supplier_confirmation' then
    raise exception 'FAIL: rejected operations changed order/audit';
  end if;

  perform public.record_staff_order_status('LB',oid,manager_id,'partially_accepted','Synthetic partial confirmation');
  perform public.record_staff_order_status('LB',oid,admin_id,'accepted','Synthetic staff acceptance');
  perform public.record_staff_order_status('LB',oid,manager_id,'fulfilling','Synthetic fulfilment state');
  perform public.record_staff_order_status('LB',oid,manager_id,'fulfilled','Synthetic fulfilment complete');
  if (select status from public.orders where id=oid) is distinct from 'fulfilled'
     or (select count(*) from public.order_status_events where order_id=oid and country_code='LB') <> 4
     or (select count(*) from public.order_status_events where order_id=oid and actor_id=manager_id) <> 3
     or not exists(select 1 from public.order_status_events where order_id=oid and actor_id=admin_id and previous_status='partially_accepted' and new_status='accepted')
     or not exists(select 1 from public.order_status_events where order_id=oid and previous_status='awaiting_supplier_confirmation' and new_status='partially_accepted')
     or not exists(select 1 from public.order_status_events where order_id=oid and previous_status='accepted' and new_status='fulfilling')
     or not exists(select 1 from public.order_status_events where order_id=oid and previous_status='fulfilling' and new_status='fulfilled') then
    raise exception 'FAIL: lifecycle or audit chain';
  end if;

  update public.product_price_rules set customer_price_minor=999 where product_price_rules.product_id=fixture_product_id;
  replay := public.create_guest_order_request('LB',' Fixture Customer ','FIXTURE@example.com','+961000000',addr,k,lines);
  if replay->>'id' is distinct from created->>'id' or replay->>'order_reference' is distinct from created->>'order_reference'
     or replay->>'status' is distinct from 'fulfilled' or replay->>'total_minor' is distinct from created->>'total_minor'
     or (select count(*) from public.order_items where order_id=oid and quantity=1 and retail_unit_price_minor=150 and supplier_unit_cost_minor=100) <> 1 then
    raise exception 'FAIL: retry or price snapshot after fulfilment';
  end if;
  begin
    perform public.create_guest_order_request('LB','Fixture Customer','other@example.com','+961000000',addr,k,lines);
    raise exception 'FAIL: conflicting payload accepted after fulfilment';
  exception when sqlstate '22023' then
    if sqlerrm <> 'Request key already used for a different order request' then raise; end if;
  end;
  if (select count(*) from public.orders where idempotency_key=k) <> 1
     or (select count(*) from public.order_status_events where order_id=oid) <> 4 then
    raise exception 'FAIL: duplicate or changed audit records';
  end if;
  raise notice 'PASS: one-piece guest request, three unauthorized/illegal denials, four audited transitions to fulfilled, unchanged price snapshot and exact/conflicting retry';
end $$;
rollback;
