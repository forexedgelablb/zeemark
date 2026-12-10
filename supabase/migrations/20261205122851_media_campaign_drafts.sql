create table public.media_campaigns (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB', 'EG')),
  name text not null check (char_length(btrim(name)) between 2 and 180),
  product_reference text not null check (char_length(btrim(product_reference)) between 1 and 160),
  objective text not null check (objective in ('product_launch', 'traffic', 'engagement', 'hot_deal', 'brand_awareness')),
  audience text not null check (char_length(btrim(audience)) between 1 and 160),
  offer text null check (offer is null or char_length(btrim(offer)) <= 160),
  channels text[] not null check (
    cardinality(channels) between 1 and 4
    and channels <@ array['instagram', 'facebook', 'tiktok', 'homepage']::text[]
  ),
  creative_direction text not null check (char_length(btrim(creative_direction)) between 1 and 20000),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'approved', 'rejected', 'archived')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.media_campaigns is
  'Internal ZEEMARK Media Agency campaign briefs. Public access is prohibited; staff access is country-scoped by trusted app_metadata.';

create index media_campaigns_country_created_idx
  on public.media_campaigns (country_code, created_at desc);

create index media_campaigns_country_status_idx
  on public.media_campaigns (country_code, status, created_at desc);

alter table public.media_campaigns enable row level security;

revoke all on table public.media_campaigns from anon;
revoke all on table public.media_campaigns from authenticated;
grant select, insert on table public.media_campaigns to authenticated;
grant all on table public.media_campaigns to service_role;

create policy media_campaigns_staff_select
  on public.media_campaigns
  for select
  to authenticated
  using (
    country_code = (select private.zeemarkt_marketplace_country())
    and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'media_manager')
  );

create policy media_campaigns_staff_insert
  on public.media_campaigns
  for insert
  to authenticated
  with check (
    country_code = (select private.zeemarkt_marketplace_country())
    and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'media_manager')
    and created_by = (select auth.uid())
    and status = 'draft'
  );
