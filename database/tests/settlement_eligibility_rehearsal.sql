-- TEST-ONLY: candidate eligibility guard and synthetic reconciliation evidence.
-- Run only on the fresh disposable full-schema LB stack. This is not a migration.
-- Reconciliation inputs are synthetic; neither actual bank clearance nor payout is authorized.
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
 OR EXISTS (SELECT FROM public.financial_ledger_entries) THEN
  RAISE EXCEPTION 'Requires empty disposable LB stack';
 END IF;
END $guard$;
-- Deliberately supports only one reconciled capture per order in this prototype.
CREATE TABLE private.zm_rehearsal_clearance (
 country_code char(2) NOT NULL CHECK(country_code='LB'),
 order_id uuid NOT NULL, payment_id uuid NOT NULL,
 currency char(3) NOT NULL, cleared_minor bigint NOT NULL CHECK(cleared_minor>0),
 provider_report_ref text NOT NULL CHECK(length(btrim(provider_report_ref))>0),
 bank_credit_ref text NOT NULL CHECK(length(btrim(bank_credit_ref))>0),
 reconciled_at timestamptz NOT NULL,
 reservation_epoch bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(country_code,order_id), UNIQUE(country_code,payment_id),
 FOREIGN KEY(country_code,order_id) REFERENCES public.orders(country_code,id),
 FOREIGN KEY(country_code,payment_id) REFERENCES public.payments(country_code,id)
);
ALTER TABLE private.zm_rehearsal_clearance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.zm_rehearsal_clearance FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION private.zm_rehearsal_eligibility() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE
 so public.supplier_orders%ROWTYPE; terms public.supplier_payment_terms%ROWTYPE;
 pay public.payments%ROWTYPE; ord public.orders%ROWTYPE; sup public.suppliers%ROWTYPE;
 evidence private.zm_rehearsal_clearance%ROWTYPE; reserved numeric;
BEGIN
 -- A reserved obligation cannot disappear or change identity through a direct write.
 IF TG_OP='DELETE' THEN
  IF OLD.status IN ('eligible','approved','processing','paid') THEN
   RAISE EXCEPTION 'Reserved obligation must not be deleted' USING ERRCODE='23514', CONSTRAINT='zm_reserved_immutable';
  END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.status IN ('eligible','approved','processing','paid') AND NEW IS DISTINCT FROM OLD THEN
   RAISE EXCEPTION 'Reserved obligation requires a separately authorized lifecycle' USING ERRCODE='23514', CONSTRAINT='zm_reserved_immutable';
  END IF;
 END IF;
 IF NEW.status IN ('approved','processing','paid') THEN
  RAISE EXCEPTION 'Payout authorization not implemented by this prototype' USING ERRCODE='23514', CONSTRAINT='zm_payout_disabled';
 END IF;
 IF NEW.status <> 'eligible' THEN RETURN NEW; END IF;
 IF NEW.country_code IS DISTINCT FROM 'LB' THEN
  RAISE EXCEPTION 'Invalid market' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_market';
 END IF;
 -- Obtain the existing suborder reference, then serialize all reservations on the
 -- same clearance row. A version write creates a conflict at stronger isolation.
 SELECT * INTO so FROM public.supplier_orders WHERE country_code=NEW.country_code AND id=NEW.supplier_order_id;
 IF NOT FOUND OR so.supplier_id IS DISTINCT FROM NEW.supplier_id THEN
  RAISE EXCEPTION 'Supplier identity mismatch' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_identity';
 END IF;
 UPDATE private.zm_rehearsal_clearance SET reservation_epoch=reservation_epoch+1
 WHERE country_code=NEW.country_code AND order_id=so.order_id RETURNING * INTO evidence;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Reconciled clearance required' USING ERRCODE='23514', CONSTRAINT='zm_clearance_required';
 END IF;
 -- Read and lock fresh authoritative rows after serializing the clearance key.
 SELECT * INTO so FROM public.supplier_orders WHERE country_code=NEW.country_code AND id=NEW.supplier_order_id FOR SHARE;
 IF NOT FOUND OR so.order_id IS DISTINCT FROM evidence.order_id OR so.supplier_id IS DISTINCT FROM NEW.supplier_id THEN
  RAISE EXCEPTION 'Supplier/order identity changed' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_identity';
 END IF;
 IF so.status IS DISTINCT FROM 'delivered' OR so.delivered_at IS NULL THEN
  RAISE EXCEPTION 'Successful delivery evidence required' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_delivery';
 END IF;
 SELECT * INTO terms FROM public.supplier_payment_terms WHERE country_code=NEW.country_code AND id=so.payment_terms_id FOR SHARE;
 SELECT * INTO sup FROM public.suppliers WHERE country_code=NEW.country_code AND id=so.supplier_id FOR SHARE;
 IF terms.status IS DISTINCT FROM 'approved' OR terms.supplier_id IS DISTINCT FROM so.supplier_id
 OR terms.written_agreement_url IS NULL OR terms.written_agreement_url !~* '^https?://' OR terms.approved_by IS NULL OR terms.approved_at IS NULL
 OR sup.status IS DISTINCT FROM 'approved' THEN
  RAISE EXCEPTION 'Approved supplier and written terms required' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_terms';
 END IF;
 SELECT * INTO ord FROM public.orders WHERE country_code=NEW.country_code AND id=so.order_id FOR SHARE;
 SELECT * INTO pay FROM public.payments WHERE country_code=NEW.country_code AND id=evidence.payment_id FOR SHARE;
 IF pay.order_id IS DISTINCT FROM so.order_id OR pay.status IS DISTINCT FROM 'captured' OR pay.captured_at IS NULL
 OR evidence.reconciled_at < pay.captured_at THEN
  RAISE EXCEPTION 'Matching captured payment required' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_capture';
 END IF;
 IF NEW.currency IS DISTINCT FROM so.currency OR NEW.currency IS DISTINCT FROM terms.currency
 OR NEW.currency IS DISTINCT FROM ord.currency OR NEW.currency IS DISTINCT FROM pay.currency
 OR NEW.currency IS DISTINCT FROM evidence.currency THEN
  RAISE EXCEPTION 'Currency mismatch' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_currency';
 END IF;
 IF NEW.amount_minor > so.supplier_payable_minor THEN
  RAISE EXCEPTION 'Exceeds supplier payable' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_payable';
 END IF;
 IF evidence.cleared_minor > pay.amount_minor-pay.processor_fee_minor OR evidence.cleared_minor > ord.total_minor THEN
  RAISE EXCEPTION 'Clearance exceeds captured net or order' USING ERRCODE='23514', CONSTRAINT='zm_clearance_invalid';
 END IF;
 SELECT COALESCE(sum(s.amount_minor),0) INTO reserved FROM public.supplier_settlements s
 JOIN public.supplier_orders linked ON linked.country_code=s.country_code AND linked.id=s.supplier_order_id
 WHERE linked.country_code=NEW.country_code AND linked.order_id=so.order_id
 AND s.status IN ('eligible','approved','processing','paid') AND s.id IS DISTINCT FROM NEW.id;
 IF reserved+NEW.amount_minor > evidence.cleared_minor THEN
  RAISE EXCEPTION 'Insufficient unreserved reconciled clearance' USING ERRCODE='23514', CONSTRAINT='zm_clearance_budget';
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION private.zm_rehearsal_eligibility() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER zm_rehearsal_eligibility BEFORE INSERT OR UPDATE OR DELETE ON public.supplier_settlements
 FOR EACH ROW EXECUTE FUNCTION private.zm_rehearsal_eligibility();
-- synthetic fixture constructor, restricted to the migration/test owner; no exposed RPC.
CREATE FUNCTION private.zm_rehearsal_fixture(case_name text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog AS $fixture$
DECLARE
 a uuid; b uuid; ta uuid; tb uuid; o uuid; p uuid; sub uuid; sub_b uuid;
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
 CASE WHEN case_name IN ('combined_obligations','concurrent') THEN 600 ELSE 500 END,
 CASE WHEN case_name='capture_without_delivery' THEN NULL ELSE t END,'A') RETURNING id INTO STRICT sub;
 IF case_name NOT IN ('no_clearance','held_no_clearance') THEN
  INSERT INTO private.zm_rehearsal_clearance(country_code,order_id,payment_id,currency,cleared_minor,provider_report_ref,bank_credit_ref,reconciled_at)
  VALUES('LB',o,p,'USD',CASE WHEN case_name='insufficient_capture' THEN 400 ELSE 1000 END,'synthetic-report','synthetic-bank-credit',t);
 END IF;
 IF case_name IN ('combined_obligations','concurrent') THEN
  INSERT INTO public.suppliers(country_code,name,status) VALUES('LB','Synthetic B','approved') RETURNING id INTO STRICT b;
  INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
  VALUES('LB',b,'approved','USD','https://example.invalid/terms-b',actor,t) RETURNING id INTO STRICT tb;
  INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at,supplier_order_reference)
  VALUES('LB',o,b,tb,'delivered','USD',600,t,'B') RETURNING id INTO STRICT sub_b;
 END IF;
 RETURN o;
END $fixture$;
REVOKE ALL ON FUNCTION private.zm_rehearsal_fixture(text) FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO auth.users(id) VALUES('31dec000-0000-4000-8000-000000000002');
\if :concurrency
-- The next two independent sessions need a committed synthetic fixture.
-- This mode runs only as the final step of the unseeded local disposable stack.
SELECT private.zm_rehearsal_fixture('concurrent');
COMMIT;
\else
DO $cases$
DECLARE
 c text; oid uuid; so public.supplier_orders%ROWTYPE; other public.supplier_orders%ROWTYPE;
 expected text; actual text; sid uuid; actor text;
BEGIN
 FOREACH actor IN ARRAY ARRAY['service_role','anon','authenticated'] LOOP
  IF has_table_privilege(actor,'private.zm_rehearsal_clearance','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_function_privilege(actor,'private.zm_rehearsal_fixture(text)','EXECUTE')
     OR has_function_privilege(actor,'private.zm_rehearsal_eligibility()','EXECUTE') THEN
   RAISE EXCEPTION 'Synthetic evidence/function ACL leaked to %',actor;
  END IF;
 END LOOP;
 RAISE NOTICE 'PASS clearance ACL isolated';
 BEGIN
  SET LOCAL ROLE service_role;
  PERFORM 1 FROM private.zm_rehearsal_clearance;
  RAISE EXCEPTION 'service_role read protected clearance';
 EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS service_role cannot read clearance directly';
 END;
 BEGIN
  SET LOCAL ROLE service_role;
  INSERT INTO private.zm_rehearsal_clearance(country_code,order_id,payment_id,currency,cleared_minor,provider_report_ref,bank_credit_ref,reconciled_at)
   VALUES('LB','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','USD',1000,'forged','forged',now());
  RAISE EXCEPTION 'service_role manufactured clearance';
 EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS service_role cannot manufacture clearance';
 END;
 RESET ROLE;
 FOREACH c IN ARRAY ARRAY['capture_without_delivery','delivery_without_capture','suspended_terms','overpay','wrong_currency','insufficient_capture','combined_obligations','no_clearance','invalid_net_clearance','held_no_clearance','positive_eligible','payout_disabled','reserved_immutable'] LOOP
  expected:=CASE c WHEN 'capture_without_delivery' THEN 'zm_eligibility_delivery'
   WHEN 'delivery_without_capture' THEN 'zm_eligibility_capture' WHEN 'suspended_terms' THEN 'zm_eligibility_terms'
   WHEN 'overpay' THEN 'zm_eligibility_payable' WHEN 'wrong_currency' THEN 'zm_eligibility_currency'
   WHEN 'insufficient_capture' THEN 'zm_clearance_budget' WHEN 'combined_obligations' THEN 'zm_clearance_budget'
   WHEN 'no_clearance' THEN 'zm_clearance_required' WHEN 'invalid_net_clearance' THEN 'zm_clearance_invalid'
   WHEN 'payout_disabled' THEN 'zm_payout_disabled' WHEN 'reserved_immutable' THEN 'zm_reserved_immutable' ELSE NULL END;
  BEGIN
   oid:=private.zm_rehearsal_fixture(c);
   SELECT * INTO STRICT so FROM public.supplier_orders WHERE order_id=oid AND supplier_order_reference='A';
   SET LOCAL ROLE service_role;
   INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
   VALUES('LB',so.id,so.supplier_id,CASE WHEN c='held_no_clearance' THEN 'held' WHEN c='payout_disabled' THEN 'approved' ELSE 'eligible' END,
    CASE WHEN c='wrong_currency' THEN 'EUR' ELSE 'USD' END,
    CASE WHEN c='overpay' THEN 501 WHEN c='combined_obligations' THEN 600 ELSE 500 END) RETURNING id INTO STRICT sid;
   IF c='combined_obligations' THEN
    SELECT * INTO STRICT other FROM public.supplier_orders WHERE order_id=oid AND supplier_order_reference='B';
    INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
    VALUES('LB',other.id,other.supplier_id,'eligible','USD',600);
   ELSIF c='reserved_immutable' THEN
    DELETE FROM public.supplier_settlements WHERE id=sid;
   END IF;
   IF expected IS NOT NULL THEN RAISE EXCEPTION 'Unexpected acceptance %',c; END IF;
   RAISE EXCEPTION 'Rollback successful fixture' USING ERRCODE='ZX003';
  EXCEPTION WHEN check_violation THEN
   GET STACKED DIAGNOSTICS actual=CONSTRAINT_NAME;
   IF expected IS NULL OR expected IS DISTINCT FROM actual THEN RAISE; END IF;
   RAISE NOTICE 'PASS eligibility rejected % by %',c,actual;
  WHEN SQLSTATE 'ZX003' THEN RAISE NOTICE 'PASS eligibility positive %',c;
  END;
  RESET ROLE;
  IF EXISTS(SELECT FROM public.orders) OR EXISTS(SELECT FROM public.suppliers)
    OR EXISTS(SELECT FROM public.payments) OR EXISTS(SELECT FROM private.zm_rehearsal_clearance)
    OR EXISTS(SELECT FROM public.supplier_settlements) THEN
   RAISE EXCEPTION 'Fixture leaked: %',c;
  END IF;
 END LOOP;
END $cases$;
ROLLBACK;
DO $cleanup$
BEGIN
 IF to_regclass('private.zm_rehearsal_clearance') IS NOT NULL OR EXISTS(SELECT FROM public.orders)
 OR EXISTS(SELECT FROM public.supplier_settlements) OR EXISTS(SELECT FROM auth.users WHERE id='31dec000-0000-4000-8000-000000000002') THEN
  RAISE EXCEPTION 'Sequential candidate rollback failed';
 END IF;
 RAISE NOTICE 'PASS eligibility rollback removed candidate and fixtures';
END $cleanup$;
\endif
