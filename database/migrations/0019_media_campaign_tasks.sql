-- ZEEMARK AI media execution tasks.
-- The Edge Function uses a server-only Supabase admin client after verifying
-- the caller's signed-in staff claims. Browser staff receive read-only access.

alter table public.media_campaigns
  add constraint media_campaigns_country_id_unique unique (country_code, id);

create table if not exists public.media_campaign_tasks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  country_code char(2) not null check (country_code in ('LB', 'EG')),
  task_key text not null check (task_key in (
    'media_orchestrator',
    'growth_strategist',
    'creative_director',
    'copywriter_localization',
    'visual_art_director',
    'video_producer',
    'brand_guardian'
  )),
  role text not null check (role = task_key),
  title text not null check (length(btrim(title)) between 2 and 160),
  objective text not null check (length(btrim(objective)) between 3 and 1000),
  dependencies text[] not null default '{}',
  status text not null default 'pending'
    check (status in ('pending', 'running', 'completed', 'failed')),
  output_text text,
  provider_model text,
  token_usage jsonb,
  error_code text,
  attempt_count integer not null default 0 check (attempt_count between 0 and 3),
  created_by uuid not null references auth.users(id),
  claimed_by uuid references auth.users(id),
  claimed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, task_key),
  foreign key (country_code, campaign_id)
    references public.media_campaigns(country_code, id) on delete cascade,
  check (status <> 'completed' or (output_text is not null and completed_at is not null))
);

create index if not exists media_campaign_tasks_country_campaign_idx
  on public.media_campaign_tasks (country_code, campaign_id, created_at);

create index if not exists media_campaign_tasks_ready_idx
  on public.media_campaign_tasks (campaign_id, status);

alter table public.media_campaign_tasks enable row level security;

revoke all on public.media_campaign_tasks from anon, authenticated;
grant select on public.media_campaign_tasks to authenticated;
grant all on public.media_campaign_tasks to service_role;

create policy media_campaign_tasks_staff_select on public.media_campaign_tasks
for select to authenticated
using (
  country_code = private.zeemarkt_marketplace_country()
  and country_code = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
  and exists (
    select 1 from public.media_campaigns c
    where c.id = campaign_id and c.country_code = media_campaign_tasks.country_code
  )
);

-- A campaign cannot be submitted for human review until its complete
-- specialist task graph has been executed successfully.
create or replace function private.guard_media_campaign_task_completion()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
begin
  if old.status = 'in_production' and new.status = 'ready_for_review' then
    if not exists (
      select 1 from public.media_campaign_tasks t
      where t.campaign_id = old.id and t.country_code = old.country_code
    ) then
      raise exception 'Media production tasks have not been initialized'
        using errcode = '55000';
    end if;

    if exists (
      select 1 from public.media_campaign_tasks t
      where t.campaign_id = old.id
        and t.country_code = old.country_code
        and t.status <> 'completed'
    ) then
      raise exception 'All AI media tasks must complete before human review'
        using errcode = '55000';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_media_campaign_task_completion() from public, anon, authenticated;

drop trigger if exists media_campaign_task_completion_guard on public.media_campaigns;
create trigger media_campaign_task_completion_guard
before update of status on public.media_campaigns
for each row execute function private.guard_media_campaign_task_completion();
