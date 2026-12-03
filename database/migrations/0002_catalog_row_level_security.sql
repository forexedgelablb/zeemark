-- ZEEMARK catalog row-level security.
-- Apply independently after 0001_catalog_foundation.sql in each country database.
--
-- Trusted staff claims must be written to auth.users.raw_app_meta_data by a
-- trusted server/admin process. Never authorize staff using user_metadata.
-- Expected claims:
--   app_metadata.country_code = 'LB' or 'EG' (matching this database)
--   app_metadata.role = 'catalog_admin' or 'supplier_manager'
--
-- Public catalogue reads are limited to active categories and products that
-- are approved, confirmed in stock, and explicitly published. Supplier records
-- remain staff-only. No customer/order/payment tables are covered here.

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_price_rules ENABLE ROW LEVEL SECURITY;

-- Suppliers: visible and editable only by staff for this country's database.
CREATE POLICY suppliers_staff_select
  ON suppliers FOR SELECT TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY suppliers_staff_insert
  ON suppliers FOR INSERT TO authenticated
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY suppliers_staff_update
  ON suppliers FOR UPDATE TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

-- Active categories can be read by storefront visitors. Staff can also read
-- inactive categories and manage categories only in their own country.
CREATE POLICY categories_public_select
  ON categories FOR SELECT TO anon, authenticated
  USING (is_active = true);

CREATE POLICY categories_staff_select
  ON categories FOR SELECT TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY categories_staff_insert
  ON categories FOR INSERT TO authenticated
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY categories_staff_update
  ON categories FOR UPDATE TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

-- Public product visibility requires all three publication conditions.
-- Staff can inspect draft/rejected/out-of-stock records in their own country.
CREATE POLICY products_public_select
  ON products FOR SELECT TO anon, authenticated
  USING (
    published_at IS NOT NULL
    AND review_status = 'approved'
    AND availability = 'in_stock'
  );

CREATE POLICY products_staff_select
  ON products FOR SELECT TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY products_staff_insert
  ON products FOR INSERT TO authenticated
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY products_staff_update
  ON products FOR UPDATE TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

-- Price rules are public only when their product is publicly visible.
-- Staff may manage price rules only in their assigned country.
CREATE POLICY product_price_rules_public_select
  ON product_price_rules FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM products
      WHERE products.country_code = product_price_rules.country_code
        AND products.id = product_price_rules.product_id
        AND products.published_at IS NOT NULL
        AND products.review_status = 'approved'
        AND products.availability = 'in_stock'
    )
  );

CREATE POLICY product_price_rules_staff_select
  ON product_price_rules FOR SELECT TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY product_price_rules_staff_insert
  ON product_price_rules FOR INSERT TO authenticated
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

CREATE POLICY product_price_rules_staff_update
  ON product_price_rules FOR UPDATE TO authenticated
  USING (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  )
  WITH CHECK (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    AND (auth.jwt() -> 'app_metadata' ->> 'role')
      IN ('catalog_admin', 'supplier_manager')
  );

-- No DELETE policies are intentionally provided. Catalogue history should
-- be paused/archived rather than removed through normal staff workflows.
