-- Run after migration 0025_landed_cost_product_approval.sql.
-- Focused regression checks for exact landed-cost arithmetic and margin safety.
DO $test$
DECLARE
  v_result record;
BEGIN
  SELECT * INTO v_result
  FROM private.calculate_landed_price(
    500, 100, 50, 25, 25, 200, 30, 20, 300, 2500
  );

  IF v_result.total_fixed_cost_minor <> 950
     OR v_result.customer_price_minor <> 1320
     OR v_result.estimated_payment_fee_minor <> 40
     OR v_result.estimated_gross_profit_minor <> 330
     OR v_result.actual_gross_margin_basis_points < 2500 THEN
    RAISE EXCEPTION 'Unexpected landed-price result: %', row_to_json(v_result);
  END IF;

  SELECT * INTO v_result
  FROM private.calculate_landed_price(
    500, 0, 0, 0, 0, 0, 0, 0, 300, 2001
  );

  IF v_result.actual_gross_margin_basis_points < 2001 THEN
    RAISE EXCEPTION 'Rounded payment fee reduced actual margin below target: %', row_to_json(v_result);
  END IF;

  IF has_function_privilege(
       'authenticated',
       'public.staff_approve_product_and_publish(uuid,integer,integer,boolean)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Legacy markup-only publication function must not remain executable';
  END IF;

  IF NOT has_function_privilege(
       'authenticated',
       'public.staff_approve_product_with_landed_pricing(uuid,bigint,bigint,bigint,bigint,bigint,bigint,bigint,integer,integer,boolean)',
       'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Authenticated catalogue staff must be able to call the landed-cost approval function';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'pricing_ready_at'
  ) THEN
    RAISE EXCEPTION 'Products must carry the trusted pricing-ready marker';
  END IF;

  PERFORM set_config(
    'request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-000000000001","app_metadata":{"country_code":"LB","role":null}}',
    true
  );
  BEGIN
    PERFORM * FROM public.staff_approve_product_with_landed_pricing(
      '00000000-0000-0000-0000-000000000002',
      0, 0, 0, 0, 0, 0, 0, 0, 0, true
    );
    RAISE EXCEPTION 'A missing staff role must be rejected';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM * FROM private.calculate_landed_price(
      500, NULL, 0, 0, 0, 0, 0, 0, 300, 2500
    );
    RAISE EXCEPTION 'Missing freight must be rejected';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    PERFORM * FROM private.calculate_landed_price(
      500, 0, 0, 0, 0, 0, 0, 0, 8000, 2500
    );
    RAISE EXCEPTION 'Fee plus margin at or above 100 percent must be rejected';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$test$;
