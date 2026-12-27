-- Make the financial event ledger append-only for application roles.
-- Forward-only correction of the broad service_role grant in 0013.
-- Leave all other financial tables, constraints, policies and rows untouched.
revoke all privileges on table public.financial_ledger_entries
  from public, anon, authenticated, service_role;

-- Table-level revocation does not remove independent column grants.
revoke all privileges (
  id, country_code, order_id, payment_id, supplier_settlement_id,
  entry_type, account_code, direction, currency, amount_minor,
  idempotency_key, description, created_at
) on table public.financial_ledger_entries
  from public, anon, authenticated, service_role;

grant select, insert on table public.financial_ledger_entries to service_role;
