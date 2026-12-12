-- Minimal disposable PostgreSQL fixture for the Intelligence Engine migration.
-- This is not production data and intentionally models only referenced contracts.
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

create schema if not exists auth;
create table auth.users (
  id uuid primary key
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null check (country_code in ('LB','EG')),
  name text not null,
  status text not null default 'pending_review',
  unique (country_code, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null check (country_code in ('LB','EG')),
  title text not null,
  unique (country_code, id)
);

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant select (id, country_code, title) on public.products to anon, authenticated;
