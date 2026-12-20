-- Forward correction for a non-transient lease conflict: PostgREST v14 retries
-- SQLSTATE 40001 indefinitely. PT409 returns a deterministic HTTP conflict.
-- Preserve 0027 JSON claim checks, function signatures and service-role ACLs.
-- https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b
-- https://docs.postgrest.org/en/v14/references/errors.html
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
  if (nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') is distinct from 'service_role' then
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

  if not found then raise exception 'task lease conflict' using errcode = 'PT409'; end if;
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
  if (nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') is distinct from 'service_role' then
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

  if not found then raise exception 'task lease conflict' using errcode = 'PT409'; end if;
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.zeemark_agent_task_complete(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.zeemark_agent_task_fail(uuid, text, text) from public, anon, authenticated;
grant execute on function public.zeemark_agent_task_complete(uuid, text, jsonb) to service_role;
grant execute on function public.zeemark_agent_task_fail(uuid, text, text) to service_role;
