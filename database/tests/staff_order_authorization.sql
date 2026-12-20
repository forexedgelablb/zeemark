-- ZEEMARK draft regression only; never execute against production or shared staging.
-- Run from the repository root against a NEW disposable PostgreSQL database
-- named zeemark_test_* with an owner capable of creating the fixture roles.
-- Baseline: main d0b54bfbec7963c593d782b29873c674b8026edc;
-- migration 0020 blob 2651572a6cbdbcc5f891e31cfe9aec24b7410574.
-- For a future fix, insert the new forward migration after the baseline \i.
-- Contract: only a CURRENT catalog_admin or supplier_manager with matching
-- trusted app_metadata.country_code may change order state; deny with 42501.
-- This uses synthetic tables, not the full production migration stream.
\set ON_ERROR_STOP on
begin;
do $$
begin
  if current_database() !~ '^zeemark_test_' or
     to_regclass('auth.users') is not null or
     to_regclass('public.orders') is not null then
    raise exception 'Refusing to run outside an empty zeemark_test_* database';
  end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key, raw_app_meta_data jsonb, raw_user_meta_data jsonb);
create table public.orders(country_code char(2) not null, id uuid not null,
  status text not null, updated_at timestamptz not null default now(), primary key(country_code,id));
\i database/migrations/0020_audited_customer_order_status.sql
-- Insert future forward migration here for the green run; never edit 0020 in place.
do $$
declare
  c record;
  actor uuid;
  fixture_order uuid;
  denied boolean;
  failures text[] := array[]::text[];
  passed_count integer := 0;
  answer jsonb;
begin
  if has_function_privilege('anon','public.record_staff_order_status(text,uuid,uuid,text,text)','EXECUTE') or
     has_function_privilege('authenticated','public.record_staff_order_status(text,uuid,uuid,text,text)','EXECUTE') or
     not has_function_privilege('service_role','public.record_staff_order_status(text,uuid,uuid,text,text)','EXECUTE') then
    raise exception 'FAIL: RPC grants changed';
  end if;
  for c in select * from (values
    ('LB administrator','{"role":"catalog_admin","country_code":"LB"}'::jsonb,'{}'::jsonb,true),
    ('LB supplier manager','{"role":"supplier_manager","country_code":"LB"}'::jsonb,'{}'::jsonb,true),
    ('customer','{"role":"customer","country_code":"LB"}'::jsonb,'{}'::jsonb,false),
    ('wrong country','{"role":"catalog_admin","country_code":"EG"}'::jsonb,'{}'::jsonb,false),
    ('missing role','{"country_code":"LB"}'::jsonb,'{}'::jsonb,false),
    ('missing country','{"role":"catalog_admin"}'::jsonb,'{}'::jsonb,false),
    ('null metadata',null::jsonb,'{}'::jsonb,false),
    ('user editable metadata','{}'::jsonb,'{"role":"catalog_admin","country_code":"LB"}'::jsonb,false)
  ) as cases(label,app_meta,user_meta,allowed)
  loop
    actor := gen_random_uuid(); fixture_order := gen_random_uuid(); denied := false;
    insert into auth.users values(actor,c.app_meta,c.user_meta);
    insert into public.orders(country_code,id,status) values('LB',fixture_order,'awaiting_supplier_confirmation');
    begin
      answer := public.record_staff_order_status('LB',fixture_order,actor,'accepted','Synthetic test note');
    exception when sqlstate '42501' then denied := true;
    end;
    if c.allowed then
      if denied or answer->>'new_status' is distinct from 'accepted' or
         (select status from public.orders where id=fixture_order) is distinct from 'accepted' or
         (select count(*) from public.order_status_events e where e.order_id=fixture_order and e.actor_id=actor and e.country_code='LB' and e.new_status='accepted') <> 1 then
        failures := array_append(failures,c.label || ': valid transition or audit failed');
      else passed_count := passed_count+1; end if;
    else
      if not denied or
         (select status from public.orders where id=fixture_order) is distinct from 'awaiting_supplier_confirmation' or
         exists(select 1 from public.order_status_events e where e.order_id=fixture_order) then
        failures := array_append(failures,c.label || ': unauthorized transition or audit');
      else passed_count := passed_count+1; end if;
    end if;
  end loop;
  -- Simulate a previously authorized actor whose role was revoked after JWT issuance.
  actor := gen_random_uuid(); fixture_order := gen_random_uuid(); denied := false;
  insert into auth.users values(actor,'{"role":"catalog_admin","country_code":"LB"}','{}');
  update auth.users set raw_app_meta_data='{"role":"customer","country_code":"LB"}' where id=actor;
  insert into public.orders(country_code,id,status) values('LB',fixture_order,'awaiting_supplier_confirmation');
  begin
    perform public.record_staff_order_status('LB',fixture_order,actor,'accepted','Synthetic revoked role test');
  exception when sqlstate '42501' then denied := true;
  end;
  if not denied or (select status from public.orders where id=fixture_order) is distinct from 'awaiting_supplier_confirmation' or
     exists(select 1 from public.order_status_events e where e.order_id=fixture_order) then
    failures := array_append(failures,'revoked role: unauthorized transition or audit');
  else passed_count := passed_count+1; end if;
  if cardinality(failures)>0 then raise exception 'FAIL: % (passed %/9)',failures,passed_count; end if;
  raise notice 'PASS: 9 authorization cases and RPC grants';
end $$;
rollback;
