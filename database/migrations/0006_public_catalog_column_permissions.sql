-- Restrict public catalogue reads to customer-safe columns.
-- RLS protects rows; column grants protect supplier costs and internal margins.

REVOKE SELECT ON TABLE public.products FROM anon, authenticated;
GRANT SELECT (
  id,
  country_code,
  category_id,
  title,
  description,
  currency,
  review_status,
  availability,
  published_at,
  created_at
) ON TABLE public.products TO anon, authenticated;

-- Staff writes remain gated by the existing country- and role-scoped RLS policies.
GRANT INSERT, UPDATE ON TABLE public.products TO authenticated;

REVOKE SELECT ON TABLE public.product_price_rules FROM anon, authenticated;
GRANT SELECT (
  id,
  country_code,
  product_id,
  customer_price_minor,
  currency,
  effective_from,
  created_at
) ON TABLE public.product_price_rules TO anon, authenticated;

GRANT INSERT, UPDATE ON TABLE public.product_price_rules TO authenticated;

-- Supplier directory is staff-only. Do not grant anonymous access.
REVOKE ALL ON TABLE public.suppliers FROM anon;
REVOKE ALL ON TABLE public.suppliers FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.suppliers TO authenticated;

-- Categories contain public merchandising metadata only.
GRANT SELECT ON TABLE public.categories TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.categories TO authenticated;