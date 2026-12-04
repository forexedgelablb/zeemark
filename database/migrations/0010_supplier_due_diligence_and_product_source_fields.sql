-- Supplier due diligence and product source traceability.
-- Additive only: existing supplier and product records remain valid.

alter table public.suppliers
  add column if not exists supplier_type text not null default 'other'
    check (supplier_type in ('factory','trading_company','marketplace_seller','brand','local_distributor','other')),
  add column if not exists source_marketplace text,
  add column if not exists website_url text,
  add column if not exists country_of_origin character(2),
  add column if not exists ships_to_lebanon boolean,
  add column if not exists supports_dropshipping boolean,
  add column if not exists minimum_order_quantity integer
    check (minimum_order_quantity is null or minimum_order_quantity >= 0),
  add column if not exists estimated_dispatch_days integer
    check (estimated_dispatch_days is null or estimated_dispatch_days >= 0),
  add column if not exists shipping_methods text[] not null default '{}',
  add column if not exists payment_terms text,
  add column if not exists return_policy text,
  add column if not exists verification_notes text,
  add column if not exists last_verified_at timestamptz;

alter table public.products
  add column if not exists source_url text,
  add column if not exists image_url text,
  add column if not exists source_currency character(3)
    check (source_currency is null or source_currency ~ '^[A-Z]{3}$'),
  add column if not exists source_price_minor bigint
    check (source_price_minor is null or source_price_minor >= 0),
  add column if not exists weight_grams integer
    check (weight_grams is null or weight_grams >= 0),
  add column if not exists last_stock_checked_at timestamptz;

create index if not exists suppliers_country_status_idx
  on public.suppliers (country_code, status, created_at desc);

create index if not exists products_country_review_created_idx
  on public.products (country_code, review_status, created_at desc);

comment on column public.suppliers.ships_to_lebanon is
  'Supplier-verified ability to deliver to Lebanon; null means not yet verified.';
comment on column public.suppliers.supports_dropshipping is
  'Supplier-verified dropshipping capability; null means not yet verified.';
comment on column public.suppliers.payment_terms is
  'Supplier-stated payment terms; never treat as approval to initiate a payment.';
comment on column public.products.source_url is
  'Original supplier or marketplace product page URL.';
comment on column public.products.image_url is
  'Product image URL after rights and availability review.';
