-- Run against a ZEEMARK-LB database after all migrations.
-- This test intentionally fails if any table-level grant exposes internal columns.
do $$
begin
  if has_table_privilege('anon', 'public.products', 'SELECT')
     or has_column_privilege('anon', 'public.products', 'supplier_cost_minor', 'SELECT')
     or has_column_privilege('authenticated', 'public.products', 'supplier_cost_minor', 'SELECT') then
    raise exception 'FAIL: supplier cost columns are exposed to browser roles';
  end if;

  if has_table_privilege('anon', 'public.product_price_rules', 'SELECT')
     or has_column_privilege('anon', 'public.product_price_rules', 'markup_basis_points', 'SELECT')
     or has_column_privilege('authenticated', 'public.product_price_rules', 'platform_fee_basis_points', 'SELECT') then
    raise exception 'FAIL: internal markup or platform fee columns are exposed to browser roles';
  end if;

  if not has_column_privilege('anon', 'public.products', 'title', 'SELECT')
     or not has_column_privilege('anon', 'public.product_price_rules', 'customer_price_minor', 'SELECT') then
    raise exception 'FAIL: storefront-safe catalogue columns are not readable';
  end if;
end;
$$;
