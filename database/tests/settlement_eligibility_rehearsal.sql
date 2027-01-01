-- Disposable regression against installed 0033. Synthetic evidence only.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='12s';
SET LOCAL statement_timeout='30s';
DO $guard$
BEGIN
 IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_eligibility'
 OR current_user <> 'postgres' OR current_database() <> 'postgres'
 OR inet_server_addr() IS NOT NULL
 OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
 OR EXISTS (SELECT FROM public.suppliers) OR EXISTS (SELECT FROM public.orders)
 OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_payment_terms)
 OR EXISTS (SELECT FROM public.supplier_orders) OR EXISTS (SELECT FROM public.supplier_settlements)
 OR EXISTS (SELECT FROM public.financial_ledger_entries)
 OR EXISTS (SELECT FROM private.zm_settlement_clearance)
 OR EXISTS (SELECT FROM private.zm_settlement_reservations) THEN
  RAISE EXCEPTION 'Requires empty disposable LB stack';
 END IF;
END $guard$;
-- synthetic fixture constructor, restricted to the migration/test owner; no exposed RPC.
CREATE FUNCTION private.zm_rehearsal_fixture(case_name text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $fixture$
DECLARE
 a uuid; b uuid; ta uuid; tb uuid; o uuid; p uuid; sub uuid; sub_b uuid; ref text;
 t timestamptz:=now(); actor CONSTANT uuid:='31dec000-0000-4000-8000-000000000002';
BEGIN
 INSERT INTO public.suppliers(country_code,name,status) VALUES('LB','Synthetic A','approved') RETURNING id INTO STRICT a;
 INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
 VALUES('LB',a,CASE WHEN case_name='suspended_terms' THEN 'suspended' ELSE 'approved' END,'USD','https://example.invalid/terms',actor,t) RETURNING id INTO STRICT ta;
 INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
 VALUES('LB','ci-release-'||case_name,'USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-release-'||case_name) RETURNING id INTO STRICT o;
 INSERT INTO public.payments(country_code,order_id,provider,status,currency,amount_minor,processor_fee_minor,captured_at)
 VALUES('LB',o,'synthetic',CASE WHEN case_name='delivery_without_capture' THEN 'pending' ELSE 'captured' END,'USD',
 CASE WHEN case_name='insufficient_capture' THEN 400 ELSE 1000 END,CASE WHEN case_name='invalid_net_clearance' THEN 10 ELSE 0 END,
 CASE WHEN case_name='delivery_without_capture' THEN NULL ELSE t END) RETURNING id INTO STRICT p;
 INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at,supplier_order_reference)
 VALUES('LB',o,a,ta,CASE WHEN case_name='capture_without_delivery' THEN 'accepted' ELSE 'delivered' END,'USD',
 CASE WHEN case_name IN ('combined_obligations','concurrent','exact_budget','batch') THEN 600 ELSE 500 END,
 CASE WHEN case_name='capture_without_delivery' THEN NULL ELSE t END,'A') RETURNING id INTO STRICT sub;
 IF case_name NOT IN ('no_clearance','held_no_clearance','held_without_clearance_upgrade') THEN
  INSERT INTO private.zm_settlement_clearance(country_code,order_id,payment_id,currency,cleared_minor,provider_report_ref,bank_credit_ref,reconciled_at)
  VALUES('LB',o,p,'USD',CASE WHEN case_name='insufficient_capture' THEN 400 ELSE 1000 END,'synthetic-report','synthetic-bank-credit',t);
 END IF;
 IF case_name IN ('combined_obligations','concurrent','exact_budget','batch') THEN
  -- Distinct suborders avoid a duplicate-key wait masking epoch contention.
  FOREACH ref IN ARRAY (CASE WHEN case_name='concurrent' THEN ARRAY['B','C','D'] ELSE ARRAY['B'] END) LOOP
  INSERT INTO public.suppliers(country_code,name,status) VALUES('LB','Synthetic '||ref,'approved') RETURNING id INTO STRICT b;
  INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
  VALUES('LB',b,'approved','USD','https://example.invalid/terms-b',actor,t) RETURNING id INTO STRICT tb;
  INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at,supplier_order_reference)
  VALUES('LB',o,b,tb,'delivered','USD',600,t,ref) RETURNING id INTO STRICT sub_b;
  END LOOP;
 END IF;
 RETURN o;
END $fixture$;
REVOKE ALL ON FUNCTION private.zm_rehearsal_fixture(text) FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO auth.users(id) VALUES('31dec000-0000-4000-8000-000000000002');
\if :concurrency
-- The four independent sessions need a committed synthetic fixture.
-- This mode runs only as the final step of the unseeded local disposable stack.
SELECT private.zm_rehearsal_fixture('concurrent');
COMMIT;
\else
DO $cases$
DECLARE
 c text; oid uuid; so public.supplier_orders%ROWTYPE; other public.supplier_orders%ROWTYPE;
 expected text; actual text; sid uuid; actor text; other_order uuid;
BEGIN
 FOREACH actor IN ARRAY ARRAY['service_role','anon','authenticated'] LOOP
  IF has_table_privilege(actor,'private.zm_settlement_clearance','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_any_column_privilege(actor,'private.zm_settlement_clearance','SELECT,INSERT,UPDATE,REFERENCES')
     OR has_any_column_privilege(actor,'private.zm_settlement_reservations','SELECT,INSERT,UPDATE,REFERENCES')
     OR (actor <> 'service_role' AND has_table_privilege(actor,'public.supplier_settlements','SELECT,INSERT,UPDATE,DELETE'))
     OR has_table_privilege(actor,'private.zm_settlement_reservations','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege(actor,'public.supplier_settlements','TRUNCATE,TRIGGER')
     OR has_function_privilege(actor,'private.zm_settlement_guard()','EXECUTE')
     OR has_function_privilege(actor,'private.zm_rehearsal_fixture(text)','EXECUTE')
     OR has_function_privilege(actor,'private.zm_reserve_settlement()','EXECUTE') THEN
   RAISE EXCEPTION 'Synthetic evidence/function ACL leaked to %',actor;
  END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_class cl WHERE cl.oid IN ('private.zm_settlement_clearance'::regclass,
     'private.zm_settlement_reservations'::regclass) AND relrowsecurity) <> 2 THEN
   RAISE EXCEPTION 'Private evidence RLS missing';
 END IF;
 RAISE NOTICE 'PASS clearance ACL isolated';
 BEGIN
  SET LOCAL ROLE service_role;
  PERFORM 1 FROM private.zm_settlement_clearance;
  RAISE EXCEPTION 'service_role read protected clearance';
 EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS service_role cannot read clearance directly';
 END;
 BEGIN
  SET LOCAL ROLE service_role;
  INSERT INTO private.zm_settlement_clearance(country_code,order_id,payment_id,currency,cleared_minor,provider_report_ref,bank_credit_ref,reconciled_at)
   VALUES('LB','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','USD',1000,'forged','forged',now());
  RAISE EXCEPTION 'service_role manufactured clearance';
 EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS service_role cannot manufacture clearance';
 END;
 RESET ROLE;
 FOREACH c IN ARRAY ARRAY['capture_without_delivery','delivery_without_capture','suspended_terms','overpay','wrong_currency','insufficient_capture','combined_obligations','no_clearance','invalid_net_clearance','held_no_clearance','positive_eligible','payout_disabled','reserved_immutable',
  'paused_supplier','early_reconciliation','order_cap','refunded','wrong_market','wrong_supplier','cross_order',
  'processing','paid','held_upgrade','held_payout','reserved_update','reparent','exact_budget','retry','batch','blank_ref',
  'future_reconciliation','future_delivery','cancelled_order','refund_required','future_approval',
  'wrong_clearance_currency','blank_report','chargeback','held_without_clearance_upgrade'] LOOP
  expected:=CASE c WHEN 'capture_without_delivery' THEN 'zm_eligibility_delivery'
   WHEN 'delivery_without_capture' THEN 'zm_eligibility_capture' WHEN 'suspended_terms' THEN 'zm_eligibility_terms'
   WHEN 'overpay' THEN 'zm_eligibility_payable' WHEN 'wrong_currency' THEN 'zm_eligibility_currency'
   WHEN 'insufficient_capture' THEN 'zm_clearance_budget' WHEN 'combined_obligations' THEN 'zm_clearance_budget'
   WHEN 'no_clearance' THEN 'zm_clearance_required' WHEN 'invalid_net_clearance' THEN 'zm_clearance_invalid'
   WHEN 'future_reconciliation' THEN 'zm_eligibility_capture'
   WHEN 'future_delivery' THEN 'zm_eligibility_delivery'
   WHEN 'cancelled_order' THEN 'zm_eligibility_order'
   WHEN 'refund_required' THEN 'zm_eligibility_order'
   WHEN 'future_approval' THEN 'zm_eligibility_terms'
   WHEN 'wrong_clearance_currency' THEN 'zm_eligibility_currency'
   WHEN 'blank_report' THEN 'zm_provider_ref_required'
   WHEN 'chargeback' THEN 'zm_eligibility_capture'
   WHEN 'held_without_clearance_upgrade' THEN 'zm_clearance_required'
   WHEN 'paused_supplier' THEN 'zm_eligibility_terms'
   WHEN 'early_reconciliation' THEN 'zm_eligibility_capture'
   WHEN 'refunded' THEN 'zm_eligibility_capture'
   WHEN 'order_cap' THEN 'zm_clearance_invalid'
   WHEN 'wrong_market' THEN 'zm_eligibility_market'
   WHEN 'wrong_supplier' THEN 'zm_eligibility_identity'
   WHEN 'cross_order' THEN 'zm_clearance_payment_order_fk'
   WHEN 'processing' THEN 'zm_payout_disabled' WHEN 'paid' THEN 'zm_payout_disabled'
   WHEN 'held_payout' THEN 'zm_payout_disabled'
   WHEN 'reserved_update' THEN 'zm_reserved_immutable'
   WHEN 'reparent' THEN 'zm_reservation_suborder_fk'
   WHEN 'batch' THEN 'zm_clearance_budget'
   WHEN 'blank_ref' THEN 'zm_bank_ref_required'
   WHEN 'payout_disabled' THEN 'zm_payout_disabled' WHEN 'reserved_immutable' THEN 'zm_reserved_immutable' ELSE NULL END;
  BEGIN
   oid:=private.zm_rehearsal_fixture(c);
   SELECT * INTO STRICT so FROM public.supplier_orders WHERE order_id=oid AND supplier_order_reference='A';
   IF c IN ('reparent','cross_order') THEN
    other_order:=private.zm_rehearsal_fixture('second_order');
   END IF;
   CASE c
    WHEN 'future_reconciliation' THEN UPDATE private.zm_settlement_clearance SET reconciled_at=now()+interval '1 day';
    WHEN 'future_delivery' THEN UPDATE public.supplier_orders SET delivered_at=now()+interval '1 day';
    WHEN 'future_approval' THEN UPDATE public.supplier_payment_terms SET approved_at=now()+interval '1 day';
    WHEN 'cancelled_order' THEN UPDATE public.orders SET status='cancelled';
    WHEN 'refund_required' THEN UPDATE public.orders SET status='refund_required';
    WHEN 'chargeback' THEN UPDATE public.payments SET status='chargeback';
    WHEN 'wrong_clearance_currency' THEN UPDATE private.zm_settlement_clearance SET currency='EUR';
    WHEN 'blank_report' THEN UPDATE private.zm_settlement_clearance SET provider_report_ref='  ';
    WHEN 'paused_supplier' THEN UPDATE public.suppliers SET status='paused' WHERE id=so.supplier_id;
    WHEN 'early_reconciliation' THEN UPDATE private.zm_settlement_clearance SET reconciled_at=now()-interval '1 minute';
    WHEN 'order_cap' THEN UPDATE public.orders SET subtotal_minor=900,total_minor=900;
    WHEN 'refunded' THEN UPDATE public.payments SET status='refunded';
    WHEN 'blank_ref' THEN UPDATE private.zm_settlement_clearance SET bank_credit_ref=chr(9);
    WHEN 'cross_order' THEN
     DELETE FROM private.zm_settlement_clearance WHERE order_id=other_order;
     UPDATE private.zm_settlement_clearance SET payment_id=(SELECT id FROM public.payments WHERE order_id=other_order);
    ELSE NULL;
   END CASE;
   SET LOCAL ROLE service_role;
   IF c='batch' THEN
    INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
     SELECT 'LB',id,supplier_id,'eligible','USD',600 FROM public.supplier_orders WHERE order_id=oid;
    RAISE EXCEPTION 'Oversubscribed batch accepted';
   END IF;
   INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor,
                                          approved_by,approved_at,paid_at,transfer_reference)
   VALUES(CASE WHEN c='wrong_market' THEN 'EG' ELSE 'LB' END,so.id,
    CASE WHEN c='wrong_supplier' THEN gen_random_uuid() ELSE so.supplier_id END,
    CASE WHEN c IN ('held_no_clearance','held_upgrade','held_payout','held_without_clearance_upgrade') THEN 'held'
         WHEN c='payout_disabled' THEN 'approved' WHEN c IN ('processing','paid') THEN c ELSE 'eligible' END,
    CASE WHEN c='wrong_currency' THEN 'EUR' ELSE 'USD' END,
    CASE WHEN c='overpay' THEN 501 WHEN c='combined_obligations' THEN 600 ELSE 500 END,
    CASE WHEN c IN ('payout_disabled','processing','paid') THEN '31dec000-0000-4000-8000-000000000002'::uuid END,
    CASE WHEN c IN ('payout_disabled','processing','paid') THEN now() END,
    CASE WHEN c='paid' THEN now() END, CASE WHEN c='paid' THEN 'synthetic' END) RETURNING id INTO STRICT sid;
   IF c IN ('combined_obligations','exact_budget') THEN
    SELECT * INTO STRICT other FROM public.supplier_orders WHERE order_id=oid AND supplier_order_reference='B';
    INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
    VALUES('LB',other.id,other.supplier_id,'eligible','USD',CASE WHEN c='exact_budget' THEN 500 ELSE 600 END);
   ELSIF c IN ('held_upgrade','held_without_clearance_upgrade') THEN
    UPDATE public.supplier_settlements SET status='eligible' WHERE id=sid;
   ELSIF c='held_payout' THEN
    UPDATE public.supplier_settlements SET status='approved' WHERE id=sid;
   ELSIF c='reserved_update' THEN
    UPDATE public.supplier_settlements SET amount_minor=1 WHERE id=sid;
   ELSIF c='reparent' THEN
    UPDATE public.supplier_orders SET order_id=other_order WHERE id=so.id;
   ELSIF c='retry' THEN
    INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
     VALUES('LB',so.id,so.supplier_id,'eligible','USD',500) ON CONFLICT DO NOTHING;
    UPDATE public.supplier_settlements SET status=status WHERE id=sid;
   ELSIF c='reserved_immutable' THEN
    DELETE FROM public.supplier_settlements WHERE id=sid;
   END IF;
   IF expected IS NOT NULL THEN RAISE EXCEPTION 'Unexpected acceptance %',c; END IF;
   RESET ROLE;
   IF (SELECT count(*) FROM private.zm_settlement_reservations) <>
      (CASE WHEN c='held_no_clearance' THEN 0 WHEN c='exact_budget' THEN 2 ELSE 1 END)
      OR (SELECT count(*) FROM private.zm_settlement_reservations) <>
         (SELECT count(*) FROM public.supplier_settlements WHERE status='eligible')
      OR EXISTS (SELECT FROM private.zm_settlement_clearance
                 WHERE reservation_epoch<>(SELECT count(*) FROM private.zm_settlement_reservations))
      OR EXISTS (SELECT FROM public.financial_ledger_entries) THEN
    RAISE EXCEPTION 'Incorrect reservation or ledger count %',c;
   END IF;
   RAISE EXCEPTION 'Rollback successful fixture' USING ERRCODE='ZX003';
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN
   GET STACKED DIAGNOSTICS actual=CONSTRAINT_NAME;
   IF SQLSTATE <> (CASE WHEN c IN ('cross_order','reparent') THEN '23503' ELSE '23514' END)
      OR expected IS NULL OR expected IS DISTINCT FROM actual THEN RAISE; END IF;
   RAISE NOTICE 'PASS eligibility rejected % by %',c,actual;
  WHEN SQLSTATE 'ZX003' THEN RAISE NOTICE 'PASS eligibility positive %',c;
  END;
  RESET ROLE;
  IF EXISTS(SELECT FROM public.orders) OR EXISTS(SELECT FROM public.suppliers)
    OR EXISTS(SELECT FROM public.payments) OR EXISTS(SELECT FROM private.zm_settlement_clearance)
    OR EXISTS(SELECT FROM private.zm_settlement_reservations) OR EXISTS(SELECT FROM public.supplier_settlements) THEN
   RAISE EXCEPTION 'Fixture leaked: %',c;
  END IF;
 END LOOP;
END $cases$;
ROLLBACK;
DO $cleanup$
BEGIN
 IF EXISTS (SELECT FROM private.zm_settlement_clearance)
 OR EXISTS (SELECT FROM private.zm_settlement_reservations)
 OR to_regprocedure('private.zm_rehearsal_fixture(text)') IS NOT NULL OR EXISTS(SELECT FROM public.orders)
 OR EXISTS(SELECT FROM public.supplier_settlements) OR EXISTS(SELECT FROM auth.users WHERE id='31dec000-0000-4000-8000-000000000002') THEN
  RAISE EXCEPTION 'Sequential regression rollback failed';
 END IF;
 RAISE NOTICE 'PASS eligibility rollback removed fixtures and preserved migration';
END $cleanup$;
\endif
