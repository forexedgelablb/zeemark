-- ZEEMARK durable agent task queue.
-- Tasks contain operational objectives and internal IDs only; never store credentials or customer PII.
create table if not exists public.agent_tasks (
  task_id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB', 'EG')),
  role_id text not null check (role_id in (
    'supplier-sourcing-analyst',
    'product-catalog-manager',
    'orders-fulfillment-coordinator',
    'customer-support-specialist',
    'finance-risk-controller',
    'growth-merchandising-strategist',
    'trust-quality-reviewer',
    'operations-orchestrator'
  )),
  objective text not null check (char_length(trim(objective)) between 1 and 2000),
  deadline timestamptz not null,
  evidence_requirements jsonb not null default '[]'::jsonb
    check (jsonb_typeof(evidence_requirements) = 'array'),
  allowed_tools jsonb not null default '[]'::jsonb
    check (jsonb_typeof(allowed_tools) = 'array' and jsonb_array_length(allowed_tools) = 0),
  status text not null default 'pending' check (status in ('pending', 'claimed', 'completed', 'failed')),
  requested_by text not null default 'agent-service',
  attempt_count integer not null default 0 check (attempt_count between 0 and 3),
  claimed_by text,
  lease_expires_at timestamptz,
  result jsonb,
  failure_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists agent_tasks_country_queue_idx
  on public.agent_tasks (country_code, status, created_at);

alter table public.agent_tasks enable row level security;
revoke all on public.agent_tasks from public, anon, authenticated;
grant select, insert, update on public.agent_tasks to service_role;

comment on table public.agent_tasks is
  'ZEEMARK internal agent queue. Service-role only. Tasks have no tools and must not contain customer PII or secrets.';

create or replace function public.enqueue_zeemark_agent_task(p_task jsonb)
returns public.agent_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.agent_tasks;
  v_country text;
  v_tools jsonb;
begin
  if jsonb_typeof(p_task) <> 'object' then raise exception 'invalid task payload'; end if;
  v_country := p_task ->> 'countryCode';
  v_tools := coalesce(p_task -> 'allowedTools', '[]'::jsonb);
  if v_country not in ('LB', 'EG') then raise exception 'unsupported country'; end if;
  if jsonb_typeof(v_tools) <> 'array' or jsonb_array_length(v_tools) <> 0 then
    raise exception 'agent tools are disabled';
  end if;

  insert into public.agent_tasks (
    task_id, country_code, role_id, objective, deadline, evidence_requirements, allowed_tools
  ) values (
    (p_task ->> 'taskId')::uuid,
    v_country,
    p_task ->> 'roleId',
    trim(p_task ->> 'objective'),
    (p_task ->> 'deadline')::timestamptz,
    coalesce(p_task -> 'evidenceRequirements', '[]'::jsonb),
    '[]'::jsonb
  )
  on conflict (task_id) do nothing;

  select * into v_task
    from public.agent_tasks
   where task_id = (p_task ->> 'taskId')::uuid;
  return v_task;
end;
$$;

create or replace function public.claim_zeemark_agent_task(
  p_country_code text,
  p_worker_id text,
  p_lease_seconds integer default 60
)
returns setof public.agent_tasks
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_country_code not in ('LB', 'EG') then raise exception 'unsupported worker country'; end if;
  if p_worker_id is null or p_worker_id !~ '^[A-Za-z0-9._:-]{3,120}$' then
    raise exception 'invalid worker identity';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 1 or p_lease_seconds > 300 then
    raise exception 'invalid lease duration';
  end if;

  update public.agent_tasks t
     set status = case when t.attempt_count >= 3 then 'failed' else 'pending' end,
         claimed_by = null,
         lease_expires_at = null,
         failure_code = case when t.attempt_count >= 3 then 'lease_attempts_exhausted' else t.failure_code end
   where t.country_code = p_country_code
     and t.status = 'claimed'
     and t.lease_expires_at <= now();

  update public.agent_tasks t
     set status = 'failed', failure_code = 'deadline_expired'
   where t.country_code = p_country_code
     and t.status = 'pending'
     and t.deadline <= now();

  return query
  with candidate as (
    select t.task_id
      from public.agent_tasks t
     where t.country_code = p_country_code
       and t.status = 'pending'
       and t.deadline > now()
       and t.attempt_count < 3
     order by t.created_at
     for update skip locked
     limit 1
  )
  update public.agent_tasks t
     set status = 'claimed',
         claimed_by = p_worker_id,
         lease_expires_at = now() + make_interval(secs => p_lease_seconds),
         attempt_count = t.attempt_count + 1
    from candidate c
   where t.task_id = c.task_id
  returning t.*;
end;
$$;

create or replace function public.complete_zeemark_agent_task(
  p_task_id uuid,
  p_worker_id text,
  p_result jsonb
)
returns public.agent_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.agent_tasks;
begin
  if p_result is null or octet_length(p_result::text) > 20000 then
    raise exception 'invalid task result';
  end if;

  update public.agent_tasks t
     set status = 'completed',
         result = p_result,
         completed_at = now(),
         claimed_by = null,
         lease_expires_at = null
   where t.task_id = p_task_id
     and t.status = 'claimed'
     and t.claimed_by = p_worker_id
     and t.lease_expires_at > now()
  returning t.* into v_task;

  if v_task.task_id is null then raise exception 'task lease is invalid or expired'; end if;
  return v_task;
end;
$$;

revoke all on function public.enqueue_zeemark_agent_task(jsonb) from public, anon, authenticated;
revoke all on function public.claim_zeemark_agent_task(text, text, integer) from public, anon, authenticated;
revoke all on function public.complete_zeemark_agent_task(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.enqueue_zeemark_agent_task(jsonb) to service_role;
grant execute on function public.claim_zeemark_agent_task(text, text, integer) to service_role;
grant execute on function public.complete_zeemark_agent_task(uuid, text, jsonb) to service_role;
