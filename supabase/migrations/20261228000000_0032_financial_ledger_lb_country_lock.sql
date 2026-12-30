-- Forward-only ZEEMARK LB physical database country lock.
-- Egypt uses a separate database and must use its own equivalent migration.
-- The marketplace lock from 0004/0005 must already identify this database as LB.
-- A validated CHECK rejects even unlinked financial entries (service_role
-- bypasses RLS and nullable composite foreign keys are not country locks).
-- Existing wrong-country history causes migration failure; never rewrite it.
DO $ledger_market$
BEGIN
  IF private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB' THEN
    RAISE EXCEPTION 'Financial ledger LB country lock requires the LB database'
      USING ERRCODE = '23514';
  END IF;
END
$ledger_market$;

ALTER TABLE public.financial_ledger_entries
  ADD CONSTRAINT financial_ledger_entries_lb_country_check
  CHECK (country_code = 'LB');
