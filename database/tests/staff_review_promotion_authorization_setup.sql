-- Minimal disposable PostgreSQL fixture for the real promotion-review RPC.
-- This test database is isolated from ZEEMARK production.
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

create schema if not exists auth;
create schema if not exists private;

create table auth.users (
  id uuid primary key
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

create or replace function private.zeemarkt_marketplace_country()
returns character(2)
language sql
stable
as $$
  select 'LB'::character(2);
$$;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null check (country_code in ('LB', 'EG')),
  name text not null,
  status text not null default 'pending_review',
  ships_to_lebanon boolean,
  last_verified_at timestamptz,
  unique (country_code, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null check (country_code in ('LB', 'EG')),
  supplier_id uuid not null,
  title text not null,
  review_status text not null default 'pending_review',
  availability text not null default 'out_of_stock',
  published_at timestamptz,
  currency character(3) not null default 'USD',
  unique (country_code, id)
);

create table public.product_price_rules (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null,
  country_code character(2) not null,
  effective_from timestamptz not null,
  customer_price_minor bigint not null
);

grant usage on schema public, auth, private to anon, authenticated;
