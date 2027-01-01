-- ZEEMARK LB 0033. One atomic statement, forward only. No backfill or payout path.
-- Existing reservations cannot be proven against a new, empty evidence store.
DO $migration$
BEGIN
 LOCK TABLE public.marketplace_settings IN SHARE MODE;
 IF private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB' THEN
  RAISE EXCEPTION '0033 requires the LB database' USING ERRCODE='23514', CONSTRAINT='zm_migration_market';
 END IF;
 LOCK TABLE public.supplier_settlements IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS (SELECT FROM public.supplier_settlements WHERE status IN ('eligible','approved','processing','paid')) THEN
  RAISE EXCEPTION 'Existing reservations require separate reconciliation review'
   USING ERRCODE='23514', CONSTRAINT='zm_legacy_reservations';
 END IF;

-- Fully validated, additive checks. MATCH SIMPLE retains optional ledger links.
ALTER TABLE public.supplier_payment_terms
  ADD CONSTRAINT supplier_payment_terms_approved_agreement_required
  CHECK (status <> 'approved' OR (
    written_agreement_url IS NOT NULL
    AND written_agreement_url ~* '^https?://'
    AND approved_by IS NOT NULL
    AND approved_at IS NOT NULL
  ));

ALTER TABLE public.supplier_payment_terms ADD CONSTRAINT zm_terms_supplier_identity_uq UNIQUE (country_code,supplier_id,id);
ALTER TABLE public.supplier_orders ADD CONSTRAINT zm_suborder_supplier_identity_uq UNIQUE (country_code,supplier_id,id);
ALTER TABLE public.supplier_orders ADD CONSTRAINT zm_suborder_terms_supplier_fk FOREIGN KEY (country_code,supplier_id,payment_terms_id) REFERENCES public.supplier_payment_terms(country_code,supplier_id,id) ON DELETE RESTRICT;
ALTER TABLE public.supplier_settlements ADD CONSTRAINT zm_settlement_supplier_fk FOREIGN KEY (country_code,supplier_id,supplier_order_id) REFERENCES public.supplier_orders(country_code,supplier_id,id) ON DELETE RESTRICT;

ALTER TABLE public.payments ADD CONSTRAINT zm_payment_order_identity_uq
 UNIQUE (country_code, order_id, id);
ALTER TABLE public.financial_ledger_entries ADD CONSTRAINT zm_ledger_payment_order_fk
 FOREIGN KEY (country_code, order_id, payment_id)
 REFERENCES public.payments(country_code, order_id, id) ON DELETE RESTRICT;
ALTER TABLE public.payments ADD CONSTRAINT zm_captured_timestamp_required
  CHECK (status <> 'captured' OR captured_at IS NOT NULL);
ALTER TABLE public.supplier_orders ADD CONSTRAINT zm_delivered_timestamp_required
  CHECK (status <> 'delivered' OR delivered_at IS NOT NULL);
ALTER TABLE public.supplier_settlements ADD CONSTRAINT zm_paid_transfer_evidence_required
  CHECK (status <> 'paid' OR (paid_at IS NOT NULL AND transfer_reference IS NOT NULL AND transfer_reference ~ '[^[:space:]]'));

-- One independently reconciled capture per order. No application writer or RPC.
CREATE TABLE private.zm_settlement_clearance (
 country_code char(2) NOT NULL CHECK(country_code='LB'),
 order_id uuid NOT NULL, payment_id uuid NOT NULL,
 currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), cleared_minor bigint NOT NULL CHECK(cleared_minor>0),
 provider_report_ref text NOT NULL CONSTRAINT zm_provider_ref_required CHECK(provider_report_ref ~ '[^[:space:]]'),
 bank_credit_ref text NOT NULL CONSTRAINT zm_bank_ref_required CHECK(bank_credit_ref ~ '[^[:space:]]'),
 reconciled_at timestamptz NOT NULL CHECK(isfinite(reconciled_at)),
 reservation_epoch bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(country_code,order_id), UNIQUE(country_code,payment_id),
 FOREIGN KEY(country_code,order_id) REFERENCES public.orders(country_code,id),
 CONSTRAINT zm_clearance_payment_order_fk FOREIGN KEY(country_code,order_id,payment_id)
  REFERENCES public.payments(country_code,order_id,id) ON DELETE RESTRICT
);
ALTER TABLE private.zm_settlement_clearance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.zm_settlement_clearance FROM PUBLIC, anon, authenticated, service_role;

-- Bind each reservation to the original clearance and existing unique suborder key.
-- RESTRICT also prevents moving a reserved suborder to another order after commit.
CREATE TABLE private.zm_settlement_reservations (
 country_code char(2) NOT NULL,
 order_id uuid NOT NULL,
 supplier_id uuid NOT NULL,
 settlement_id uuid NOT NULL,
 PRIMARY KEY(country_code,order_id,supplier_id),
 UNIQUE(country_code,settlement_id),
 FOREIGN KEY(country_code,order_id)
  REFERENCES private.zm_settlement_clearance(country_code,order_id) ON DELETE RESTRICT,
 FOREIGN KEY(country_code,settlement_id)
  REFERENCES public.supplier_settlements(country_code,id) ON DELETE RESTRICT,
 CONSTRAINT zm_reservation_suborder_fk FOREIGN KEY(country_code,order_id,supplier_id)
  REFERENCES public.supplier_orders(country_code,order_id,supplier_id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
ALTER TABLE private.zm_settlement_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.zm_settlement_reservations FROM PUBLIC, anon, authenticated, service_role;
-- The original ALL grant included TRUNCATE (bypasses row triggers) and TRIGGER.
REVOKE TRUNCATE, TRIGGER ON public.supplier_settlements, public.supplier_orders,
 public.supplier_payment_terms, public.orders, public.payments, public.suppliers
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.zm_settlement_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $guard$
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
  RAISE EXCEPTION 'Payout authorization disabled' USING ERRCODE='23514', CONSTRAINT='zm_payout_disabled';
 END IF;
 IF NEW.status <> 'eligible' THEN RETURN NEW; END IF;
 IF NEW.country_code IS DISTINCT FROM 'LB' THEN
  RAISE EXCEPTION 'Invalid market' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_market';
 END IF;
 IF NOT EXISTS (SELECT FROM public.supplier_orders
    WHERE country_code=NEW.country_code AND id=NEW.supplier_order_id AND supplier_id=NEW.supplier_id) THEN
  RAISE EXCEPTION 'Supplier identity mismatch' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_identity';
 END IF;
 RETURN NEW;
END $guard$;
REVOKE ALL ON FUNCTION private.zm_settlement_guard() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER zm_settlement_guard BEFORE INSERT OR UPDATE OR DELETE ON public.supplier_settlements
 FOR EACH ROW EXECUTE FUNCTION private.zm_settlement_guard();

-- AFTER accounts for actual transitions only. Skipped inserts and no-op retries
-- cannot consume clearance. A failed check rolls back the row and epoch together.
CREATE FUNCTION private.zm_reserve_settlement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $fn$
DECLARE
 so public.supplier_orders%ROWTYPE; terms public.supplier_payment_terms%ROWTYPE;
 pay public.payments%ROWTYPE; ord public.orders%ROWTYPE; sup public.suppliers%ROWTYPE;
 evidence private.zm_settlement_clearance%ROWTYPE; reserved numeric;
BEGIN
 -- Obtain the existing suborder reference, then serialize all reservations on the
 -- same clearance row. A version write creates a conflict at stronger isolation.
 SELECT * INTO so FROM public.supplier_orders WHERE country_code=NEW.country_code AND id=NEW.supplier_order_id;
 IF NOT FOUND OR so.supplier_id IS DISTINCT FROM NEW.supplier_id THEN
  RAISE EXCEPTION 'Supplier identity mismatch' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_identity';
 END IF;
 UPDATE private.zm_settlement_clearance SET reservation_epoch=reservation_epoch+1
 WHERE country_code=NEW.country_code AND order_id=so.order_id RETURNING * INTO evidence;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Reconciled clearance required' USING ERRCODE='23514', CONSTRAINT='zm_clearance_required';
 END IF;
 -- Read and lock fresh authoritative rows after serializing the clearance key.
 SELECT * INTO so FROM public.supplier_orders WHERE country_code=NEW.country_code AND id=NEW.supplier_order_id FOR SHARE;
 IF NOT FOUND OR so.order_id IS DISTINCT FROM evidence.order_id OR so.supplier_id IS DISTINCT FROM NEW.supplier_id THEN
  RAISE EXCEPTION 'Supplier/order identity changed' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_identity';
 END IF;
 IF so.status IS DISTINCT FROM 'delivered' OR so.delivered_at IS NULL
 OR NOT isfinite(so.delivered_at) OR so.delivered_at > clock_timestamp() THEN
  RAISE EXCEPTION 'Successful delivery evidence required' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_delivery';
 END IF;
 SELECT * INTO terms FROM public.supplier_payment_terms WHERE country_code=NEW.country_code AND id=so.payment_terms_id FOR SHARE;
 SELECT * INTO sup FROM public.suppliers WHERE country_code=NEW.country_code AND id=so.supplier_id FOR SHARE;
 IF terms.status IS DISTINCT FROM 'approved' OR terms.supplier_id IS DISTINCT FROM so.supplier_id
 OR terms.written_agreement_url IS NULL OR terms.written_agreement_url !~* '^https?://' OR terms.approved_by IS NULL OR terms.approved_at IS NULL
 OR NOT isfinite(terms.approved_at) OR terms.approved_at > clock_timestamp()
 OR sup.status IS DISTINCT FROM 'approved' THEN
  RAISE EXCEPTION 'Approved supplier and written terms required' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_terms';
 END IF;
 SELECT * INTO ord FROM public.orders WHERE country_code=NEW.country_code AND id=so.order_id FOR SHARE;
 SELECT * INTO pay FROM public.payments WHERE country_code=NEW.country_code AND id=evidence.payment_id FOR SHARE;
 IF ord.status IN ('cancelled','refund_required','partially_refunded','refunded') THEN
  RAISE EXCEPTION 'Order no longer collectible' USING ERRCODE='23514', CONSTRAINT='zm_eligibility_order';
 END IF;
 IF pay.order_id IS DISTINCT FROM so.order_id OR pay.status IS DISTINCT FROM 'captured' OR pay.captured_at IS NULL
 OR NOT isfinite(pay.captured_at) OR evidence.reconciled_at < pay.captured_at
 OR evidence.reconciled_at > clock_timestamp() THEN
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
 SELECT COALESCE(sum(s.amount_minor),0) INTO reserved
 FROM private.zm_settlement_reservations r
 JOIN public.supplier_settlements s ON s.country_code=r.country_code AND s.id=r.settlement_id
 WHERE r.country_code=NEW.country_code AND r.order_id=so.order_id;
 IF reserved+NEW.amount_minor > evidence.cleared_minor THEN
  RAISE EXCEPTION 'Insufficient unreserved reconciled clearance' USING ERRCODE='23514', CONSTRAINT='zm_clearance_budget';
 END IF;
 INSERT INTO private.zm_settlement_reservations(country_code,order_id,supplier_id,settlement_id)
 VALUES(NEW.country_code,so.order_id,so.supplier_id,NEW.id);
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION private.zm_reserve_settlement() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER zm_reserve_insert AFTER INSERT ON public.supplier_settlements
 FOR EACH ROW WHEN (NEW.status='eligible') EXECUTE FUNCTION private.zm_reserve_settlement();
CREATE TRIGGER zm_reserve_update AFTER UPDATE ON public.supplier_settlements
 FOR EACH ROW WHEN (NEW.status='eligible' AND OLD.status IS DISTINCT FROM NEW.status)
 EXECUTE FUNCTION private.zm_reserve_settlement();
END $migration$;
