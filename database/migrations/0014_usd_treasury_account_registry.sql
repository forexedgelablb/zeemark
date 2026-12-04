-- ZEEMARK treasury account registry.
-- Stores metadata only. Never store full bank account numbers, passwords,
-- card details, banking tokens or payment-provider secrets in this table.
-- Actual bank accounts must be opened in the legal ZEEMARK entity name.

create table if not exists public.treasury_accounts (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  account_role text not null check (account_role in ('operating','reserve')),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  bank_name text,
  account_label text not null,
  masked_account_suffix char(4),
  provider_account_reference text,
  status text not null default 'planned'
    check (status in ('planned','application_started','pending_review','open_unverified','verified','restricted','closed')),
  receives_payment_provider_settlements boolean not null default false,
  supports_outgoing_usd_transfers boolean not null default false,
  fresh_usd_status text not null default 'unconfirmed'
    check (fresh_usd_status in ('unconfirmed','confirmed','not_available')),
  verification_notes text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country_code, account_role),
  check (masked_account_suffix is null or masked_account_suffix ~ '^[0-9]{4}$'),
  check (status <> 'verified' or (bank_name is not null and verified_by is not null and verified_at is not null))
);

create index if not exists treasury_accounts_country_status_idx
  on public.treasury_accounts(country_code,status);

alter table public.treasury_accounts enable row level security;
revoke all on public.treasury_accounts from public, anon, authenticated;
grant all on public.treasury_accounts to service_role;

comment on table public.treasury_accounts is
  'ZEEMARK USD operating and reserve account metadata only. Full account numbers and credentials must never be stored here.';
