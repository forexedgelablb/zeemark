-- ZEEMARK landed-cost pricing and safe product publication.
-- Customer-facing prices are computed only after every cost and rate is explicit.
-- All money values use the product currency's minor units.

ALTER TABLE public.products
  ADD COLUMN pricing_ready_at timestamptz;

ALTER TABLE public.product_price_rules
  ADD COLUMN supplier_cost_minor_snapshot bigint,
  ADD COLUMN international_freight_minor bigint,
  ADD COLUMN customs_duties_minor bigint,
  ADD COLUMN packaging_cost_minor bigint,
  ADD COLUMN handling_cost_minor bigint,
  ADD COLUMN local_delivery_cost_minor bigint,
  ADD COLUMN fixed_payment_fee_minor bigint,
  ADD COLUMN returns_reserve_minor bigint,
  ADD COLUMN payment_fee_basis_points integer,
  ADD COLUMN target_margin_basis_points integer,
  ADD COLUMN total_fixed_cost_minor bigint,
  ADD COLUMN estimated_payment_fee_minor bigint,
  ADD COLUMN estimated_gross_profit_minor bigint,
  ADD COLUMN actual_gross_margin_basis_points integer,
  ADD COLUMN pricing_model_version text NOT NULL DEFAULT 'landed-margin-v1';

ALTER TABLE public.product_price_rules
  ADD CONSTRAINT product_price_rules_landed_costs_nonnegative
  CHECK (
    (supplier_cost_minor_snapshot IS NULL OR supplier_cost_minor_snapshot >= 0)
    AND (international_freight_minor IS NULL OR international_freight_minor >= 0)
    AND (customs_duties_minor IS NULL OR customs_duties_minor >= 0)
    AND (packaging_cost_minor IS NULL OR packaging_cost_minor >= 0)
    AND (handling_cost_minor IS NULL OR handling_cost_minor >= 0)
    AND (local_delivery_cost_minor IS NULL OR local_delivery_cost_minor >= 0)
    AND (fixed_payment_fee_minor IS NULL OR fixed_payment_fee_minor >= 0)
    AND (returns_reserve_minor IS NULL OR returns_reserve_minor >= 0)
    AND (total_fixed_cost_minor IS NULL OR total_fixed_cost_minor >= 0)
    AND (estimated_payment_fee_minor IS NULL OR estimated_payment_fee_minor >= 0)
    AND (estimated_gross_profit_minor IS NULL OR estimated_gross_profit_minor >= 0)
    AND (payment_fee_basis_points IS NULL OR payment_fee_basis_points BETWEEN 0 AND 9999)
    AND (target_margin_basis_points IS NULL OR target_margin_basis_points BETWEEN 0 AND 9999)
    AND (actual_gross_margin_basis_points IS NULL OR actual_gross_margin_basis_points BETWEEN 0 AND 9999)
  );

CREATE OR REPLACE FUNCTION private.calculate_landed_price(
  p_supplier_cost_minor bigint,
  p_international_freight_minor bigint,
  p_customs_duties_minor bigint,
  p_packaging_cost_minor bigint,
  p_handling_cost_minor bigint,
  p_local_delivery_cost_minor bigint,
  p_fixed_payment_fee_minor bigint,
  p_returns_reserve_minor bigint,
  p_payment_fee_basis_points integer,
  p_target_margin_basis_points integer
)
RETURNS TABLE (
  total_fixed_cost_minor bigint,
  customer_price_minor bigint,
  estimated_payment_fee_minor bigint,
  estimated_gross_profit_minor bigint,
  actual_gross_margin_basis_points integer
)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  v_costs numeric[];
  v_total numeric := 0;
  v_price numeric;
  v_fee numeric;
  v_profit numeric;
  v_denominator numeric;
BEGIN
  v_costs := ARRAY[
    p_supplier_cost_minor::numeric,
    p_international_freight_minor::numeric,
    p_customs_duties_minor::numeric,
    p_packaging_cost_minor::numeric,
    p_handling_cost_minor::numeric,
    p_local_delivery_cost_minor::numeric,
    p_fixed_payment_fee_minor::numeric,
    p_returns_reserve_minor::numeric
  ];

  IF array_position(v_costs, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Every landed-cost component is required; enter zero only when confirmed not applicable'
      USING ERRCODE = '23514';
  END IF;
  IF p_supplier_cost_minor <= 0 OR EXISTS (
    SELECT 1 FROM unnest(v_costs) AS costs(value) WHERE value < 0
  ) THEN
    RAISE EXCEPTION 'Supplier cost must be positive and all other costs non-negative'
      USING ERRCODE = '23514';
  END IF;
  IF p_payment_fee_basis_points IS NULL OR p_payment_fee_basis_points NOT BETWEEN 0 AND 9999
     OR p_target_margin_basis_points IS NULL OR p_target_margin_basis_points NOT BETWEEN 0 AND 9999
     OR p_payment_fee_basis_points + p_target_margin_basis_points >= 10000 THEN
    RAISE EXCEPTION 'Payment fee and target margin must be valid and total less than 100 percent'
      USING ERRCODE = '23514';
  END IF;

  SELECT sum(value) INTO v_total FROM unnest(v_costs) AS value;
  IF v_total > 9223372036854775807::numeric THEN
    RAISE EXCEPTION 'Total landed cost exceeds supported range' USING ERRCODE = '22003';
  END IF;

  v_denominator := 10000::numeric - p_payment_fee_basis_points - p_target_margin_basis_points;
  v_price := ceil(v_total * 10000::numeric / v_denominator);
  v_fee := ceil(v_price * p_payment_fee_basis_points / 10000::numeric);
  v_profit := v_price - v_total - v_fee;

  -- The payment processor fee is rounded up to a minor unit. Increase the
  -- initial mathematical estimate until the rounded result still meets margin.
  WHILE v_profit * 10000::numeric < v_price * p_target_margin_basis_points LOOP
    v_price := v_price + 1;
    v_fee := ceil(v_price * p_payment_fee_basis_points / 10000::numeric);
    v_profit := v_price - v_total - v_fee;
  END LOOP;

  IF v_price <= 0 OR v_price > 9223372036854775807::numeric
     OR v_fee > 9223372036854775807::numeric
     OR v_profit < 0 OR v_profit > 9223372036854775807::numeric THEN
    RAISE EXCEPTION 'Calculated selling price is outside the supported range'
      USING ERRCODE = '22003';
  END IF;

  RETURN QUERY SELECT
    v_total::bigint,
    v_price::bigint,
    v_fee::bigint,
    v_profit::bigint,
    floor(v_profit * 10000::numeric / v_price)::integer;
END;
$function$;

REVOKE ALL ON FUNCTION private.calculate_landed_price(
  bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint, integer, integer
) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.staff_approve_product_with_landed_pricing(
  p_product_id uuid,
  p_international_freight_minor bigint,
  p_customs_duties_minor bigint,
  p_packaging_cost_minor bigint,
  p_handling_cost_minor bigint,
  p_local_delivery_cost_minor bigint,
  p_fixed_payment_fee_minor bigint,
  p_returns_reserve_minor bigint,
  p_payment_fee_basis_points integer,
  p_target_margin_basis_points integer,
  p_stock_confirmed boolean
)
RETURNS TABLE (
  approved_product_id uuid,
  customer_price_minor bigint,
  currency character(3),
  total_fixed_cost_minor bigint,
  estimated_payment_fee_minor bigint,
  estimated_gross_profit_minor bigint,
  actual_gross_margin_basis_points integer,
  published_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $function$
DECLARE
  v_product public.products%rowtype;
  v_supplier public.suppliers%rowtype;
  v_pricing record;
  v_published_at timestamptz := now();
  v_role text := (SELECT auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (SELECT auth.jwt() -> 'app_metadata' ->> 'country_code');
  v_markup_basis_points integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF v_role IS NULL OR v_role NOT IN ('catalog_admin', 'supplier_manager')
     OR v_country IS DISTINCT FROM private.zeemarkt_marketplace_country()::text THEN
    RAISE EXCEPTION 'ZEEMARK country staff access required' USING ERRCODE = '42501';
  END IF;
  IF p_product_id IS NULL OR p_stock_confirmed IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Product ID and independent stock confirmation are required'
      USING ERRCODE = '23514';
  END IF;

  SELECT p.* INTO v_product
    FROM public.products p
   WHERE p.id = p_product_id
     AND p.country_code = v_country
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found in this marketplace' USING ERRCODE = 'P0002';
  END IF;
  IF v_product.review_status <> 'pending_review'
     OR v_product.published_at IS NOT NULL
     OR v_product.pricing_ready_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only unpublished pending-review products can be approved'
      USING ERRCODE = '23514';
  END IF;
  IF v_product.source_url IS NULL OR v_product.source_url !~* '^https?://'
     OR v_product.image_url IS NULL OR v_product.image_url !~* '^https?://' THEN
    RAISE EXCEPTION 'A valid original supplier URL and approved product image are required'
      USING ERRCODE = '23514';
  END IF;

  SELECT s.* INTO v_supplier
    FROM public.suppliers s
   WHERE s.id = v_product.supplier_id
     AND s.country_code = v_product.country_code;
  IF NOT FOUND OR v_supplier.status <> 'approved'
     OR v_supplier.ships_to_lebanon IS DISTINCT FROM true
     OR v_supplier.last_verified_at IS NULL THEN
    RAISE EXCEPTION 'Supplier must be approved, verified and confirmed to ship to Lebanon'
      USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_pricing
  FROM private.calculate_landed_price(
    v_product.supplier_cost_minor,
    p_international_freight_minor,
    p_customs_duties_minor,
    p_packaging_cost_minor,
    p_handling_cost_minor,
    p_local_delivery_cost_minor,
    p_fixed_payment_fee_minor,
    p_returns_reserve_minor,
    p_payment_fee_basis_points,
    p_target_margin_basis_points
  );

  v_markup_basis_points := LEAST(
    2147483647::numeric,
    floor(v_pricing.estimated_gross_profit_minor::numeric * 10000::numeric
      / v_product.supplier_cost_minor)
  )::integer;

  INSERT INTO public.product_price_rules (
    country_code, product_id, markup_basis_points, platform_fee_basis_points,
    customer_price_minor, currency, supplier_cost_minor_snapshot,
    international_freight_minor, customs_duties_minor, packaging_cost_minor,
    handling_cost_minor, local_delivery_cost_minor, fixed_payment_fee_minor,
    returns_reserve_minor, payment_fee_basis_points, target_margin_basis_points,
    total_fixed_cost_minor, estimated_payment_fee_minor, estimated_gross_profit_minor,
    actual_gross_margin_basis_points, pricing_model_version
  ) VALUES (
    v_product.country_code, v_product.id, v_markup_basis_points,
    p_payment_fee_basis_points, v_pricing.customer_price_minor, v_product.currency,
    v_product.supplier_cost_minor, p_international_freight_minor,
    p_customs_duties_minor, p_packaging_cost_minor, p_handling_cost_minor,
    p_local_delivery_cost_minor, p_fixed_payment_fee_minor, p_returns_reserve_minor,
    p_payment_fee_basis_points, p_target_margin_basis_points,
    v_pricing.total_fixed_cost_minor, v_pricing.estimated_payment_fee_minor,
    v_pricing.estimated_gross_profit_minor, v_pricing.actual_gross_margin_basis_points,
    'landed-margin-v1'
  );

  UPDATE public.products
     SET review_status = 'approved',
         availability = 'in_stock',
         published_at = v_published_at,
         pricing_ready_at = v_published_at,
         last_stock_checked_at = v_published_at,
         updated_at = v_published_at
   WHERE id = v_product.id
     AND country_code = v_product.country_code;

  INSERT INTO public.product_decision_events (
    country_code, product_id, actor_id, event_type, notes, evidence_snapshot
  ) VALUES (
    v_product.country_code, v_product.id, auth.uid(), 'published',
    'Approved and published with complete landed-cost pricing.',
    jsonb_build_object(
      'pricing_model_version', 'landed-margin-v1',
      'currency', v_product.currency,
      'supplier_cost_minor', v_product.supplier_cost_minor,
      'international_freight_minor', p_international_freight_minor,
      'customs_duties_minor', p_customs_duties_minor,
      'packaging_cost_minor', p_packaging_cost_minor,
      'handling_cost_minor', p_handling_cost_minor,
      'local_delivery_cost_minor', p_local_delivery_cost_minor,
      'fixed_payment_fee_minor', p_fixed_payment_fee_minor,
      'returns_reserve_minor', p_returns_reserve_minor,
      'payment_fee_basis_points', p_payment_fee_basis_points,
      'target_margin_basis_points', p_target_margin_basis_points,
      'customer_price_minor', v_pricing.customer_price_minor,
      'estimated_gross_profit_minor', v_pricing.estimated_gross_profit_minor,
      'actual_gross_margin_basis_points', v_pricing.actual_gross_margin_basis_points
    )
  );

  RETURN QUERY SELECT
    v_product.id, v_pricing.customer_price_minor, v_product.currency,
    v_pricing.total_fixed_cost_minor, v_pricing.estimated_payment_fee_minor,
    v_pricing.estimated_gross_profit_minor, v_pricing.actual_gross_margin_basis_points,
    v_published_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.staff_approve_product_with_landed_pricing(
  uuid, bigint, bigint, bigint, bigint, bigint, bigint, bigint, integer, integer, boolean
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_approve_product_with_landed_pricing(
  uuid, bigint, bigint, bigint, bigint, bigint, bigint, bigint, integer, integer, boolean
) TO authenticated;

-- Remove the old approval path that published using markup on supplier+delivery
-- cost while ignoring customs, freight, returns and payment-fee rounding.
REVOKE ALL ON FUNCTION public.staff_approve_product_and_publish(uuid, integer, integer, boolean)
  FROM PUBLIC, anon, authenticated;

-- Public visibility now also requires a price created by the landed-cost RPC.
DROP POLICY IF EXISTS products_select ON public.products;
CREATE POLICY products_select
  ON public.products FOR SELECT TO anon, authenticated
  USING (
    (
      published_at IS NOT NULL
      AND pricing_ready_at IS NOT NULL
      AND review_status = 'approved'
      AND availability = 'in_stock'
    )
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
        IN ('catalog_admin', 'supplier_manager')
    )
  );

DROP POLICY IF EXISTS product_price_rules_select ON public.product_price_rules;
CREATE POLICY product_price_rules_select
  ON public.product_price_rules FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products
      WHERE products.country_code = product_price_rules.country_code
        AND products.id = product_price_rules.product_id
        AND products.published_at IS NOT NULL
        AND products.pricing_ready_at IS NOT NULL
        AND products.review_status = 'approved'
        AND products.availability = 'in_stock'
    )
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
        IN ('catalog_admin', 'supplier_manager')
    )
  );

COMMENT ON COLUMN public.products.pricing_ready_at IS
  'Set only by the landed-cost approval RPC. Public catalogue visibility requires this marker.';
COMMENT ON FUNCTION public.staff_approve_product_with_landed_pricing(
  uuid, bigint, bigint, bigint, bigint, bigint, bigint, bigint, integer, integer, boolean
) IS 'Atomically approves and publishes a product only after supplier eligibility, stock confirmation, complete landed costs and target gross margin are verified.';
