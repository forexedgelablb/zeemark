-- Staff-only read path for confidential supplier costs and internal pricing.
-- Public product grants intentionally exclude these columns. This narrowly
-- scoped SECURITY DEFINER function is the only authenticated API read path.
CREATE OR REPLACE FUNCTION public.get_staff_product_costs()
RETURNS TABLE (
  product_id uuid,
  country_code char(2),
  supplier_id uuid,
  supplier_name text,
  supplier_status text,
  supplier_product_ref text,
  supplier_cost_minor bigint,
  delivery_cost_minor bigint,
  markup_basis_points integer,
  platform_fee_basis_points integer,
  customer_price_minor bigint,
  currency char(3),
  price_effective_from timestamptz,
  review_status text,
  availability text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_country text := auth.jwt() -> 'app_metadata' ->> 'country_code';
  v_role text := auth.jwt() -> 'app_metadata' ->> 'role';
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF v_country NOT IN ('LB', 'EG')
     OR v_role NOT IN ('catalog_admin', 'supplier_manager') THEN
    RAISE EXCEPTION 'ZEEMARKT catalogue staff access required'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.country_code,
    s.id,
    s.name,
    s.status,
    p.supplier_product_ref,
    p.supplier_cost_minor,
    p.delivery_cost_minor,
    latest_price.markup_basis_points,
    latest_price.platform_fee_basis_points,
    latest_price.customer_price_minor,
    latest_price.currency,
    latest_price.effective_from,
    p.review_status,
    p.availability
  FROM public.products AS p
  JOIN public.suppliers AS s
    ON s.country_code = p.country_code
   AND s.id = p.supplier_id
  LEFT JOIN LATERAL (
    SELECT
      price.markup_basis_points,
      price.platform_fee_basis_points,
      price.customer_price_minor,
      price.currency,
      price.effective_from
    FROM public.product_price_rules AS price
    WHERE price.country_code = p.country_code
      AND price.product_id = p.id
    ORDER BY price.effective_from DESC, price.created_at DESC
    LIMIT 1
  ) AS latest_price ON true
  WHERE p.country_code = v_country
  ORDER BY p.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_staff_product_costs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_staff_product_costs() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_staff_product_costs() TO authenticated;

COMMENT ON FUNCTION public.get_staff_product_costs() IS
  'Returns confidential supplier costs and internal pricing only to authenticated ZEEMARKT catalogue staff for their trusted app_metadata country.';
