-- Disposable schema fixture for the guest-order database-country lock regression.
-- This fixture is intentionally minimal and contains no production data.
do $$
begin
  create role anon nologin;
exception when duplicate_object then null;
end $$;
do $$
begin
  create role authenticated nologin;
exception when duplicate_object then null;
end $$;
do $$
begin
  create role service_role nologin bypassrls;
exception when duplicate_object then null;
end $$;

create extension if not exists pgcrypto;
create schema if not exists private;

create table public.marketplace_settings (
  singleton boolean primary key default true check (singleton = true),
  country_code char(2) not null check (country_code in ('LB','EG'))
);
insert into public.marketplace_settings(singleton,country_code) values (true,'LB');

create or replace function private.zeemarkt_marketplace_country()
returns char(2)
language sql
stable
as $$
  select country_code from public.marketplace_settings where singleton = true
$$;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  status text not null
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  title text not null,
  currency char(3) not null,
  supplier_id uuid not null,
  supplier_cost_minor bigint not null,
  delivery_cost_minor bigint not null,
  review_status text not null,
  availability text not null,
  published_at timestamptz
);

create table public.product_price_rules (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  product_id uuid not null,
  customer_price_minor bigint not null,
  currency char(3) not null,
  effective_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  order_reference text not null,
  status text not null,
  currency char(3) not null,
  subtotal_minor bigint not null,
  shipping_minor bigint not null,
  discount_minor bigint not null,
  total_minor bigint not null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address jsonb not null,
  idempotency_key text not null
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  order_id uuid not null,
  product_id uuid not null,
  supplier_id uuid not null,
  product_title_snapshot text not null,
  quantity integer not null,
  currency char(3) not null,
  supplier_unit_cost_minor bigint not null,
  retail_unit_price_minor bigint not null,
  delivery_cost_minor bigint not null
);
