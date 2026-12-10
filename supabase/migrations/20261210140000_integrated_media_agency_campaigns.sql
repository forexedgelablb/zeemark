-- ZEEMARK integrated media agency: country-scoped campaign workspace.
-- Uses the existing marketplace database and staff claims; no new deployment.

create table if not exists public.media_campaigns (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null default private.zeemarkt_marketplace_country()
    check (country_code in ('LB', 'EG')),
  name text not null check (length(btrim(name)) between 2 and 120),
  product_reference text,
  creative_direction text,
  objective text not null check (objective in ('awareness', 'product_launch', 'traffic', 'sales', 'retention')),
  audience text not null check (length(btrim(audience)) between 3 and 500),
  locale text not null check (length(btrim(locale)) between 2 and 20),
  tone text not null check (tone in ('premium_minimal', 'bold_editorial', 'playful', 'luxury', 'educational')),
  key_message text not null default '',
  offer text not null default '',
  channels text[] not null check (cardinality(channels) > 0),
  status text not null default 'draft'
    check (status in ('draft', 'in_production', 'ready_for_review', 'approved', 'scheduled', 'published', 'rejected')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Forward-compatible bridge: the live ZEEMARK Campaign Studio already owns
-- media_campaigns. Extend that table instead of silently accepting its older
-- shape through CREATE TABLE IF NOT EXISTS.
alter table public.media_campaigns
  add column if not exists locale text not null default 'en',
  add column if not exists tone text not null default 'premium_minimal',
  add column if not exists key_message text not null default '';

-- Preserve old campaign briefs while the integrated studio moves to linked
-- approved products and its structured campaign fields.
alter table public.media_campaigns
  alter column product_reference drop not null,
  alter column creative_direction drop not null;

alter table public.media_campaigns
  drop constraint if exists media_campaigns_objective_check,
  drop constraint if exists media_campaigns_audience_check,
  drop constraint if exists media_campaigns_channels_check,
  drop constraint if exists media_campaigns_status_check,
  drop constraint if exists media_campaigns_name_check;

update public.media_campaigns
set objective = case objective
  when 'Awareness' then 'awareness'
  when 'Engagement' then 'engagement'
  when 'Traffic' then 'traffic'
  when 'Conversion' then 'sales'
  else objective
end;

update public.media_campaigns
set channels = array(
  select case channel
    when 'Instagram' then 'instagram'
    when 'Facebook' then 'facebook'
    when 'TikTok' then 'tiktok'
    when 'ZEEMARK homepage' then 'homepage'
    when 'Hot Deals' then 'homepage'
    else lower(channel)
  end
  from unnest(channels) as selected(channel)
);

update public.media_campaigns
set status = case status
  when 'in_review' then 'ready_for_review'
  else status
end;

alter table public.media_campaigns
  add constraint media_campaigns_objective_check
    check (objective in ('awareness', 'product_launch', 'traffic', 'sales', 'retention', 'engagement')),
  add constraint media_campaigns_audience_check
    check (length(btrim(audience)) between 3 and 500),
  add constraint media_campaigns_channels_check
    check (cardinality(channels) between 1 and 5
      and channels <@ array['instagram', 'facebook', 'tiktok', 'youtube', 'pinterest', 'homepage']::text[]),
  add constraint media_campaigns_status_check
    check (status in ('draft', 'in_production', 'ready_for_review', 'in_review', 'approved', 'scheduled', 'published', 'rejected', 'archived')),
  add constraint media_campaigns_name_check
    check (length(btrim(name)) between 2 and 120);

create table if not exists public.media_campaign_products (
  campaign_id uuid not null references public.media_campaigns(id) on delete cascade,
  product_id uuid not null references public.products(id),
  country_code char(2) not null default private.zeemarkt_marketplace_country(),
  primary key (campaign_id, product_id),
  constraint media_campaign_products_country_product_unique unique (campaign_id, product_id, country_code)
);

create table if not exists public.media_campaign_approvals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.media_campaigns(id) on delete cascade,
  country_code char(2) not null default private.zeemarkt_marketplace_country(),
  reviewer_id uuid not null references auth.users(id),
  decision text not null check (decision in ('approved', 'rejected', 'revision_requested')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.media_campaign_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.media_campaigns(id) on delete cascade,
  country_code char(2) not null default private.zeemarkt_marketplace_country(),
  actor_id uuid not null references auth.users(id),
  action text not null,
  from_status text,
  to_status text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Audit history may only be appended by the authenticated campaign RPCs.
create or replace function private.guard_media_campaign_audit_insert()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $function$
begin
  if current_setting('zeemark.media_campaign_audit_write', true) is distinct from 'allowed' then
    raise exception 'Campaign audit rows must be written through the audited campaign RPCs'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_media_campaign_audit_insert() from public, anon, authenticated;

create trigger media_campaign_approvals_insert_guard
before insert on public.media_campaign_approvals
for each row execute function private.guard_media_campaign_audit_insert();

create trigger media_campaign_events_insert_guard
before insert on public.media_campaign_events
for each row execute function private.guard_media_campaign_audit_insert();

create index if not exists media_campaigns_country_created_idx
  on public.media_campaigns (country_code, created_at desc);
create index if not exists media_campaign_products_product_idx
  on public.media_campaign_products (product_id);
create index if not exists media_campaign_events_campaign_created_idx
  on public.media_campaign_events (campaign_id, created_at desc);

alter table public.media_campaigns enable row level security;
alter table public.media_campaign_products enable row level security;
alter table public.media_campaign_approvals enable row level security;
alter table public.media_campaign_events enable row level security;

revoke all on public.media_campaigns, public.media_campaign_products,
  public.media_campaign_approvals, public.media_campaign_events from anon;
grant select, insert on public.media_campaigns to authenticated;
grant update (status, updated_at) on public.media_campaigns to authenticated;

-- Lifecycle status may only change inside the audited staff transition RPC.
create or replace function private.guard_media_campaign_status_change()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $function$
begin
  if new.status is distinct from old.status
     and current_setting('zeemark.media_campaign_transition', true) is distinct from 'allowed' then
    raise exception 'Campaign status must be changed through the audited staff transition function'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_media_campaign_status_change() from public, anon, authenticated;

drop trigger if exists media_campaign_status_transition_guard on public.media_campaigns;
create trigger media_campaign_status_transition_guard
before update of status on public.media_campaigns
for each row execute function private.guard_media_campaign_status_change();


grant select, insert, delete on public.media_campaign_products to authenticated;
grant select, insert on public.media_campaign_approvals to authenticated;
grant select, insert on public.media_campaign_events to authenticated;

drop policy if exists media_campaigns_staff_select on public.media_campaigns;
drop policy if exists media_campaigns_staff_insert on public.media_campaigns;

create policy media_campaigns_staff_select on public.media_campaigns
for select to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
);
create policy media_campaigns_staff_insert on public.media_campaigns
for insert to authenticated
with check (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
  and created_by = auth.uid()
);
create policy media_campaigns_staff_update on public.media_campaigns
for update to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
)
with check (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
);

create policy media_campaign_products_staff_select on public.media_campaign_products
for select to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and exists (
    select 1 from public.media_campaigns c
    where c.id = campaign_id and c.country_code = media_campaign_products.country_code
  )
);
create policy media_campaign_products_staff_insert on public.media_campaign_products
for insert to authenticated
with check (
  country_code = private.zeemarkt_marketplace_country()
  and exists (
    select 1 from public.media_campaigns c
    where c.id = campaign_id and c.country_code = media_campaign_products.country_code
  )
  and exists (
    select 1 from public.products p
    where p.id = product_id and p.country_code = media_campaign_products.country_code
      and p.review_status = 'approved' and p.published_at is not null
  )
);
create policy media_campaign_products_staff_delete on public.media_campaign_products
for delete to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and exists (
    select 1 from public.media_campaigns c
    where c.id = campaign_id and c.country_code = media_campaign_products.country_code
  )
);

create policy media_campaign_approvals_staff_select on public.media_campaign_approvals
for select to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
);
create policy media_campaign_approvals_staff_insert on public.media_campaign_approvals
for insert to authenticated
with check (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
  and reviewer_id = auth.uid()
);

create policy media_campaign_events_staff_select on public.media_campaign_events
for select to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
);
create policy media_campaign_events_staff_insert on public.media_campaign_events
for insert to authenticated
with check (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
  and actor_id = auth.uid()
);

create or replace function public.staff_transition_media_campaign(
  p_campaign_id uuid,
  p_action text,
  p_notes text default ''
)
returns public.media_campaigns
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $function$
declare
  v_campaign public.media_campaigns%rowtype;
  v_next text;
  v_role text := (select auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (select auth.jwt() -> 'app_metadata' ->> 'country_code');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.media_campaigns
  where id = p_campaign_id
    and country_code = private.zeemarkt_marketplace_country()
  for update;

  if not found then
    raise exception 'Campaign not found in this marketplace' using errcode = 'P0002';
  end if;

  v_next := case
    when v_campaign.status = 'draft' and p_action = 'start_production' then 'in_production'
    when v_campaign.status = 'in_production' and p_action = 'submit_for_review' then 'ready_for_review'
    when v_campaign.status = 'ready_for_review' and p_action = 'approve' then 'approved'
    when v_campaign.status = 'ready_for_review' and p_action = 'reject' then 'rejected'
    when v_campaign.status = 'ready_for_review' and p_action = 'request_revision' then 'in_production'
    when v_campaign.status = 'approved' and p_action = 'schedule' then 'scheduled'
    when v_campaign.status = 'approved' and p_action = 'publish' then 'published'
    when v_campaign.status = 'scheduled' and p_action = 'publish' then 'published'
    when v_campaign.status = 'rejected' and p_action = 'request_revision' then 'in_production'
    else null
  end;

  if v_next is null then
    raise exception 'Action is not allowed from the current campaign status' using errcode = '22023';
  end if;

  if p_action in ('schedule', 'publish') then
    raise exception 'External scheduling and publishing integrations are not enabled yet' using errcode = '0A000';
  end if;

  perform set_config('zeemark.media_campaign_transition', 'allowed', true);

  update public.media_campaigns
     set status = v_next, updated_at = now()
   where id = v_campaign.id
   returning * into v_campaign;

  if p_action in ('approve', 'reject', 'request_revision') then
    insert into public.media_campaign_approvals (
      campaign_id, country_code, reviewer_id, decision, notes
    ) values (
      v_campaign.id, v_campaign.country_code, auth.uid(),
      case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'revision_requested' end,
      coalesce(p_notes, '')
    );
  end if;

  insert into public.media_campaign_events (
    campaign_id, country_code, actor_id, action, from_status, to_status, notes
  ) values (
    v_campaign.id, v_campaign.country_code, auth.uid(), p_action,
    case when p_action = 'request_revision' then 'ready_for_review' else
      (select status from public.media_campaigns where id = v_campaign.id) end,
    v_next, coalesce(p_notes, '')
  );

  return v_campaign;
end;
$function$;

revoke all on function public.staff_transition_media_campaign(uuid, text, text) from public, anon;
grant execute on function public.staff_transition_media_campaign(uuid, text, text) to authenticated;

comment on table public.media_campaigns is
  'ZEEMARK integrated media agency campaigns. Country-scoped and restricted to authenticated country staff.';
comment on function public.staff_transition_media_campaign(uuid, text, text) is
  'Staff-only campaign lifecycle transitions. Human approval is recorded; external scheduling and publishing remain disabled until provider adapters are enabled.';
