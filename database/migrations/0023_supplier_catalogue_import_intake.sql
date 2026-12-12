-- Persist supplier catalogue imports as internal review candidates only.
-- This does not create public.products records or publish catalogue items.

create table public.supplier_catalogue_import_batches (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null check (country_code in ('LB', 'EG')),
  supplier_id uuid not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  source_filename text not null default 'supplier-catalogue.csv'
    check (char_length(source_filename) between 1 and 180),
  status text not null default 'received'
    check (status in ('received', 'stored', 'failed')),
  total_rows integer not null default 0 check (total_rows >= 0),
  accepted_rows integer not null default 0 check (accepted_rows >= 0),
  rejected_rows integer not null default 0 check (rejected_rows >= 0),
  rejection_details jsonb not null default '[]'::jsonb
    check (jsonb_typeof(rejection_details) = 'array'),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint supplier_catalogue_import_batches_supplier_fk
    foreign key (country_code, supplier_id)
    references public.suppliers(country_code, id) on delete restrict,
  constraint supplier_catalogue_import_batches_country_supplier_id_key
    unique (country_code, supplier_id, id),
  constraint supplier_catalogue_import_batches_counts_check
    check (accepted_rows + rejected_rows <= total_rows)
);

create index supplier_catalogue_import_batches_supplier_created_idx
  on public.supplier_catalogue_import_batches (country_code, supplier_id, created_at desc);

create table public.supplier_catalogue_import_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  country_code character(2) not null check (country_code in ('LB', 'EG')),
  supplier_id uuid not null,
  source_row_number integer not null check (source_row_number >= 2),
  supplier_sku text not null check (length(btrim(supplier_sku)) between 1 and 180),
  title text not null check (length(btrim(title)) between 1 and 300),
  category text not null check (length(btrim(category)) between 1 and 180),
  description text not null default '',
  currency character(3) not null check (currency ~ '^[A-Z]{3}$'),
  supplier_cost_minor bigint not null check (supplier_cost_minor >= 0),
  minimum_order_quantity integer check (minimum_order_quantity is null or minimum_order_quantity >= 1),
  stock_status text not null default 'unknown'
    check (stock_status in ('in_stock', 'out_of_stock', 'unknown')),
  reported_units_sold integer check (reported_units_sold is null or reported_units_sold >= 0),
  sales_window_days integer check (sales_window_days is null or sales_window_days > 0),
  source_url text,
  image_url text,
  duplicate_fingerprint text not null,
  evidence_status text not null check (evidence_status in ('reported', 'observed')),
  review_status text not null default 'pending_review'
    check (review_status = 'pending_review'),
  created_at timestamptz not null default now(),
  constraint supplier_catalogue_import_rows_sales_window_check
    check ((reported_units_sold is null and sales_window_days is null)
        or (reported_units_sold is not null and sales_window_days is not null)),
  constraint supplier_catalogue_import_rows_supplier_fk
    foreign key (country_code, supplier_id)
    references public.suppliers(country_code, id) on delete restrict,
  constraint supplier_catalogue_import_rows_batch_fk
    foreign key (country_code, supplier_id, batch_id)
    references public.supplier_catalogue_import_batches(country_code, supplier_id, id) on delete restrict
);

create index supplier_catalogue_import_rows_batch_idx
  on public.supplier_catalogue_import_rows (batch_id, source_row_number);
create index supplier_catalogue_import_rows_supplier_sku_idx
  on public.supplier_catalogue_import_rows (country_code, supplier_id, supplier_sku);
create index supplier_catalogue_import_rows_duplicate_idx
  on public.supplier_catalogue_import_rows (duplicate_fingerprint);

alter table public.supplier_catalogue_import_batches enable row level security;
alter table public.supplier_catalogue_import_rows enable row level security;

revoke all on public.supplier_catalogue_import_batches,
  public.supplier_catalogue_import_rows from public, anon, authenticated;
revoke all on public.supplier_catalogue_import_batches,
  public.supplier_catalogue_import_rows from service_role;

grant select, insert, update on public.supplier_catalogue_import_batches to service_role;
grant select, insert on public.supplier_catalogue_import_rows to service_role;

comment on table public.supplier_catalogue_import_batches is
  'Staff-only supplier catalogue import history. Imports are review candidates, never live products.';
comment on table public.supplier_catalogue_import_rows is
  'Staff-only normalized supplier catalogue rows. All rows remain pending_review until a separate approval workflow.';
