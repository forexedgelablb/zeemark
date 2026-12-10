-- Enforce column-level public access on promotions.
-- The project has default table grants, so the table-level SELECT privilege
-- must be revoked explicitly; the storefront-safe column grants remain.
revoke select on table public.promotions from anon, authenticated;

grant select (
  id, country_code, product_id, title, description, image_url,
  offer_price_minor, original_price_minor, currency, badge_text,
  starts_at, ends_at
) on public.promotions to anon, authenticated;
