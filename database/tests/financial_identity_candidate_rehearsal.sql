-- Disposable LB only. Run baseline=true through 0032, false after the full reset.
\if :baseline
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
 IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_finance_identity'
 OR current_database() <> 'postgres' OR current_user <> 'postgres'
 OR inet_server_addr() IS NOT NULL
 OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
 OR EXISTS (SELECT 1 FROM public.suppliers)
 OR EXISTS (SELECT 1 FROM public.orders)
 OR EXISTS (SELECT 1 FROM public.payments)
 OR EXISTS (SELECT 1 FROM public.supplier_payment_terms)
 OR EXISTS (SELECT 1 FROM public.supplier_orders)
 OR EXISTS (SELECT 1 FROM public.supplier_settlements)
 OR EXISTS (SELECT 1 FROM public.financial_ledger_entries) THEN
 RAISE EXCEPTION 'Requires empty disposable LB schema and test marker';
 END IF;
END $guard$;
INSERT INTO auth.users(id) VALUES ('28dec000-0000-4000-8000-000000000001');
SET LOCAL ROLE service_role;
DO $test$
DECLARE
 a uuid; b uuid; ta uuid; tb uuid; o1 uuid; o2 uuid; so uuid; p uuid;
 who uuid := '28dec000-0000-4000-8000-000000000001';
 cname text;
BEGIN
 INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','CI synthetic A','approved') RETURNING id INTO a;
 INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','CI synthetic B','approved') RETURNING id INTO b;
 INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
 VALUES ('LB',a,'approved','USD','https://example.invalid/a',who,now()) RETURNING id INTO ta;
 INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
 VALUES ('LB',b,'approved','USD','https://example.invalid/b',who,now()) RETURNING id INTO tb;
 BEGIN
  INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,approved_by,approved_at) VALUES ('LB',a,'approved','USD',who,now());
  IF NOT FOUND THEN RAISE EXCEPTION 'Baseline insert did not occur: null agreement accepted'; END IF;
  RAISE EXCEPTION 'Rollback baseline probe' USING ERRCODE = 'ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  RAISE NOTICE 'REPRODUCED: null agreement accepted';
 END;
 INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
 VALUES ('LB','ci-a','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-a') RETURNING id INTO o1;
 INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
 VALUES ('LB','ci-b','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-b') RETURNING id INTO o2;
 BEGIN
  INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,currency,supplier_payable_minor) VALUES ('LB',o1,a,tb,'USD',500);
  IF NOT FOUND THEN RAISE EXCEPTION 'Baseline insert did not occur: wrong supplier terms accepted'; END IF;
  RAISE EXCEPTION 'Rollback baseline probe' USING ERRCODE = 'ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  RAISE NOTICE 'REPRODUCED: wrong supplier terms accepted';
 END;
 INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,currency,supplier_payable_minor) VALUES ('LB',o1,a,ta,'USD',500) RETURNING id INTO so;
 BEGIN
  INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,currency,amount_minor) VALUES ('LB',so,b,'USD',500);
  IF NOT FOUND THEN RAISE EXCEPTION 'Baseline insert did not occur: wrong settlement supplier accepted'; END IF;
  RAISE EXCEPTION 'Rollback baseline probe' USING ERRCODE = 'ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  RAISE NOTICE 'REPRODUCED: wrong settlement supplier accepted';
 END;
 INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,currency,amount_minor) VALUES ('LB',so,a,'USD',500);
 INSERT INTO public.payments(country_code,order_id,provider,currency,amount_minor) VALUES ('LB',o1,'synthetic','USD',1000) RETURNING id INTO p;
 BEGIN
  INSERT INTO public.financial_ledger_entries(country_code,order_id,payment_id,entry_type,account_code,direction,currency,amount_minor,idempotency_key,description)
  VALUES ('LB',o2,p,'customer_payment','customer_funds_clearing','credit','USD',1000,'ci-bad','synthetic');
  IF NOT FOUND THEN RAISE EXCEPTION 'Baseline insert did not occur: wrong payment order accepted'; END IF;
  RAISE EXCEPTION 'Rollback baseline probe' USING ERRCODE = 'ZX001';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
  RAISE NOTICE 'REPRODUCED: wrong payment order accepted';
 END;
 INSERT INTO public.financial_ledger_entries(country_code,order_id,payment_id,entry_type,account_code,direction,currency,amount_minor,idempotency_key,description)
 VALUES ('LB',o1,p,'customer_payment','customer_funds_clearing','credit','USD',1000,'ci-good','synthetic');
 IF (SELECT count(*) FROM public.financial_ledger_entries) <> 1 THEN RAISE EXCEPTION 'ledger fixture count wrong'; END IF;
 RAISE NOTICE 'Baseline four unsafe inserts reproduced and individually rolled back';
END $test$;
RESET ROLE;
ROLLBACK;
DO $cleanup$
BEGIN
 IF EXISTS (SELECT FROM public.suppliers)
 OR EXISTS (SELECT FROM public.orders)
 OR EXISTS (SELECT FROM public.payments)
 OR EXISTS (SELECT FROM public.supplier_payment_terms)
 OR EXISTS (SELECT FROM public.supplier_orders)
 OR EXISTS (SELECT FROM public.supplier_settlements)
 OR EXISTS (SELECT FROM public.financial_ledger_entries)
 OR EXISTS (SELECT FROM auth.users WHERE id='28dec000-0000-4000-8000-000000000001')
 OR EXISTS (SELECT FROM pg_constraint WHERE conname IN ('supplier_payment_terms_approved_agreement_required','zm_terms_supplier_identity_uq','zm_suborder_supplier_identity_uq','zm_suborder_terms_supplier_fk','zm_settlement_supplier_fk','zm_payment_order_identity_uq','zm_ledger_payment_order_fk')) THEN
  RAISE EXCEPTION 'Rollback did not restore original disposable state';
 END IF;
 RAISE NOTICE 'PASS baseline rollback restored empty fixture and unchanged schema';
END $cleanup$;
\else
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
 IF current_setting('application_name') IS DISTINCT FROM 'zeemark_disposable_finance_identity'
 OR current_database() <> 'postgres' OR current_user <> 'postgres'
 OR inet_server_addr() IS NOT NULL
 OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
 OR EXISTS (SELECT 1 FROM public.suppliers)
 OR EXISTS (SELECT 1 FROM public.orders)
 OR EXISTS (SELECT 1 FROM public.payments)
 OR EXISTS (SELECT 1 FROM public.supplier_payment_terms)
 OR EXISTS (SELECT 1 FROM public.supplier_orders)
 OR EXISTS (SELECT 1 FROM public.supplier_settlements)
 OR EXISTS (SELECT 1 FROM public.financial_ledger_entries) THEN
 RAISE EXCEPTION 'Requires empty disposable LB schema and test marker';
 END IF;
END $guard$;
INSERT INTO auth.users(id) VALUES ('28dec000-0000-4000-8000-000000000001');
SET LOCAL ROLE service_role;
DO $test$
DECLARE
 a uuid; b uuid; ta uuid; tb uuid; o1 uuid; o2 uuid; so uuid; p uuid;
 who uuid := '28dec000-0000-4000-8000-000000000001';
 cname text;
BEGIN
 INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','CI synthetic A','approved') RETURNING id INTO a;
 INSERT INTO public.suppliers(country_code,name,status) VALUES ('LB','CI synthetic B','approved') RETURNING id INTO b;
 INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
 VALUES ('LB',a,'approved','USD','https://example.invalid/a',who,now()) RETURNING id INTO ta;
 INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,written_agreement_url,approved_by,approved_at)
 VALUES ('LB',b,'approved','USD','https://example.invalid/b',who,now()) RETURNING id INTO tb;
 BEGIN
  INSERT INTO public.supplier_payment_terms(country_code,supplier_id,status,currency,approved_by,approved_at) VALUES ('LB',a,'approved','USD',who,now());
  RAISE EXCEPTION 'null agreement accepted';
 EXCEPTION WHEN check_violation THEN
  GET STACKED DIAGNOSTICS cname=CONSTRAINT_NAME;
  IF cname IS DISTINCT FROM 'supplier_payment_terms_approved_agreement_required' THEN RAISE; END IF;
  RAISE NOTICE 'PASS rejected by supplier_payment_terms_approved_agreement_required';
 END;
 INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
 VALUES ('LB','ci-a','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-a') RETURNING id INTO o1;
 INSERT INTO public.orders(country_code,order_reference,currency,subtotal_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
 VALUES ('LB','ci-b','USD',1000,1000,'Synthetic','ci@example.invalid','00000000','{}','ci-b') RETURNING id INTO o2;
 BEGIN
  INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,currency,supplier_payable_minor) VALUES ('LB',o1,a,tb,'USD',500);
  RAISE EXCEPTION 'wrong supplier terms accepted';
 EXCEPTION WHEN foreign_key_violation THEN
  GET STACKED DIAGNOSTICS cname=CONSTRAINT_NAME;
  IF cname IS DISTINCT FROM 'zm_suborder_terms_supplier_fk' THEN RAISE; END IF;
  RAISE NOTICE 'PASS rejected by zm_suborder_terms_supplier_fk';
 END;
 INSERT INTO public.supplier_orders(country_code,order_id,supplier_id,payment_terms_id,currency,supplier_payable_minor) VALUES ('LB',o1,a,ta,'USD',500) RETURNING id INTO so;
 BEGIN
  INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,currency,amount_minor) VALUES ('LB',so,b,'USD',500);
  RAISE EXCEPTION 'wrong settlement supplier accepted';
 EXCEPTION WHEN foreign_key_violation THEN
  GET STACKED DIAGNOSTICS cname=CONSTRAINT_NAME;
  IF cname IS DISTINCT FROM 'zm_settlement_supplier_fk' THEN RAISE; END IF;
  RAISE NOTICE 'PASS rejected by zm_settlement_supplier_fk';
 END;
 INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,currency,amount_minor) VALUES ('LB',so,a,'USD',500);
 INSERT INTO public.payments(country_code,order_id,provider,currency,amount_minor) VALUES ('LB',o1,'synthetic','USD',1000) RETURNING id INTO p;
 BEGIN
  INSERT INTO public.financial_ledger_entries(country_code,order_id,payment_id,entry_type,account_code,direction,currency,amount_minor,idempotency_key,description)
  VALUES ('LB',o2,p,'customer_payment','customer_funds_clearing','credit','USD',1000,'ci-bad','synthetic');
  RAISE EXCEPTION 'wrong payment order accepted';
 EXCEPTION WHEN foreign_key_violation THEN
  GET STACKED DIAGNOSTICS cname=CONSTRAINT_NAME;
  IF cname IS DISTINCT FROM 'zm_ledger_payment_order_fk' THEN RAISE; END IF;
  RAISE NOTICE 'PASS rejected by zm_ledger_payment_order_fk';
 END;
 INSERT INTO public.financial_ledger_entries(country_code,order_id,payment_id,entry_type,account_code,direction,currency,amount_minor,idempotency_key,description)
 VALUES ('LB',o1,p,'customer_payment','customer_funds_clearing','credit','USD',1000,'ci-good','synthetic');
 IF (SELECT count(*) FROM public.financial_ledger_entries) <> 1 THEN RAISE EXCEPTION 'ledger fixture count wrong'; END IF;
 RAISE NOTICE 'Four exact negative constraint probes and positive fixtures passed';
END $test$;
RESET ROLE;
ROLLBACK;
DO $cleanup$
BEGIN
 IF EXISTS (SELECT FROM public.suppliers)
 OR EXISTS (SELECT FROM public.orders)
 OR EXISTS (SELECT FROM public.payments)
 OR EXISTS (SELECT FROM public.supplier_payment_terms)
 OR EXISTS (SELECT FROM public.supplier_orders)
 OR EXISTS (SELECT FROM public.supplier_settlements)
 OR EXISTS (SELECT FROM public.financial_ledger_entries)
 OR EXISTS (SELECT FROM auth.users WHERE id='28dec000-0000-4000-8000-000000000001') THEN
  RAISE EXCEPTION 'Rollback did not restore original disposable state';
 END IF;
 RAISE NOTICE 'PASS outer rollback restored empty fixture';
END $cleanup$;
\endif
