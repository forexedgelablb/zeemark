-- The workflow inserts the exact 0033 file into the dollar-quoted string below.
-- Each trial rolls back both its legacy fixture and any successful DDL.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $upgrade$
DECLARE
 migration constant text := $source$
-- INSERT_0033_HERE
$source$;
 scenario text; expected text; actual text;
 a uuid; b uuid; t uuid; o uuid; o2 uuid; p uuid; sub uuid; sid uuid;
 actor constant uuid := '33dec000-0000-4000-8000-000000000001';
 original jsonb; current_rows jsonb; held public.supplier_settlements%ROWTYPE;
BEGIN
 IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_upgrade'
 OR current_user <> 'postgres' OR current_database() <> 'postgres'
 OR inet_server_addr() IS NOT NULL
 OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
 OR EXISTS (SELECT FROM public.suppliers) OR EXISTS (SELECT FROM public.orders)
 OR EXISTS (SELECT FROM public.supplier_payment_terms) OR EXISTS (SELECT FROM public.supplier_orders)
 OR EXISTS (SELECT FROM public.payments) OR EXISTS (SELECT FROM public.supplier_settlements)
 OR EXISTS (SELECT FROM public.financial_ledger_entries)
 OR to_regclass('private.zm_settlement_clearance') IS NOT NULL
 OR position('DO $migration$' in migration)=0 THEN
  RAISE EXCEPTION 'Requires empty pre-0033 local LB schema and migration input';
 END IF;

 FOREACH scenario IN ARRAY ARRAY['market','no_agreement','wrong_terms','wrong_supplier','wrong_order',
    'no_capture_time','no_delivery_time','eligible','approved','processing','paid','compatible'] LOOP
  expected := CASE scenario
    WHEN 'market' THEN 'zm_migration_market'
    WHEN 'no_agreement' THEN 'supplier_payment_terms_approved_agreement_required'
    WHEN 'wrong_terms' THEN 'zm_suborder_terms_supplier_fk'
    WHEN 'wrong_supplier' THEN 'zm_settlement_supplier_fk'
    WHEN 'wrong_order' THEN 'zm_ledger_payment_order_fk'
    WHEN 'no_capture_time' THEN 'zm_captured_timestamp_required'
    WHEN 'no_delivery_time' THEN 'zm_delivered_timestamp_required'
    WHEN 'compatible' THEN NULL ELSE 'zm_legacy_reservations' END;
  BEGIN
   INSERT INTO auth.users(id) VALUES(actor);
   INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','A','approved') RETURNING id INTO STRICT a;
   INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','B','approved') RETURNING id INTO STRICT b;
   INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
    VALUES('LB',CASE WHEN scenario='wrong_terms' THEN b ELSE a END,'approved','USD',
     CASE WHEN scenario<>'no_agreement' THEN 'https://example.invalid/test' END,actor,now()) RETURNING id INTO STRICT t;
   INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,
     customer_email,customer_phone,shipping_address,idempotency_key)
    VALUES('LB','old-1','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','old-1') RETURNING id INTO STRICT o;
   INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,
     customer_email,customer_phone,shipping_address,idempotency_key)
    VALUES('LB','old-2','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','old-2') RETURNING id INTO STRICT o2;
   INSERT INTO public.payments(country_code,order_id,provider,status,currency,amount_minor,captured_at)
    VALUES('LB',o,'synthetic','captured','USD',1000,CASE WHEN scenario<>'no_capture_time' THEN now() END)
    RETURNING id INTO STRICT p;
   INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,status,currency,supplier_payable_minor,delivered_at)
    VALUES('LB',o,a,t,'delivered','USD',500,CASE WHEN scenario<>'no_delivery_time' THEN now() END)
    RETURNING id INTO STRICT sub;
   INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor,
                                          approved_by,approved_at,paid_at,transfer_reference)
    VALUES('LB',sub,CASE WHEN scenario='wrong_supplier' THEN b ELSE a END,
     CASE WHEN scenario IN ('eligible','approved','processing','paid') THEN scenario ELSE 'held' END,
     'USD',500,actor,now(),CASE WHEN scenario='paid' THEN now() END,CASE WHEN scenario='paid' THEN 'synthetic' END)
    RETURNING * INTO STRICT held;
   sid:=held.id;
   INSERT INTO public.financial_ledger_entries(country_code,order_id,payment_id,supplier_settlement_id,
     entry_type,account_code,direction,currency,amount_minor,idempotency_key,description)
   VALUES
    ('LB',CASE WHEN scenario='wrong_order' THEN o2 ELSE o END,p,NULL,'customer_payment','customer_funds_clearing','credit','USD',1000,'both','synthetic'),
    ('LB',NULL,p,NULL,'processor_fee','processor_fees','debit','USD',1,'payment-only','synthetic'),
    ('LB',o,NULL,sid,'supplier_payable','supplier_payable','credit','USD',500,'held','synthetic'),
    ('LB',NULL,NULL,NULL,'adjustment','adjustments','credit','USD',1,'neither','synthetic');
   SELECT jsonb_agg(l ORDER BY l.id) INTO original FROM public.financial_ledger_entries l;
   IF scenario='market' THEN UPDATE public.marketplace_settings SET country_code='EG'; END IF;
   BEGIN
    EXECUTE migration;
    IF expected IS NOT NULL THEN RAISE EXCEPTION 'Unsafe legacy state accepted %',scenario; END IF;
    IF EXISTS (SELECT FROM private.zm_settlement_clearance) OR EXISTS (SELECT FROM private.zm_settlement_reservations)
     OR NOT EXISTS (SELECT FROM public.supplier_settlements s WHERE s IS NOT DISTINCT FROM held)
     OR (SELECT count(*) FROM pg_constraint WHERE convalidated AND connamespace='public'::regnamespace AND conname IN
      ('supplier_payment_terms_approved_agreement_required','zm_terms_supplier_identity_uq','zm_suborder_supplier_identity_uq',
       'zm_suborder_terms_supplier_fk','zm_settlement_supplier_fk','zm_payment_order_identity_uq','zm_ledger_payment_order_fk',
       'zm_captured_timestamp_required','zm_delivered_timestamp_required','zm_paid_transfer_evidence_required')) <> 10 THEN
      RAISE EXCEPTION 'Incomplete or destructive upgrade';
    END IF;
   EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    GET STACKED DIAGNOSTICS actual=CONSTRAINT_NAME;
    IF expected IS NULL OR actual IS DISTINCT FROM expected
      OR SQLSTATE<>(CASE WHEN scenario IN ('wrong_terms','wrong_supplier','wrong_order') THEN '23503' ELSE '23514' END)
      OR to_regclass('private.zm_settlement_clearance') IS NOT NULL
      OR EXISTS (SELECT FROM pg_constraint WHERE conname='supplier_payment_terms_approved_agreement_required')
    THEN RAISE; END IF;
   END;
   SELECT jsonb_agg(l ORDER BY l.id) INTO current_rows FROM public.financial_ledger_entries l;
   IF original IS DISTINCT FROM current_rows THEN RAISE EXCEPTION 'Ledger changed'; END IF;
   RAISE EXCEPTION 'Undo trial' USING ERRCODE='ZX033';
  EXCEPTION WHEN SQLSTATE 'ZX033' THEN RAISE NOTICE 'PASS upgrade % (%)',scenario,coalesce(expected,'preserved');
  END;
  IF EXISTS (SELECT FROM public.orders) OR EXISTS (SELECT FROM public.financial_ledger_entries)
   OR to_regclass('private.zm_settlement_clearance') IS NOT NULL
   OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB' THEN
   RAISE EXCEPTION 'Upgrade trial leaked';
  END IF;
 END LOOP;
END $upgrade$;
ROLLBACK;
