-- Isolated native baseline reproduction and same-row candidate constraints. Not a migration.
-- No funds move. Actual clearance, cross-table amount/terms/delivery gates and concurrent release remain unresolved.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
  IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_settlement'
    OR current_user <> 'postgres' OR current_database() <> 'postgres'
    OR inet_server_addr() IS NOT NULL
    OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
    OR EXISTS (SELECT FROM public.suppliers)
    OR EXISTS (SELECT FROM public.orders)
    OR EXISTS (SELECT FROM public.payments)
    OR EXISTS (SELECT FROM public.supplier_payment_terms)
    OR EXISTS (SELECT FROM public.supplier_orders)
    OR EXISTS (SELECT FROM public.supplier_settlements)
    OR EXISTS (SELECT FROM public.financial_ledger_entries) THEN
    RAISE EXCEPTION 'Requires empty local LB rehearsal';
  END IF;
END $guard$;
INSERT INTO auth.users(id) VALUES ('31dec000-0000-4000-8000-000000000001');
SET LOCAL ROLE service_role;
DO $cases$
DECLARE
  scenario text;
  fixture_approver CONSTANT uuid := '31dec000-0000-4000-8000-000000000001';
  a uuid; b uuid; ta uuid; tb uuid; o uuid; sub uuid; sub_b uuid; p uuid; settle uuid;
  t timestamptz := now();
  expected_constraint text;
  actual_constraint text;
BEGIN
  IF current_user <> 'service_role' THEN RAISE EXCEPTION 'Wrong probe role'; END IF;
  FOREACH scenario IN ARRAY ARRAY['capture_without_delivery','delivery_without_capture','suspended_terms','overpay','wrong_currency','paid_without_transfer','delivered_without_timestamp','insufficient_capture','captured_without_timestamp','combined_obligations'] LOOP
    expected_constraint := CASE scenario
      WHEN 'paid_without_transfer' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'paid_blank_transfer' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'paid_no_timestamp' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'delivered_without_timestamp' THEN 'zm_delivered_timestamp_required'
      WHEN 'captured_without_timestamp' THEN 'zm_captured_timestamp_required'
      ELSE NULL END;
    BEGIN
      INSERT INTO public.suppliers(country_code,name,status)
        VALUES ('LB','Synthetic A','approved') RETURNING id INTO STRICT a;
      INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
        VALUES ('LB',a,CASE WHEN scenario='suspended_terms' THEN 'suspended' ELSE 'approved' END,
          'USD','https://example.invalid/terms',fixture_approver,t) RETURNING id INTO STRICT ta;
      INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
        VALUES ('LB','ci-settlement-'||scenario,'USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-settlement-'||scenario)
        RETURNING id INTO STRICT o;
      INSERT INTO public.payments(country_code,order_id,provider,status,currency,amount_minor,captured_at)
        VALUES ('LB',o,'synthetic',CASE WHEN scenario='delivery_without_capture' THEN 'pending' ELSE 'captured' END,
          'USD',CASE WHEN scenario='insufficient_capture' THEN 400 ELSE 1000 END,
          CASE WHEN scenario IN ('delivery_without_capture','captured_without_timestamp') THEN NULL ELSE t END)
        RETURNING id INTO STRICT p;
      INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at)
        VALUES ('LB',o,a,ta,CASE WHEN scenario='capture_without_delivery' THEN 'accepted' ELSE 'delivered' END,'USD',
          CASE WHEN scenario='combined_obligations' THEN 600 ELSE 500 END,
          CASE WHEN scenario IN ('capture_without_delivery','delivered_without_timestamp') THEN NULL ELSE t END)
        RETURNING id INTO STRICT sub;
      INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor,approved_by,approved_at,paid_at,transfer_reference)
        VALUES ('LB',sub,a,CASE WHEN scenario LIKE 'paid_%' OR scenario='positive_paid_shape' THEN 'paid'
          WHEN scenario='positive_held_shape' THEN 'held' ELSE 'eligible' END,
          CASE WHEN scenario='wrong_currency' THEN 'EUR' ELSE 'USD' END,
          CASE WHEN scenario='overpay' THEN 501 WHEN scenario='combined_obligations' THEN 600 ELSE 500 END,
          fixture_approver,t,CASE WHEN scenario='paid_no_timestamp' THEN NULL ELSE t END,
          CASE WHEN scenario='paid_without_transfer' THEN NULL WHEN scenario='paid_blank_transfer' THEN '   ' ELSE 'synthetic-reference' END)
        RETURNING id INTO STRICT settle;
      IF scenario='combined_obligations' THEN
        INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','Synthetic B','approved') RETURNING id INTO STRICT b;
        INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
          VALUES ('LB',b,'approved','USD','https://example.invalid/terms-b',fixture_approver,t) RETURNING id INTO STRICT tb;
        INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at)
          VALUES ('LB',o,b,tb,'delivered','USD',600,t) RETURNING id INTO STRICT sub_b;
        INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
          VALUES ('LB',sub_b,b,'eligible','USD',600) RETURNING id INTO STRICT settle;
        IF (SELECT sum(s.amount_minor) FROM public.supplier_settlements s JOIN public.supplier_orders so
            ON so.country_code=s.country_code AND so.id=s.supplier_order_id WHERE so.order_id=o) <> 1200 THEN
          RAISE EXCEPTION 'Combined-obligation fixture did not establish 1200';
        END IF;
      END IF;
      RAISE EXCEPTION 'Rollback baseline fixture' USING ERRCODE='ZX002';
    EXCEPTION
      WHEN SQLSTATE 'ZX002' THEN RAISE NOTICE 'REPRODUCED settlement gap: %',scenario;
    END;
    IF EXISTS (SELECT FROM public.orders) OR EXISTS (SELECT FROM public.suppliers)
       OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_orders)
       OR EXISTS (SELECT FROM public.supplier_payment_terms) OR EXISTS (SELECT FROM public.supplier_settlements) THEN
      RAISE EXCEPTION 'Scenario leaked its fixture: %',scenario;
    END IF;
  END LOOP;
END $cases$;
RESET ROLE;
ROLLBACK;
DO $cleanup$
BEGIN
  IF EXISTS (SELECT FROM public.suppliers) OR EXISTS (SELECT FROM public.orders)
    OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_payment_terms)
    OR EXISTS (SELECT FROM public.supplier_orders) OR EXISTS (SELECT FROM public.supplier_settlements)
    OR EXISTS (SELECT FROM public.financial_ledger_entries)
    OR EXISTS (SELECT FROM auth.users WHERE id='31dec000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT FROM pg_constraint WHERE conname IN ('zm_captured_timestamp_required','zm_delivered_timestamp_required','zm_paid_transfer_evidence_required')) THEN
    RAISE EXCEPTION 'Settlement rehearsal rollback failed';
  END IF;
  RAISE NOTICE 'PASS settlement outer rollback';
END $cleanup$;
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
  IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_settlement'
    OR current_user <> 'postgres' OR current_database() <> 'postgres'
    OR inet_server_addr() IS NOT NULL
    OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
    OR EXISTS (SELECT FROM public.suppliers)
    OR EXISTS (SELECT FROM public.orders)
    OR EXISTS (SELECT FROM public.payments)
    OR EXISTS (SELECT FROM public.supplier_payment_terms)
    OR EXISTS (SELECT FROM public.supplier_orders)
    OR EXISTS (SELECT FROM public.supplier_settlements)
    OR EXISTS (SELECT FROM public.financial_ledger_entries) THEN
    RAISE EXCEPTION 'Requires empty local LB rehearsal';
  END IF;
END $guard$;
-- Same-row candidate constraints only. Do not confuse recorded capture with collection.
ALTER TABLE public.payments ADD CONSTRAINT zm_captured_timestamp_required
  CHECK (status <> 'captured' OR captured_at IS NOT NULL);
ALTER TABLE public.supplier_orders ADD CONSTRAINT zm_delivered_timestamp_required
  CHECK (status <> 'delivered' OR delivered_at IS NOT NULL);
ALTER TABLE public.supplier_settlements ADD CONSTRAINT zm_paid_transfer_evidence_required
  CHECK (status <> 'paid' OR (paid_at IS NOT NULL AND transfer_reference IS NOT NULL AND length(btrim(transfer_reference)) > 0));
INSERT INTO auth.users(id) VALUES ('31dec000-0000-4000-8000-000000000001');
SET LOCAL ROLE service_role;
DO $cases$
DECLARE
  scenario text;
  fixture_approver CONSTANT uuid := '31dec000-0000-4000-8000-000000000001';
  a uuid; b uuid; ta uuid; tb uuid; o uuid; sub uuid; sub_b uuid; p uuid; settle uuid;
  t timestamptz := now();
  expected_constraint text;
  actual_constraint text;
BEGIN
  IF current_user <> 'service_role' THEN RAISE EXCEPTION 'Wrong probe role'; END IF;
  FOREACH scenario IN ARRAY ARRAY['paid_without_transfer','paid_blank_transfer','paid_no_timestamp','delivered_without_timestamp','captured_without_timestamp','positive_paid_shape','positive_held_shape'] LOOP
    expected_constraint := CASE scenario
      WHEN 'paid_without_transfer' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'paid_blank_transfer' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'paid_no_timestamp' THEN 'zm_paid_transfer_evidence_required'
      WHEN 'delivered_without_timestamp' THEN 'zm_delivered_timestamp_required'
      WHEN 'captured_without_timestamp' THEN 'zm_captured_timestamp_required'
      ELSE NULL END;
    BEGIN
      INSERT INTO public.suppliers(country_code,name,status)
        VALUES ('LB','Synthetic A','approved') RETURNING id INTO STRICT a;
      INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
        VALUES ('LB',a,CASE WHEN scenario='suspended_terms' THEN 'suspended' ELSE 'approved' END,
          'USD','https://example.invalid/terms',fixture_approver,t) RETURNING id INTO STRICT ta;
      INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
        VALUES ('LB','ci-settlement-'||scenario,'USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-settlement-'||scenario)
        RETURNING id INTO STRICT o;
      INSERT INTO public.payments(country_code,order_id,provider,status,currency,amount_minor,captured_at)
        VALUES ('LB',o,'synthetic',CASE WHEN scenario='delivery_without_capture' THEN 'pending' ELSE 'captured' END,
          'USD',CASE WHEN scenario='insufficient_capture' THEN 400 ELSE 1000 END,
          CASE WHEN scenario IN ('delivery_without_capture','captured_without_timestamp') THEN NULL ELSE t END)
        RETURNING id INTO STRICT p;
      INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at)
        VALUES ('LB',o,a,ta,CASE WHEN scenario='capture_without_delivery' THEN 'accepted' ELSE 'delivered' END,'USD',
          CASE WHEN scenario='combined_obligations' THEN 600 ELSE 500 END,
          CASE WHEN scenario IN ('capture_without_delivery','delivered_without_timestamp') THEN NULL ELSE t END)
        RETURNING id INTO STRICT sub;
      INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor,approved_by,approved_at,paid_at,transfer_reference)
        VALUES ('LB',sub,a,CASE WHEN scenario LIKE 'paid_%' OR scenario='positive_paid_shape' THEN 'paid'
          WHEN scenario='positive_held_shape' THEN 'held' ELSE 'eligible' END,
          CASE WHEN scenario='wrong_currency' THEN 'EUR' ELSE 'USD' END,
          CASE WHEN scenario='overpay' THEN 501 WHEN scenario='combined_obligations' THEN 600 ELSE 500 END,
          fixture_approver,t,CASE WHEN scenario='paid_no_timestamp' THEN NULL ELSE t END,
          CASE WHEN scenario='paid_without_transfer' THEN NULL WHEN scenario='paid_blank_transfer' THEN '   ' ELSE 'synthetic-reference' END)
        RETURNING id INTO STRICT settle;
      IF scenario='combined_obligations' THEN
        INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','Synthetic B','approved') RETURNING id INTO STRICT b;
        INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
          VALUES ('LB',b,'approved','USD','https://example.invalid/terms-b',fixture_approver,t) RETURNING id INTO STRICT tb;
        INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at)
          VALUES ('LB',o,b,tb,'delivered','USD',600,t) RETURNING id INTO STRICT sub_b;
        INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
          VALUES ('LB',sub_b,b,'eligible','USD',600) RETURNING id INTO STRICT settle;
        IF (SELECT sum(s.amount_minor) FROM public.supplier_settlements s JOIN public.supplier_orders so
            ON so.country_code=s.country_code AND so.id=s.supplier_order_id WHERE so.order_id=o) <> 1200 THEN
          RAISE EXCEPTION 'Combined-obligation fixture did not establish 1200';
        END IF;
      END IF;
      IF expected_constraint IS NOT NULL THEN RAISE EXCEPTION 'Candidate unexpectedly accepted %',scenario; END IF;
      RAISE EXCEPTION 'Rollback positive fixture' USING ERRCODE='ZX002';
    EXCEPTION
      WHEN check_violation THEN
        GET STACKED DIAGNOSTICS actual_constraint=CONSTRAINT_NAME;
        IF expected_constraint IS DISTINCT FROM actual_constraint OR expected_constraint IS NULL THEN RAISE; END IF;
        RAISE NOTICE 'PASS settlement candidate rejected % by %',scenario,actual_constraint;
      WHEN SQLSTATE 'ZX002' THEN
        RAISE NOTICE 'PASS settlement positive record shape: % (not release authorization)',scenario;
    END;
    IF EXISTS (SELECT FROM public.orders) OR EXISTS (SELECT FROM public.suppliers)
       OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_orders)
       OR EXISTS (SELECT FROM public.supplier_payment_terms) OR EXISTS (SELECT FROM public.supplier_settlements) THEN
      RAISE EXCEPTION 'Scenario leaked its fixture: %',scenario;
    END IF;
  END LOOP;
END $cases$;
RESET ROLE;
ROLLBACK;
DO $cleanup$
BEGIN
  IF EXISTS (SELECT FROM public.suppliers) OR EXISTS (SELECT FROM public.orders)
    OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_payment_terms)
    OR EXISTS (SELECT FROM public.supplier_orders) OR EXISTS (SELECT FROM public.supplier_settlements)
    OR EXISTS (SELECT FROM public.financial_ledger_entries)
    OR EXISTS (SELECT FROM auth.users WHERE id='31dec000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT FROM pg_constraint WHERE conname IN ('zm_captured_timestamp_required','zm_delivered_timestamp_required','zm_paid_transfer_evidence_required')) THEN
    RAISE EXCEPTION 'Settlement rehearsal rollback failed';
  END IF;
  RAISE NOTICE 'PASS settlement outer rollback';
END $cleanup$;
