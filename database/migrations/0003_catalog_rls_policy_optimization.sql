-- Optimize ZEEMARK catalog RLS policies and avoid duplicate permissive SELECT policies.
-- Run independently in each country database after 0002.

DROP POLICY suppliers_staff_select ON suppliers;
DROP POLICY suppliers_staff_insert ON suppliers;
DROP POLICY suppliers_staff_update ON suppliers;

CREATE POLICY suppliers_staff_select
  ON suppliers FOR SELECT TO authenticated
  USING (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY suppliers_staff_insert
  ON suppliers FOR INSERT TO authenticated
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY suppliers_staff_update
  ON suppliers FOR UPDATE TO authenticated
  USING (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

DROP POLICY categories_public_select ON categories;
DROP POLICY categories_staff_select ON categories;
DROP POLICY categories_staff_insert ON categories;
DROP POLICY categories_staff_update ON categories;

CREATE POLICY categories_select
  ON categories FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
        IN ('catalog_admin', 'supplier_manager')
    )
  );

CREATE POLICY categories_staff_insert
  ON categories FOR INSERT TO authenticated
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY categories_staff_update
  ON categories FOR UPDATE TO authenticated
  USING (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

DROP POLICY products_public_select ON products;
DROP POLICY products_staff_select ON products;
DROP POLICY products_staff_insert ON products;
DROP POLICY products_staff_update ON products;

CREATE POLICY products_select
  ON products FOR SELECT TO anon, authenticated
  USING (
    (
      published_at IS NOT NULL
      AND review_status = 'approved'
      AND availability = 'in_stock'
    )
    OR (
      country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
        IN ('catalog_admin', 'supplier_manager')
    )
  );

CREATE POLICY products_staff_insert
  ON products FOR INSERT TO authenticated
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY products_staff_update
  ON products FOR UPDATE TO authenticated
  USING (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

DROP POLICY product_price_rules_public_select ON product_price_rules;
DROP POLICY product_price_rules_staff_select ON product_price_rules;
DROP POLICY product_price_rules_staff_insert ON product_price_rules;
DROP POLICY product_price_rules_staff_update ON product_price_rules;

CREATE POLICY product_price_rules_select
  ON product_price_rules FOR SELECT TO anon, authenticated
  USING (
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
      AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
        IN ('catalog_admin', 'supplier_manager')
    )
  );

CREATE POLICY product_price_rules_staff_insert
  ON product_price_rules FOR INSERT TO authenticated
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY product_price_rules_staff_update
  ON product_price_rules FOR UPDATE TO authenticated
  USING (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = ((SELECT auth.jwt()) -> 'app_metadata' ->> 'country_code')
    AND ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );
