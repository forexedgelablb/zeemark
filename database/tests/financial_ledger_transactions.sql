-- Only the fresh, unseeded LB rehearsal. Run in a dedicated psql session.
-- Any unexpected error closes the session with the transaction uncommitted.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '20s';

DO $test$
DECLARE
  ledger_row public.financial_ledger_entries%ROWTYPE;
  original public.financial_ledger_entries%ROWTYPE;
  order_ref uuid;
  violated text;
  actor text;
  probe text;
  operation text;
  mutations CONSTANT text[] := ARRAY[
    'UPDATE public.financial_ledger_entries SET amount_minor = 999',
    'DELETE FROM public.financial_ledger_entries',
    'TRUNCATE public.financial_ledger_entries'
  ];
  denied text[];
BEGIN
  IF current_setting('application_name') <> 'zeemark_disposable_ledger'
     OR (inet_server_addr() IS NOT NULL AND inet_server_addr() NOT IN ('127.0.0.1', '::1'))
     OR current_database() <> 'postgres' OR current_user <> 'postgres'
     OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
     OR EXISTS (SELECT FROM public.financial_ledger_entries)
     OR EXISTS (SELECT FROM public.orders) THEN
    RAISE EXCEPTION 'Requires the empty local ZEEMARK LB rehearsal';
  END IF;

  INSERT INTO public.orders
    (country_code, order_reference, currency, subtotal_minor, total_minor,
     customer_name, customer_email, customer_phone, shipping_address, idempotency_key)
  VALUES ('LB', 'ci-ledger-order', 'USD', 125, 125,
          'Synthetic', 'test@example.invalid', 'synthetic', '{}', 'ci-ledger-order')
  RETURNING id INTO STRICT order_ref;

  SET LOCAL ROLE service_role;
  IF current_user <> 'service_role' THEN RAISE EXCEPTION 'Wrong writer role'; END IF;

  INSERT INTO public.financial_ledger_entries
    (country_code, order_id, entry_type, account_code, direction, currency,
     amount_minor, idempotency_key, description)
  VALUES ('LB', order_ref, 'adjustment', 'adjustments', 'credit', 'USD',
          125, 'ci-ledger-event', 'Synthetic original')
  RETURNING * INTO STRICT original;
  SELECT * INTO STRICT ledger_row FROM public.financial_ledger_entries;
  IF ledger_row IS DISTINCT FROM original OR ledger_row.amount_minor <> 125
     OR ledger_row.order_id IS DISTINCT FROM order_ref THEN
    RAISE EXCEPTION 'Inserted ledger entry did not round-trip';
  END IF;
  RAISE NOTICE 'PASS service_role INSERT and SELECT';

  -- A valid first write must disappear when the second write fails.
  -- Both IDs use their defaults, so a primary-key collision cannot pass.
  BEGIN
    INSERT INTO public.financial_ledger_entries
      (country_code, entry_type, account_code, direction, currency,
       amount_minor, idempotency_key, description)
    VALUES ('LB', 'adjustment', 'adjustments', 'debit', 'USD',
            25, 'ci-ledger-partial', 'Synthetic partial');
    IF NOT FOUND THEN RAISE EXCEPTION 'Partial write was skipped'; END IF;

    INSERT INTO public.financial_ledger_entries
      (country_code, order_id, entry_type, account_code, direction, currency,
       amount_minor, idempotency_key, description)
    VALUES ('LB', order_ref, 'adjustment', 'adjustments', 'credit', 'USD',
            999, 'ci-ledger-event', 'Conflicting replay');
    RAISE EXCEPTION 'Duplicate event accepted';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated IS DISTINCT FROM 'financial_ledger_entries_idempotency_key_key' THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS duplicate rejected (%) by %', SQLSTATE, violated;
  END;
  SELECT * INTO STRICT ledger_row FROM public.financial_ledger_entries;
  IF ledger_row IS DISTINCT FROM original THEN RAISE EXCEPTION 'Partial batch survived'; END IF;
  RAISE NOTICE 'PASS failed batch rolled back and original preserved';

  BEGIN
    INSERT INTO public.financial_ledger_entries
      (country_code, order_id, entry_type, account_code, direction, currency,
       amount_minor, idempotency_key, description)
    VALUES ('EG', order_ref, 'adjustment', 'adjustments', 'credit', 'USD',
            125, 'ci-ledger-mismatch', 'Wrong order country');
    RAISE EXCEPTION 'EG entry linked to LB order';
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated IS DISTINCT FROM 'financial_ledger_entries_lb_country_check' THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS cross-country order link rejected (%) by %', SQLSTATE, violated;
  END;

  -- The known bypass: all three optional references are absent. No foreign
  -- key would reject this; the validated LB constraint must reject it itself.
  BEGIN
    INSERT INTO public.financial_ledger_entries
      (country_code, entry_type, account_code, direction, currency,
       amount_minor, idempotency_key, description)
    VALUES ('EG', 'adjustment', 'adjustments', 'credit', 'USD',
            101, 'ci-ledger-unlinked-eg', 'Synthetic unlinked EG adjustment');
    RAISE EXCEPTION 'Unlinked EG ledger entry accepted';
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated IS DISTINCT FROM 'financial_ledger_entries_lb_country_check' THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS unlinked EG ledger denied (%) by %', SQLSTATE, violated;
  END;

  -- Retain independent coverage of the composite order FK under the LB lock.
  -- The fixture contains exactly one order, and its ID is excluded here.
  IF order_ref = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Unexpected fixture UUID';
  END IF;
  BEGIN
    INSERT INTO public.financial_ledger_entries
      (country_code, order_id, entry_type, account_code, direction, currency,
       amount_minor, idempotency_key, description)
    VALUES ('LB', '00000000-0000-0000-0000-000000000000'::uuid,
            'adjustment', 'adjustments', 'credit', 'USD',
            101, 'ci-ledger-missing-order', 'Synthetic missing LB order');
    RAISE EXCEPTION 'Missing LB order reference was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated IS DISTINCT FROM 'financial_ledger_entries_country_code_order_id_fkey' THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS missing LB order link rejected (%) by %', SQLSTATE, violated;
  END;
  RESET ROLE;

  FOREACH actor IN ARRAY ARRAY['service_role', 'anon', 'authenticated'] LOOP
    denied := mutations;
    IF actor = 'service_role' THEN
      denied := denied || ARRAY[$upsert$
        INSERT INTO public.financial_ledger_entries
          (country_code, entry_type, account_code, direction, currency,
           amount_minor, idempotency_key, description)
        VALUES ('LB', 'adjustment', 'adjustments', 'credit', 'USD',
                999, 'ci-ledger-event', 'Synthetic upsert')
        ON CONFLICT (idempotency_key) DO UPDATE SET amount_minor = excluded.amount_minor
      $upsert$];
    ELSE
      denied := denied || ARRAY[
        'SELECT * FROM public.financial_ledger_entries',
        $insert$
          INSERT INTO public.financial_ledger_entries
            (country_code, entry_type, account_code, direction, currency,
             amount_minor, idempotency_key, description)
          VALUES ('LB', 'adjustment', 'adjustments', 'credit', 'USD',
                  25, 'ci-ledger-browser', 'Synthetic browser write')
        $insert$
      ];
    END IF;

    EXECUTE format('SET LOCAL ROLE %I', actor);
    IF current_user <> actor THEN RAISE EXCEPTION 'Wrong role for %', actor; END IF;
    FOREACH probe IN ARRAY denied LOOP
      operation := CASE WHEN probe LIKE '%ON CONFLICT%' THEN 'UPSERT'
                        ELSE split_part(btrim(probe, E' \n'), ' ', 1) END;
      BEGIN
        EXECUTE probe;
        -- Even a silent no-op or an empty RLS result is not an ACL denial.
        RAISE EXCEPTION '% unexpectedly allowed %', actor, operation;
      EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASS % denied % (%)', actor, operation, SQLSTATE;
      END;
    END LOOP;
    RESET ROLE;
  END LOOP;

  SELECT * INTO STRICT ledger_row FROM public.financial_ledger_entries;
  IF ledger_row IS DISTINCT FROM original THEN RAISE EXCEPTION 'History changed'; END IF;
  RAISE NOTICE 'PASS exactly one unchanged original after all probes';
END
$test$;

ROLLBACK;
DO $cleanup$
BEGIN
  IF current_user <> 'postgres' OR EXISTS (SELECT FROM public.financial_ledger_entries)
     OR EXISTS (SELECT FROM public.orders) THEN
    RAISE EXCEPTION 'Outer rollback failed to restore the original state';
  END IF;
  RAISE NOTICE 'PASS outer rollback restored empty ledger and orders';
END
$cleanup$;
