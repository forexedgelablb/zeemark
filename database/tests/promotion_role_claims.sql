-- Disposable only: baseline 22023 demonstrates NULL role reaches input validation;
-- after the forward migration 42501 is required. No fixture data or writes.
BEGIN;
SELECT set_config('zeemark.promotion_expected_missing_role', :'expected_missing_role', true);
SET LOCAL ROLE authenticated;
DO $review_auth$
DECLARE
  claim jsonb;
  wanted text;
  actual text;
  missing_role_expected text := current_setting('zeemark.promotion_expected_missing_role');
BEGIN
  FOR claim, wanted IN
    SELECT x.claim, x.expected FROM (VALUES
      ('{"app_metadata":{"country_code":"LB"}}'::jsonb, missing_role_expected),
      ('{"app_metadata":{"country_code":"LB","role":null}}'::jsonb, missing_role_expected),
      ('{"app_metadata":{"country_code":"LB","role":"customer"}}'::jsonb, '42501'),
      ('{"app_metadata":{"country_code":"EG","role":"catalog_admin"}}'::jsonb, '42501'),
      ('{"app_metadata":{"role":"supplier_manager"}}'::jsonb, '42501'),
      ('{"app_metadata":{"country_code":"LB","role":"catalog_admin"}}'::jsonb, '22023'),
      ('{"app_metadata":{"country_code":"LB","role":"supplier_manager"}}'::jsonb, '22023')
    ) x(claim, expected)
  LOOP
    PERFORM set_config('request.jwt.claims',
      (claim || '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}'::jsonb)::text, true);
    BEGIN
      PERFORM public.staff_review_promotion(NULL::uuid, 'rejected');
      actual := 'no_error';
    EXCEPTION WHEN OTHERS THEN
      actual := SQLSTATE;
    END;
    IF actual IS DISTINCT FROM wanted THEN
      RAISE EXCEPTION 'promotion review role guard: expected %, got % for %', wanted, actual, claim;
    END IF;
  END LOOP;
  RAISE NOTICE 'All seven promotion role claim cases passed (missing role expected SQLSTATE %)', missing_role_expected;
END
$review_auth$;
ROLLBACK;
