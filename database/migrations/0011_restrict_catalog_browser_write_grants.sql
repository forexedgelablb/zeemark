-- The catalog API is read-only for anonymous visitors. Staff writes are
-- constrained by the existing country-and-role RLS policies.
revoke insert, update, delete, references on table public.categories from anon;
revoke insert, update, delete, references on table public.suppliers from anon;
revoke insert, update, delete, references on table public.products from anon;
revoke insert, update, delete, references on table public.product_price_rules from anon;

-- No browser role may delete core catalog records. Use an auditable,
-- separately approved administrative workflow if deletion is ever required.
revoke delete on table public.categories from anon, authenticated;
revoke delete on table public.suppliers from anon, authenticated;
revoke delete on table public.products from anon, authenticated;
revoke delete on table public.product_price_rules from anon, authenticated;
