-- Supplier evidence ledger security and integrity contract.
-- Run after 0022, 0023 and 0026 against the disposable ZEEMARK PostgreSQL fixture.
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'public.supplier_evidence_capture_runs',
    'public.supplier_evidence_observations',
    'public.supplier_evidence_review_events'
  ];
  v_lb_supplier uuid;
  v_eg_supplier uuid;
  v_lb_run uuid;
  v_observation uuid;
  v_second_observation uuid;
  v_estimated_observation uuid;
  v_review_event uuid;
  v_reviewer_id uuid := '00000000-0000-4000-8000-000000000001';
  v_count integer;
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF to_regclass(v_table) IS NULL THEN
      RAISE EXCEPTION 'FAIL: expected supplier evidence table % is missing', v_table;
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = v_table::regclass) THEN
      RAISE EXCEPTION 'FAIL: RLS is not enabled on %', v_table;
    END IF;
    IF has_table_privilege('anon', v_table, 'SELECT')
       OR has_table_privilege('authenticated', v_table, 'SELECT')
       OR has_table_privilege('anon', v_table, 'INSERT')
       OR has_table_privilege('authenticated', v_table, 'INSERT')
       OR has_table_privilege('anon', v_table, 'UPDATE')
       OR has_table_privilege('authenticated', v_table, 'UPDATE')
       OR has_table_privilege('anon', v_table, 'DELETE')
       OR has_table_privilege('authenticated', v_table, 'DELETE') THEN
      RAISE EXCEPTION 'FAIL: browser role has direct access to %', v_table;
    END IF;
    IF NOT has_table_privilege('service_role', v_table, 'SELECT')
       OR NOT has_table_privilege('service_role', v_table, 'INSERT') THEN
      RAISE EXCEPTION 'FAIL: service_role cannot read and append %', v_table;
    END IF;
  END LOOP;

  IF has_table_privilege('service_role', 'public.supplier_evidence_observations', 'UPDATE')
     OR has_table_privilege('service_role', 'public.supplier_evidence_observations', 'DELETE')
     OR has_table_privilege('service_role', 'public.supplier_evidence_observations', 'TRUNCATE')
     OR has_table_privilege('service_role', 'public.supplier_evidence_review_events', 'UPDATE')
     OR has_table_privilege('service_role', 'public.supplier_evidence_review_events', 'DELETE')
     OR has_table_privilege('service_role', 'public.supplier_evidence_review_events', 'TRUNCATE') THEN
    RAISE EXCEPTION 'FAIL: evidence observations or review events are mutable by service_role';
  END IF;

  IF NOT has_column_privilege('service_role', 'public.supplier_evidence_capture_runs', 'status', 'UPDATE')
     OR NOT has_column_privilege('service_role', 'public.supplier_evidence_capture_runs', 'completed_at', 'UPDATE')
     OR has_column_privilege('service_role', 'public.supplier_evidence_capture_runs', 'source_reference', 'UPDATE')
     OR has_column_privilege('service_role', 'public.supplier_evidence_capture_runs', 'idempotency_key', 'UPDATE') THEN
    RAISE EXCEPTION 'FAIL: capture run update privileges are not limited to lifecycle fields';
  END IF;

  INSERT INTO auth.users (id) VALUES (v_reviewer_id);

  INSERT INTO public.suppliers (country_code, name)
  VALUES ('LB', 'Evidence fixture Lebanon')
  RETURNING id INTO v_lb_supplier;

  INSERT INTO public.suppliers (country_code, name)
  VALUES ('EG', 'Evidence fixture Egypt')
  RETURNING id INTO v_eg_supplier;

  INSERT INTO public.supplier_evidence_capture_runs (
    country_code, supplier_id, idempotency_key, source_kind, source_reference, run_mode
  ) VALUES (
    'LB', v_lb_supplier, 'lb-run-001', 'manual_staff_entry',
    'fixture://lb/source-001', 'read_only'
  ) RETURNING id INTO v_lb_run;

  INSERT INTO public.supplier_evidence_capture_runs (
    country_code, supplier_id, idempotency_key, source_kind, source_reference, run_mode
  ) VALUES (
    'EG', v_eg_supplier, 'eg-run-001', 'permitted_public_page',
    'https://example.invalid/eg/supplier', 'read_only'
  );

  BEGIN
    INSERT INTO public.supplier_evidence_capture_runs (
      country_code, supplier_id, idempotency_key, source_kind, run_mode,
      status, started_at, completed_at
    ) VALUES (
      'LB', v_lb_supplier, 'lb-run-terminal-init', 'manual_staff_entry',
      'read_only', 'completed', now() - interval '1 minute', now()
    );
    RAISE EXCEPTION 'FAIL: capture run was allowed to start in a terminal state';
  EXCEPTION WHEN SQLSTATE '55000' THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.supplier_evidence_capture_runs (
      country_code, supplier_id, idempotency_key, source_kind, run_mode
    ) VALUES ('LB', v_lb_supplier, 'lb-run-001', 'manual_staff_entry', 'read_only');
    RAISE EXCEPTION 'FAIL: duplicate capture-run idempotency key was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.supplier_evidence_observations (
      country_code, supplier_id, capture_run_id, field_key, raw_value,
      source_reference, evidence_class, confidence, confidence_method, evidence_fingerprint
    ) VALUES (
      'LB', v_eg_supplier, v_lb_run, 'ships_to_lebanon', 'true'::jsonb,
      'fixture cross-country source',
      'reported', 0.4, 'test provenance', 'cross-country-fingerprint'
    );
    RAISE EXCEPTION 'FAIL: cross-country supplier evidence was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  -- Field-level evidence must carry its own source and confidence rationale.
  BEGIN
    INSERT INTO public.supplier_evidence_observations (
      country_code, supplier_id, capture_run_id, field_key, raw_value,
      evidence_class, confidence, confidence_method, evidence_fingerprint
    ) VALUES (
      'LB', v_lb_supplier, v_lb_run, 'contact_email', '"sales@example.invalid"'::jsonb,
      'observed', 0.8, 'page text', 'missing-source-must-fail'
    );
    RAISE EXCEPTION 'FAIL: observation without a source was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.supplier_evidence_observations (
      country_code, supplier_id, capture_run_id, field_key, raw_value,
      source_reference, evidence_class, confidence, confidence_method, evidence_fingerprint
    ) VALUES (
      'LB', v_lb_supplier, v_lb_run, 'contact_email', '"sales@example.invalid"'::jsonb,
      '   ', 'observed', 0.8, 'page text', 'blank-source-reference-must-fail'
    );
    RAISE EXCEPTION 'FAIL: observation with a blank source reference was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.supplier_evidence_observations (
      country_code, supplier_id, capture_run_id, field_key, raw_value,
      source_url, evidence_class, confidence, evidence_fingerprint
    ) VALUES (
      'LB', v_lb_supplier, v_lb_run, 'contact_email', '"sales@example.invalid"'::jsonb,
      'https://example.invalid/contact', 'observed', 0.8, 'missing-confidence-method-must-fail'
    );
    RAISE EXCEPTION 'FAIL: observation without confidence rationale was accepted';
  EXCEPTION WHEN check_violation OR not_null_violation THEN
    NULL;
  END;

  INSERT INTO public.supplier_evidence_observations (
    country_code, supplier_id, capture_run_id, field_key, raw_value,
    normalized_value, source_url, evidence_class, observed_at, confidence,
    confidence_method, evidence_fingerprint
  ) VALUES (
    'LB', v_lb_supplier, v_lb_run, 'ships_to_lebanon', '"yes, ships to Lebanon"'::jsonb,
    'true'::jsonb, 'https://example.invalid/lb/shipping', 'observed',
    now(), 0.85, 'direct review of supplier shipping terms', 'lb-shipping-observation-001'
  ) RETURNING id INTO v_observation;

  BEGIN
    INSERT INTO public.supplier_evidence_observations (
      country_code, supplier_id, capture_run_id, field_key, raw_value,
      source_reference, evidence_class, confidence, confidence_method, evidence_fingerprint
    ) VALUES (
      'LB', v_lb_supplier, v_lb_run, 'ships_to_lebanon', '"yes, ships to Lebanon"'::jsonb,
      'fixture duplicate source',
      'observed', 0.85, 'direct review of supplier shipping terms', 'lb-shipping-observation-001'
    );
    RAISE EXCEPTION 'FAIL: duplicate field observation was accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  INSERT INTO public.supplier_evidence_observations (
    country_code, supplier_id, capture_run_id, field_key, raw_value,
    source_reference, evidence_class, confidence, confidence_method, evidence_fingerprint
  ) VALUES (
    'LB', v_lb_supplier, v_lb_run, 'ships_to_lebanon', '"supplier says yes"'::jsonb,
    'supplier email evidence', 'reported', 0.5, 'supplier-provided statement', 'lb-shipping-observation-002'
  ) RETURNING id INTO v_second_observation;

  BEGIN
    INSERT INTO public.supplier_evidence_review_events (
      country_code, supplier_id, evidence_observation_id, decision, notes
    ) VALUES (
      'LB', v_lb_supplier, v_observation, 'accepted_as_verified',
      'An accepted verification must identify its human reviewer.'
    );
    RAISE EXCEPTION 'FAIL: verification review without a reviewer was accepted';
  EXCEPTION WHEN check_violation OR not_null_violation THEN
    NULL;
  END;

  INSERT INTO public.supplier_evidence_observations (
    country_code, supplier_id, capture_run_id, field_key, raw_value,
    source_reference, evidence_class, confidence, confidence_method, evidence_fingerprint
  ) VALUES (
    'LB', v_lb_supplier, v_lb_run, 'estimated_dispatch_days', '3'::jsonb,
    'planning estimate only', 'estimated', 0.3, 'unverified planning estimate', 'lb-estimate-001'
  ) RETURNING id INTO v_estimated_observation;

  BEGIN
    INSERT INTO public.supplier_evidence_review_events (
      country_code, supplier_id, evidence_observation_id, decision, reviewed_by, notes
    ) VALUES (
      'LB', v_lb_supplier, v_estimated_observation, 'accepted_as_verified', v_reviewer_id,
      'An estimate must remain planning-only and cannot satisfy verification.'
    );
    RAISE EXCEPTION 'FAIL: estimated evidence was accepted as verified';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  INSERT INTO public.supplier_evidence_review_events (
    country_code, supplier_id, evidence_observation_id, decision, reviewed_by, notes
  ) VALUES (
    'LB', v_lb_supplier, v_observation, 'accepted_as_verified', v_reviewer_id,
    'Independently checked against the cited shipping terms.'
  ) RETURNING id INTO v_review_event;

  INSERT INTO public.supplier_evidence_review_events (
    country_code, supplier_id, evidence_observation_id, decision, reviewed_by, notes
  ) VALUES (
    'LB', v_lb_supplier, v_second_observation, 'kept_as_reported', v_reviewer_id,
    'Supplier statement retained as reported; not independently verified.'
  );

  BEGIN
    INSERT INTO public.supplier_evidence_review_events (
      country_code, supplier_id, evidence_observation_id, decision,
      reviewed_by, supersedes_review_event_id, notes
    ) VALUES (
      'LB', v_lb_supplier, v_second_observation, 'needs_clarification',
      v_reviewer_id, v_review_event,
      'A review for a different observation must not be superseded.'
    );
    RAISE EXCEPTION 'FAIL: review event superseded an event for a different observation';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  INSERT INTO public.supplier_evidence_review_events (
    country_code, supplier_id, evidence_observation_id, decision,
    reviewed_by, supersedes_review_event_id, notes
  ) VALUES (
    'LB', v_lb_supplier, v_observation, 'needs_clarification',
    v_reviewer_id, v_review_event,
    'Valid same-observation review supersession.'
  );

  SELECT count(*) INTO v_count
  FROM public.supplier_evidence_observations
  WHERE country_code = 'LB' AND supplier_id = v_lb_supplier
    AND field_key = 'ships_to_lebanon';
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: evidence history was overwritten; expected two observations, got %', v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.supplier_evidence_review_events
  WHERE country_code = 'LB' AND supplier_id = v_lb_supplier;
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'FAIL: expected three append-only review events including a valid supersession, got %', v_count;
  END IF;

  -- Even an owner-level test session cannot rewrite or delete historical evidence.
  BEGIN
    UPDATE public.supplier_evidence_observations
       SET confidence = 0.1
     WHERE id = v_observation;
    RAISE EXCEPTION 'FAIL: append-only observation update was accepted';
  EXCEPTION WHEN SQLSTATE '55000' THEN
    NULL;
  END;

  BEGIN
    DELETE FROM public.supplier_evidence_review_events
     WHERE id = v_review_event;
    RAISE EXCEPTION 'FAIL: append-only review deletion was accepted';
  EXCEPTION WHEN SQLSTATE '55000' THEN
    NULL;
  END;

  UPDATE public.supplier_evidence_capture_runs
     SET status = 'completed', completed_at = now()
   WHERE id = v_lb_run AND country_code = 'LB';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'FAIL: capture run did not transition to completed';
  END IF;

  BEGIN
    UPDATE public.supplier_evidence_capture_runs
       SET status = 'failed', completed_at = now()
     WHERE id = v_lb_run AND country_code = 'LB';
    RAISE EXCEPTION 'FAIL: terminal capture run was allowed to transition again';
  EXCEPTION WHEN SQLSTATE '55000' THEN
    NULL;
  END;

  RAISE NOTICE 'PASS: supplier evidence ledger country isolation, idempotency, history and grants';
END;
$$;
