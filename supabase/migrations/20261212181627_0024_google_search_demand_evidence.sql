create table if not exists public.google_search_demand_observations (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB', 'EG')),
  master_product_id uuid null references public.master_products(id) on delete restrict,
  keyword_text text not null check (length(btrim(keyword_text)) between 2 and 300),
  normalized_keyword text not null check (length(btrim(normalized_keyword)) between 2 and 300),
  category_key text null,
  source_provider text not null check (source_provider in ('google_ads_keyword_planner', 'google_trends')),
  metric_type text not null check (metric_type in ('average_monthly_searches', 'monthly_search_volume', 'trend_index')),
  language_code text not null check (language_code in ('ar', 'en', 'fr', 'und')),
  language_criterion_id integer null,
  geo_target_resource text not null,
  search_network text null check (search_network is null or search_network in ('GOOGLE_SEARCH', 'GOOGLE_SEARCH_AND_PARTNERS', 'NOT_APPLICABLE')),
  average_monthly_searches bigint null check (average_monthly_searches is null or average_monthly_searches >= 0),
  monthly_search_volumes jsonb not null default '[]'::jsonb check (jsonb_typeof(monthly_search_volumes) = 'array'),
  trend_index numeric(7,3) null check (trend_index is null or (trend_index >= 0 and trend_index <= 100)),
  metric_window_start date not null,
  metric_window_end date not null,
  observed_at timestamptz not null default now(),
  confidence numeric(4,3) not null default 0.8 check (confidence >= 0 and confidence <= 1),
  verification_status text not null default 'estimated' check (verification_status in ('estimated', 'observed', 'verified')),
  source_reference text null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  constraint google_search_demand_window_check check (metric_window_end >= metric_window_start),
  constraint google_search_demand_metric_value_check check (
    (metric_type = 'average_monthly_searches' and average_monthly_searches is not null)
    or (metric_type = 'monthly_search_volume' and jsonb_array_length(monthly_search_volumes) > 0)
    or (metric_type = 'trend_index' and trend_index is not null)
  )
);

comment on table public.google_search_demand_observations is
  'Country-scoped Google search demand evidence. Search interest is not proof of purchases; preserve provider, geography, language and date-window provenance.';

comment on column public.google_search_demand_observations.trend_index is
  'Relative Google Trends index (0-100), not an absolute search count.';

comment on column public.google_search_demand_observations.average_monthly_searches is
  'Google Ads Keyword Planner historical average monthly searches for the configured geography, language and network.';

create index if not exists google_search_demand_country_keyword_window_idx
  on public.google_search_demand_observations (country_code, normalized_keyword, metric_window_end desc);

create index if not exists google_search_demand_product_window_idx
  on public.google_search_demand_observations (master_product_id, metric_window_end desc)
  where master_product_id is not null;

alter table public.google_search_demand_observations enable row level security;
revoke all on public.google_search_demand_observations from anon, authenticated;
grant all on public.google_search_demand_observations to service_role;
