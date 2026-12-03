-- ZEEMARK initial marketplace schema.
-- Apply independently to each country database (LB and EGY).
-- Never point both country deployments at the same customer/order database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  marketplace_name text,
  external_supplier_ref text,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'paused', 'rejected')),
  contact_email text,
  contact_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, id),
  UNIQUE (country_code, external_supplier_ref)
);

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  parent_id uuid,
  slug text NOT NULL,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, id),
  UNIQUE (country_code, slug),
  FOREIGN KEY (country_code, parent_id)
    REFERENCES categories(country_code, id)
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  supplier_id uuid NOT NULL,
  supplier_product_ref text NOT NULL,
  category_id uuid NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text NOT NULL DEFAULT '',
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  supplier_cost_minor bigint NOT NULL CHECK (supplier_cost_minor >= 0),
  delivery_cost_minor bigint NOT NULL DEFAULT 0 CHECK (delivery_cost_minor >= 0),
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('draft', 'pending_review', 'approved', 'rejected')),
  availability text NOT NULL DEFAULT 'unknown'
    CHECK (availability IN ('in_stock', 'out_of_stock', 'unknown')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country_code, id),
  UNIQUE (country_code, supplier_id, supplier_product_ref),
  FOREIGN KEY (country_code, supplier_id)
    REFERENCES suppliers(country_code, id),
  FOREIGN KEY (country_code, category_id)
    REFERENCES categories(country_code, id),
  CHECK (
    published_at IS NULL OR
    (review_status = 'approved' AND availability = 'in_stock')
  )
);

CREATE TABLE IF NOT EXISTS product_price_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL CHECK (country_code IN ('LB', 'EG')),
  product_id uuid NOT NULL,
  markup_basis_points integer NOT NULL CHECK (markup_basis_points >= 0),
  platform_fee_basis_points integer NOT NULL
    CHECK (platform_fee_basis_points >= 0 AND platform_fee_basis_points < 10000),
  customer_price_minor bigint NOT NULL CHECK (customer_price_minor >= 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  effective_from timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (country_code, product_id)
    REFERENCES products(country_code, id)
);

CREATE INDEX IF NOT EXISTS products_country_catalog_idx
  ON products(country_code, review_status, availability, category_id);

CREATE INDEX IF NOT EXISTS suppliers_country_status_idx
  ON suppliers(country_code, status);

CREATE INDEX IF NOT EXISTS product_price_rules_lookup_idx
  ON product_price_rules(country_code, product_id, effective_from DESC);

-- Customer, order, payment and fulfillment tables are intentionally a
-- subsequent migration after the Lebanon checkout and settlement policy
-- is confirmed. Do not collect customer/payment data before that decision.
