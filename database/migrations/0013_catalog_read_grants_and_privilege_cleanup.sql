grant select on public.products, public.product_price_rules to anon, authenticated;

revoke truncate, trigger, references
on public.categories, public.suppliers, public.products, public.product_price_rules
from anon, authenticated;

comment on table public.products is 'Country-scoped product catalogue. Public SELECT is restricted by RLS to approved, published, in-stock rows; staff access is country/role scoped.';
comment on table public.product_price_rules is 'Country-scoped retail pricing. Public SELECT is restricted by RLS to published, approved, in-stock products; staff access is country/role scoped.';
