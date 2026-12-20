-- Regression for the service-role JSON JWT claim contract (PostgreSQL >=14).
-- Run only after applying the queue migration to disposable PostgreSQL.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE service_role;

-- Simulate PostgREST's transaction-local JSON claims, not legacy per-claim GUCs.
SELECT pg_catalog.set_config('request.jwt.claim.role', '', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{}', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.zeemark_agent_task_get('10000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Missing JWT role must be rejected';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;

SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
DO $$
DECLARE
  lb_id constant uuid := '10000000-0000-4000-8000-000000000001';
  eg_id constant uuid := '10000000-0000-4000-8000-000000000002';
  r jsonb;
BEGIN
  r := public.zeemark_agent_task_enqueue(lb_id, 'LB', 'supplier-sourcing-analyst',
    'Synthetic Lebanon draft', now() + interval '1 hour', ARRAY['Source timestamp'], ARRAY[]::text[]);
  IF r->>'status' IS DISTINCT FROM 'pending' OR r->>'country_code' IS DISTINCT FROM 'LB' THEN
    RAISE EXCEPTION 'Enqueue did not return a pending LB task';
  END IF;

  r := public.zeemark_agent_task_enqueue(eg_id, 'EG', 'supplier-sourcing-analyst',
    'Synthetic Egypt draft', now() + interval '1 hour', ARRAY[]::text[], ARRAY[]::text[]);
  IF r->>'country_code' IS DISTINCT FROM 'EG' THEN
    RAISE EXCEPTION 'Enqueue did not return an EG task';
  END IF;

  r := public.zeemark_agent_task_claim('LB', 'worker-lb-test', 60);
  IF r->>'task_id' IS DISTINCT FROM lb_id::text OR r->>'status' IS DISTINCT FROM 'claimed' THEN
    RAISE EXCEPTION 'LB claim did not return the correct LB task';
  END IF;
  IF public.zeemark_agent_task_claim('LB', 'other-lb-worker', 60) IS NOT NULL THEN
    RAISE EXCEPTION 'LB claim must not see claimed or EG tasks';
  END IF;

  BEGIN
    PERFORM public.zeemark_agent_task_complete(lb_id, 'other-lb-worker', '{"draft":true}');
    RAISE EXCEPTION 'Wrong lease owner must be rejected';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  r := public.zeemark_agent_task_complete(lb_id, 'worker-lb-test', '{"draft":true}');
  IF r->>'status' IS DISTINCT FROM 'completed' OR r->'result' IS DISTINCT FROM '{"draft":true}'::jsonb THEN
    RAISE EXCEPTION 'Lease-owner completion did not persist the result';
  END IF;
  r := public.zeemark_agent_task_get(lb_id);
  IF r->>'status' IS DISTINCT FROM 'completed' OR r->'result' IS DISTINCT FROM '{"draft":true}'::jsonb THEN
    RAISE EXCEPTION 'Restricted lookup did not return completed task';
  END IF;
  IF public.zeemark_agent_task_get('10000000-0000-4000-8000-000000000099') IS NOT NULL THEN
    RAISE EXCEPTION 'Unknown task must return SQL NULL';
  END IF;

  r := public.zeemark_agent_task_claim('EG', 'worker-eg-test', 60);
  IF r->>'task_id' IS DISTINCT FROM eg_id::text THEN
    RAISE EXCEPTION 'EG claim did not return the correct EG task';
  END IF;
  BEGIN
    PERFORM public.zeemark_agent_task_fail(eg_id, 'wrong-eg-worker', 'synthetic_failure');
    RAISE EXCEPTION 'Wrong lease owner must not fail a task';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  r := public.zeemark_agent_task_fail(eg_id, 'worker-eg-test', 'synthetic_failure');
  IF r->>'status' IS DISTINCT FROM 'failed' OR r->>'error_code' IS DISTINCT FROM 'synthetic_failure' THEN
    RAISE EXCEPTION 'Lease-owner failure did not persist status';
  END IF;
END
$$;

-- A modern non-service-role claim must not be overridden by the obsolete claim GUC.
SELECT pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
SELECT pg_catalog.set_config('request.jwt.claims', '{"role":"authenticated"}', true);
DO $$
BEGIN
  BEGIN
    PERFORM public.zeemark_agent_task_get('10000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Non-service-role JWT must be rejected';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$$;
ROLLBACK;
