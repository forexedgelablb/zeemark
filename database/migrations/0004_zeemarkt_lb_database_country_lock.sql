-- Pin this database to ZEEMARK-LB. Egypt must use its own database
-- and an equivalent country-lock migration with country_code 'EG'.

CREATE TABLE IF NOT EXISTS public.marketplace_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
  country_code char(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.marketplace_settings (singleton, country_code)
VALUES (true, 'LB')
ON CONFLICT (singleton) DO UPDATE SET country_code = EXCLUDED.country_code;

ALTER TABLE public.marketplace_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketplace_settings FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.zeemarkt_marketplace_country()
RETURNS char(2)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT country_code FROM public.marketplace_settings WHERE singleton = true
$$;

REVOKE ALL ON FUNCTION public.zeemarkt_marketplace_country() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.zeemarkt_marketplace_country() TO anon, authenticated;

DROP POLICY suppliers_staff_select ON suppliers;
DROP POLICY suppliers_staff_insert ON suppliers;
DROP POLICY suppliers_staff_update ON suppliers;
CREATE POLICY suppliers_staff_select ON suppliers FOR SELECT TO authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);
CREATE POLICY suppliers_staff_insert ON suppliers FOR INSERT TO authenticated
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);
CREATE POLICY suppliers_staff_update ON suppliers FOR UPDATE TO authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
)
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);

DROP POLICY categories_select ON categories;
DROP POLICY categories_staff_insert ON categories;
DROP POLICY categories_staff_update ON categories;
CREATE POLICY categories_select ON categories FOR SELECT TO anon, authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND (
    is_active = true
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
    )
  )
);
CREATE POLICY categories_staff_insert ON categories FOR INSERT TO authenticated
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);
CREATE POLICY categories_staff_update ON categories FOR UPDATE TO authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
)
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);

DROP POLICY products_select ON products;
DROP POLICY products_staff_insert ON products;
DROP POLICY products_staff_update ON products;
CREATE POLICY products_select ON products FOR SELECT TO anon, authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND (
    (
      published_at IS NOT NULL
      AND review_status = 'approved'
      AND availability = 'in_stock'
    )
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
    )
  )
);
CREATE POLICY products_staff_insert ON products FOR INSERT TO authenticated
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);
CREATE POLICY products_staff_update ON products FOR UPDATE TO authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
)
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);

DROP POLICY product_price_rules_select ON product_price_rules;
DROP POLICY product_price_rules_staff_insert ON product_price_rules;
DROP POLICY product_price_rules_staff_update ON product_price_rules;
CREATE POLICY product_price_rules_select ON product_price_rules FOR SELECT TO anon, authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND (
    EXISTS (
      SELECT 1 FROM products
      WHERE products.country_code = product_price_rules.country_code
        AND products.id = product_price_rules.product_id
        AND products.published_at IS NOT NULL
        AND products.review_status = 'approved'
        AND products.availability = 'in_stock'
    )
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
    )
  )
);
CREATE POLICY product_price_rules_staff_insert ON product_price_rules FOR INSERT TO authenticated
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);
CREATE POLICY product_price_rules_staff_update ON product_price_rules FOR UPDATE TO authenticated
USING (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
)
WITH CHECK (
  country_code = (SELECT public.zeemarkt_marketplace_country())
  AND country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
  AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') IN ('catalog_admin', 'supplier_manager')
);