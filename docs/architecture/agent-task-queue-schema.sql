-- DESIGN DRAFT ONLY.
-- Do not execute against production until reviewed and approved.
-- Intended to be generated as a Supabase migration after local CLI validation.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to postgres;

create table if not exists private.zeemark_agent_tasks (
  task_id uuid primary key,
  country_code char(2) not null check (country_code in ('LB', 'EG')),
  role_id text not null check (role_id in (
    'operations-orchestrator',
    'product-catalog-manager',
    'supplier-sourcing-analyst',
    'orders-fulfillment-coordinator',
    'customer-support-specialist',
    'finance-risk-controller',
    'growth-merchandising-strategist',
    'trust-quality-reviewer'
  )),
  objective text not null check (char_length(btrim(objective)) between 1 and 2000),
  deadline timestamptz not null,
  evidence_requirements text[] not null default '{}',
  allowed_tools text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'claimed', 'completed', 'failed')),
  claimed_by text,
  lease_expires_at timestamptz,
  attempt_count integer not null default 0 check (attempt_count between 0 and 3),
  result jsonb,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(allowed_tools) = 0),
  check (cardinality(evidence_requirements) <= 10),
  check (array_position(evidence_requirements, null) is null)
);

create index if not exists zeemark_agent_tasks_claim_idx
  on private.zeemark_agent_tasks (country_code, status, created_at);

alter table private.zeemark_agent_tasks enable row level security;
revoke all on table private.zeemark_agent_tasks from public, anon, authenticated, service_role;

create or replace function public.zeemark_agent_task_enqueue(
  p_task_id uuid,
  p_country_code text,
  p_role_id text,
  p_objective text,
  p_deadline timestamptz,
  p_evidence_requirements text[],
  p_allowed_tools text[]
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.zeemark_agent_tasks%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_country_code not in ('LB', 'EG')
    or p_objective is null or char_length(btrim(p_objective)) not between 1 and 2000
    or p_deadline <= now()
    or coalesce(cardinality(p_evidence_requirements), 0) > 10
    or coalesce(cardinality(p_allowed_tools), 0) <> 0 then
    raise exception 'invalid agent task' using errcode = '22023';
  end if;

  insert into private.zeemark_agent_tasks (
    task_id, country_code, role_id, objective, deadline, evidence_requirements, allowed_tools
  ) values (
    p_task_id, p_country_code, p_role_id, btrim(p_objective), p_deadline,
    coalesce(p_evidence_requirements, '{}'), '{}'
  ) on conflict (task_id) do nothing;

  select * into v_row
  from private.zeemark_agent_tasks
  where task_id = p_task_id;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.zeemark_agent_task_claim(
  p_country_code text,
  p_worker_id text,
  p_lease_seconds integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.zeemark_agent_tasks%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_country_code not in ('LB', 'EG')
    or p_worker_id is null or p_worker_id !~ '^[A-Za-z0-9._:-]{3,120}$'
    or p_lease_seconds not between 5 and 300 then
    raise exception 'invalid worker claim' using errcode = '22023';
  end if;

  update private.zeemark_agent_tasks
  set status = case when attempt_count >= 3 then 'failed' else 'pending' end,
      claimed_by = null,
      lease_expires_at = null,
      error_code = case when attempt_count >= 3 then 'worker_lease_expired_max_attempts' else null end,
      updated_at = now()
  where country_code = p_country_code
    and status = 'claimed'
    and lease_expires_at <= now();

  update private.zeemark_agent_tasks
  set status = 'failed',
      claimed_by = null,
      lease_expires_at = null,
      error_code = 'task_deadline_expired',
      updated_at = now()
  where country_code = p_country_code
    and status in ('pending', 'claimed')
    and deadline <= now();

  with candidate as (
    select task_id
    from private.zeemark_agent_tasks
    where country_code = p_country_code and status = 'pending'
    order by created_at
    for update skip locked
    limit 1
  )
  update private.zeemark_agent_tasks t
  set status = 'claimed',
      claimed_by = p_worker_id,
      lease_expires_at = now() + pg_catalog.make_interval(secs => p_lease_seconds),
      attempt_count = t.attempt_count + 1,
      updated_at = now()
  from candidate
  where t.task_id = candidate.task_id
  returning t.* into v_row;

  if not found then return null; end if;
  return to_jsonb(v_row);
end;
$$;


create or replace function public.zeemark_agent_task_get(
  p_task_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $task_get$
declare
  v_row private.zeemark_agent_tasks%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_row from private.zeemark_agent_tasks where task_id = p_task_id;
  if not found then return null; end if;
  return to_jsonb(v_row);
end;
$task_get$;

create or replace function public.zeemark_agent_task_complete(
  p_task_id uuid,
  p_worker_id text,
  p_result jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.zeemark_agent_tasks%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_result is null or pg_catalog.jsonb_typeof(p_result) <> 'object'
    or pg_catalog.octet_length(p_result::text) > 12000 then
    raise exception 'invalid task result' using errcode = '22023';
  end if;

  update private.zeemark_agent_tasks
  set status = 'completed',
      claimed_by = null,
      lease_expires_at = null,
      result = p_result,
      error_code = null,
      updated_at = now()
  where task_id = p_task_id
    and status = 'claimed'
    and claimed_by = p_worker_id
    and lease_expires_at > now()
    and deadline > now()
  returning * into v_row;

  if not found then raise exception 'task lease conflict' using errcode = '40001'; end if;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.zeemark_agent_task_fail(
  p_task_id uuid,
  p_worker_id text,
  p_error_code text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row private.zeemark_agent_tasks%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_error_code is null or p_error_code !~ '^[a-z][a-z0-9_]{1,79}$' then
    raise exception 'invalid task error code' using errcode = '22023';
  end if;

  update private.zeemark_agent_tasks
  set status = 'failed',
      claimed_by = null,
      lease_expires_at = null,
      error_code = p_error_code,
      updated_at = now()
  where task_id = p_task_id
    and status = 'claimed'
    and claimed_by = p_worker_id
    and lease_expires_at > now()
  returning * into v_row;

  if not found then raise exception 'task lease conflict' using errcode = '40001'; end if;
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.zeemark_agent_task_enqueue(uuid, text, text, text, timestamptz, text[], text[]) from public, anon, authenticated;
revoke all on function public.zeemark_agent_task_claim(text, text, integer) from public, anon, authenticated;
revoke all on function public.zeemark_agent_task_get(uuid) from public, anon, authenticated;
revoke all on function public.zeemark_agent_task_complete(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.zeemark_agent_task_fail(uuid, text, text) from public, anon, authenticated;

grant execute on function public.zeemark_agent_task_enqueue(uuid, text, text, text, timestamptz, text[], text[]) to service_role;
grant execute on function public.zeemark_agent_task_claim(text, text, integer) to service_role;
grant execute on function public.zeemark_agent_task_get(uuid) to service_role;
grant execute on function public.zeemark_agent_task_complete(uuid, text, jsonb) to service_role;
grant execute on function public.zeemark_agent_task_fail(uuid, text, text) to service_role;
