-- ZEEMARK Intelligence Engine: additive data foundation.
-- Existing public.products rows remain the country-scoped supplier offers/listings.
-- master_products provides canonical identity across suppliers and countries.
-- No records are auto-created, approved, scored, or published by this migration.

create table public.master_products (
  id uuid primary key default gen_random_uuid(),
  canonical_key text not null unique
    check (length(btrim(canonical_key)) between 3 and 180),
  canonical_title text not null
    check (length(btrim(canonical_title)) between 2 and 200),
  gtin text,
  manufacturer_part_number text,
  category_key text,
  attributes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(attributes) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A public.products row is already the supplier-specific offer in a country.
-- This nullable link lets multiple supplier/country listings resolve to one
-- canonical master product without replacing the existing catalogue contract.
alter table public.products
  add column master_product_id uuid
    references public.master_products(id) on delete restrict;

create index products_master_product_idx
  on public.products (master_product_id)
  where master_product_id is not null;

create table public.supplier_offer_snapshots (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null
    check (country_code in ('LB', 'EG')),
  product_id uuid not null,
  source_kind text not null check (
    source_kind in (
      'supplier_listing',
      'supplier_feed',
      'supplier_confirmation',
      'supplier_reported_sales',
      'supplier_verified_sales'
    )
  ),
  verification_status text not null default 'observed'
    check (verification_status in ('observed', 'reported', 'verified', 'estimated')),
  observed_at timestamptz not null default now(),
  currency character(3) check (currency is null or currency ~ '^[A-Z]{3}$'),
  supplier_cost_minor bigint check (supplier_cost_minor is null or supplier_cost_minor >= 0),
  shipping_cost_minor bigint check (shipping_cost_minor is null or shipping_cost_minor >= 0),
  stock_status text not null default 'unknown'
    check (stock_status in ('in_stock', 'out_of_stock', 'unknown')),
  units_sold integer check (units_sold is null or units_sold >= 0),
  sales_window_days integer check (sales_window_days is null or sales_window_days > 0),
  confidence numeric(4,3) not null default 0.500
    check (confidence >= 0 and confidence <= 1),
  evidence_url text,
  evidence_reference text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint supplier_offer_snapshots_product_fk
    foreign key (country_code, product_id)
    references public.products(country_code, id) on delete restrict,
  constraint supplier_offer_snapshots_sales_window_check
    check ((units_sold is null and sales_window_days is null)
        or (units_sold is not null and sales_window_days is not null))
);

create index supplier_offer_snapshots_product_observed_idx
  on public.supplier_offer_snapshots (country_code, product_id, observed_at desc);

create index supplier_offer_snapshots_source_kind_idx
  on public.supplier_offer_snapshots (source_kind, observed_at desc);

create table public.product_demand_signals (
  id uuid primary key default gen_random_uuid(),
  master_product_id uuid not null
    references public.master_products(id) on delete restrict,
  country_code character(2) not null
    check (country_code in ('LB', 'EG')),
  signal_type text not null check (
    signal_type in (
      'observed_market_orders',
      'marketplace_rankings',
      'search_trends',
      'zeemark_customer_behavior'
    )
  ),
  source_name text not null
    check (length(btrim(source_name)) between 2 and 120),
  verification_status text not null default 'observed'
    check (verification_status in ('observed', 'reported', 'verified', 'estimated')),
  raw_value numeric(18,4),
  normalized_score numeric(5,2)
    check (normalized_score is null or (normalized_score >= 0 and normalized_score <= 100)),
  observed_at timestamptz not null default now(),
  window_start timestamptz,
  window_end timestamptz,
  confidence numeric(4,3) not null default 0.500
    check (confidence >= 0 and confidence <= 1),
  evidence_url text,
  evidence_reference text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint product_demand_signals_window_check
    check ((window_start is null and window_end is null)
        or (window_start is not null and window_end is not null and window_end > window_start))
);

create index product_demand_signals_product_country_observed_idx
  on public.product_demand_signals (master_product_id, country_code, observed_at desc);

create index product_demand_signals_type_country_idx
  on public.product_demand_signals (country_code, signal_type, observed_at desc);

create table public.product_opportunity_scores (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null
    check (country_code in ('LB', 'EG')),
  product_id uuid not null,
  model_version text not null
    check (length(btrim(model_version)) between 1 and 40),
  opportunity_score numeric(5,2)
    check (opportunity_score is null or (opportunity_score >= 0 and opportunity_score <= 100)),
  confidence numeric(4,3) not null
    check (confidence >= 0 and confidence <= 1),
  decision text not null check (
    decision in (
      'recommend_for_human_review',
      'watchlist',
      'insufficient_evidence',
      'blocked'
    )
  ),
  component_scores jsonb not null default '{}'::jsonb
    check (jsonb_typeof(component_scores) = 'object'),
  blockers text[] not null default '{}',
  calculated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint product_opportunity_scores_product_fk
    foreign key (country_code, product_id)
    references public.products(country_code, id) on delete restrict,
  constraint product_opportunity_scores_popularity_evidence_check
    check (decision <> 'recommend_for_human_review' or opportunity_score is not null)
);

create index product_opportunity_scores_latest_idx
  on public.product_opportunity_scores (country_code, product_id, calculated_at desc);

create index product_opportunity_scores_rank_idx
  on public.product_opportunity_scores (country_code, decision, opportunity_score desc)
  where opportunity_score is not null;

create table public.product_decision_events (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null
    check (country_code in ('LB', 'EG')),
  product_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (
    event_type in (
      'evidence_recorded',
      'scored',
      'review_requested',
      'approved_for_catalog',
      'rejected',
      'published',
      'paused',
      'reopened'
    )
  ),
  notes text not null default ''
    check (char_length(notes) <= 2000),
  evidence_snapshot jsonb not null default '{}'::jsonb
    check (jsonb_typeof(evidence_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  constraint product_decision_events_product_fk
    foreign key (country_code, product_id)
    references public.products(country_code, id) on delete restrict
);

create index product_decision_events_product_created_idx
  on public.product_decision_events (country_code, product_id, created_at desc);

-- These records contain supplier costs, evidence, scores and internal decisions.
-- They are server-only. RLS is enabled as defense in depth; browser roles receive
-- neither table grants nor permissive policies. Edge Functions must enforce staff
-- role and country before using the service role.
alter table public.master_products enable row level security;
alter table public.supplier_offer_snapshots enable row level security;
alter table public.product_demand_signals enable row level security;
alter table public.product_opportunity_scores enable row level security;
alter table public.product_decision_events enable row level security;

revoke all on public.master_products,
  public.supplier_offer_snapshots,
  public.product_demand_signals,
  public.product_opportunity_scores,
  public.product_decision_events
from public, anon, authenticated;

revoke all on public.master_products from service_role;
grant select, insert, update on public.master_products to service_role;

-- Evidence and decisions are append-only. Historical observations and decisions
-- cannot be rewritten or deleted by the application service role.
revoke all on public.supplier_offer_snapshots,
  public.product_demand_signals,
  public.product_opportunity_scores,
  public.product_decision_events
from service_role;

grant select, insert on public.supplier_offer_snapshots to service_role;
grant select, insert on public.product_demand_signals to service_role;
grant select, insert on public.product_opportunity_scores to service_role;
grant select, insert on public.product_decision_events to service_role;

comment on table public.master_products is
  'Canonical product identity shared across supplier offers and country marketplaces. Internal server-only table.';
comment on column public.products.master_product_id is
  'Optional canonical identity link used by ZEEMARK Intelligence Engine; not exposed to storefront clients.';
comment on table public.supplier_offer_snapshots is
  'Append-only supplier offer observations. Supplier sales are kept separate from target-market demand.';
comment on table public.product_demand_signals is
  'Country-specific market-demand evidence with provenance, observation window and confidence.';
comment on table public.product_opportunity_scores is
  'Append-only country-specific opportunity calculations. Scores recommend human review only.';
comment on table public.product_decision_events is
  'Append-only audit trail for intelligence evidence and human review decisions.';
