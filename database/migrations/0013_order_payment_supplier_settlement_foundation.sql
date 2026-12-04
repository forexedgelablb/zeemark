-- ZEEMARK-LB order, payment, supplier-order and settlement foundation.
-- All money values are integer minor units. These tables are backend-only:
-- browser roles receive no table privileges; trusted server functions use service_role.
-- No payment provider is configured by this migration and no real funds move here.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  customer_id uuid references auth.users(id) on delete set null,
  order_reference text not null,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','payment_pending','paid','awaiting_supplier_confirmation','partially_accepted','accepted','fulfilling','fulfilled','cancelled','refund_required','partially_refunded','refunded')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  total_minor bigint not null check (total_minor > 0),
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_email text not null check (length(trim(customer_email)) > 0),
  customer_phone text not null check (length(trim(customer_phone)) > 0),
  shipping_address jsonb not null check (jsonb_typeof(shipping_address) = 'object'),
  idempotency_key text not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country_code, id),
  unique (country_code, order_reference),
  unique (country_code, idempotency_key),
  check (total_minor = subtotal_minor + shipping_minor - discount_minor),
  check (discount_minor <= subtotal_minor + shipping_minor)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  order_id uuid not null,
  product_id uuid not null,
  supplier_id uuid not null,
  product_title_snapshot text not null,
  quantity integer not null check (quantity between 1 and 100),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  supplier_unit_cost_minor bigint not null check (supplier_unit_cost_minor > 0),
  retail_unit_price_minor bigint not null check (retail_unit_price_minor > 0),
  delivery_cost_minor bigint not null default 0 check (delivery_cost_minor >= 0),
  created_at timestamptz not null default now(),
  foreign key (country_code, order_id) references public.orders(country_code,id) on delete restrict,
  foreign key (country_code, product_id) references public.products(country_code,id) on delete restrict,
  foreign key (country_code, supplier_id) references public.suppliers(country_code,id) on delete restrict,
  check (currency = 'USD' or currency ~ '^[A-Z]{3}$')
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  order_id uuid not null,
  provider text not null,
  provider_payment_ref text,
  provider_event_ref text,
  status text not null default 'pending'
    check (status in ('pending','authorized','captured','failed','voided','partially_refunded','refunded','chargeback')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0),
  processor_fee_minor bigint not null default 0 check (processor_fee_minor >= 0),
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (country_code, order_id) references public.orders(country_code,id) on delete restrict,
  unique (country_code, id),
  unique (provider, provider_payment_ref),
  unique (provider, provider_event_ref)
);

create table if not exists public.supplier_payment_terms (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  supplier_id uuid not null,
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','suspended','rejected')),
  settlement_trigger text not null default 'after_customer_funds_cleared'
    check (settlement_trigger = 'after_customer_funds_cleared'),
  settlement_days integer not null default 2 check (settlement_days between 0 and 30),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  max_unsettled_minor bigint not null default 0 check (max_unsettled_minor >= 0),
  written_agreement_url text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (country_code, supplier_id) references public.suppliers(country_code,id) on delete restrict,
  unique (country_code, id),
  check (status <> 'approved' or (written_agreement_url ~* '^https?://' and approved_by is not null and approved_at is not null))
);

create table if not exists public.supplier_orders (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  order_id uuid not null,
  supplier_id uuid not null,
  payment_terms_id uuid not null,
  status text not null default 'pending_confirmation'
    check (status in ('pending_confirmation','accepted','rejected','processing','shipped','delivered','cancelled','exception')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  supplier_payable_minor bigint not null check (supplier_payable_minor > 0),
  supplier_order_reference text,
  stock_confirmed_at timestamptz,
  accepted_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  tracking_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (country_code, order_id) references public.orders(country_code,id) on delete restrict,
  foreign key (country_code, supplier_id) references public.suppliers(country_code,id) on delete restrict,
  foreign key (country_code, payment_terms_id) references public.supplier_payment_terms(country_code,id) on delete restrict,
  unique (country_code, id),
  unique (country_code, order_id, supplier_id)
);

create table if not exists public.supplier_settlements (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  supplier_order_id uuid not null,
  supplier_id uuid not null,
  status text not null default 'held'
    check (status in ('held','eligible','approved','processing','paid','failed','cancelled')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0),
  eligible_at timestamptz,
  due_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  transfer_reference text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (country_code, supplier_order_id) references public.supplier_orders(country_code,id) on delete restrict,
  foreign key (country_code, supplier_id) references public.suppliers(country_code,id) on delete restrict,
  unique (country_code, id),
  unique (country_code, supplier_order_id),
  check (status not in ('approved','processing','paid') or (approved_by is not null and approved_at is not null))
);

create table if not exists public.financial_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  order_id uuid,
  payment_id uuid,
  supplier_settlement_id uuid,
  entry_type text not null check (entry_type in ('customer_payment','processor_fee','supplier_payable','supplier_settlement','platform_margin','refund','chargeback','adjustment')),
  account_code text not null check (account_code in ('customer_funds_clearing','processor_fees','supplier_payable','platform_revenue','refund_reserve','chargeback_reserve','adjustments')),
  direction text not null check (direction in ('debit','credit')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0),
  idempotency_key text not null unique,
  description text not null,
  created_at timestamptz not null default now(),
  foreign key (country_code, order_id) references public.orders(country_code,id) on delete restrict,
  foreign key (country_code, payment_id) references public.payments(country_code,id) on delete restrict,
  foreign key (country_code, supplier_settlement_id) references public.supplier_settlements(country_code,id) on delete restrict
);

create index if not exists orders_country_status_created_idx on public.orders(country_code,status,created_at desc);
create index if not exists order_items_order_idx on public.order_items(country_code,order_id);
create index if not exists payments_order_status_idx on public.payments(country_code,order_id,status);
create index if not exists supplier_terms_approved_idx on public.supplier_payment_terms(country_code,supplier_id,status);
create index if not exists supplier_orders_status_idx on public.supplier_orders(country_code,status,created_at desc);
create index if not exists supplier_settlements_due_idx on public.supplier_settlements(country_code,status,due_at);
create index if not exists financial_ledger_order_idx on public.financial_ledger_entries(country_code,order_id,created_at);

-- These are sensitive operational and financial records. Browser users must
-- never read or write them directly. Server-side functions use service_role.
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.supplier_payment_terms enable row level security;
alter table public.supplier_orders enable row level security;
alter table public.supplier_settlements enable row level security;
alter table public.financial_ledger_entries enable row level security;

revoke all on public.orders, public.order_items, public.payments,
  public.supplier_payment_terms, public.supplier_orders,
  public.supplier_settlements, public.financial_ledger_entries
from public, anon, authenticated;

grant all on public.orders, public.order_items, public.payments,
  public.supplier_payment_terms, public.supplier_orders,
  public.supplier_settlements, public.financial_ledger_entries
to service_role;

comment on table public.orders is 'Private ZEEMARK customer order records. Access only through trusted server-side workflows.';
comment on table public.payments is 'Payment-provider transaction records. No card PAN, CVV or raw payment credentials may be stored here.';
comment on table public.supplier_payment_terms is 'Written supplier credit agreement; approval is required before supplier orders can be routed.';
comment on table public.supplier_orders is 'Supplier-specific sub-orders created from a paid ZEEMARK customer order.';
comment on table public.supplier_settlements is 'Supplier payables held until customer funds clear; initial payouts require staff approval.';
comment on table public.financial_ledger_entries is 'Append-only financial event ledger; application workflows must never edit or delete entries.';
