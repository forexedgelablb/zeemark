-- Restore column-level public catalogue access after the legacy broad SELECT grant.
-- Supplier cost, delivery cost, and markup fields must never be exposed to browser roles.
revoke select on table public.products from anon, authenticated;
grant select (
  id, country_code, category_id, title, description, currency,
  review_status, availability, published_at, created_at
) on table public.products to anon, authenticated;

revoke select on table public.product_price_rules from anon, authenticated;
grant select (
  id, country_code, product_id, customer_price_minor, currency,
  effective_from, created_at
) on table public.product_price_rules to anon, authenticated;
