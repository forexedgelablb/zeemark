# ZEEMARK Intelligence Engine — database integration

**Status:** Migration and security contract prepared on `feat/intelligence-engine-data-foundation`. Not applied to production.

## Existing catalogue mapping

The production schema already has the correct country-specific listing primitive:

- `public.products` is a supplier-specific offer/listing for one country. It already carries the supplier, supplier SKU/reference, supplier cost, delivery cost, stock state, review state, source URL and image URL.
- `public.suppliers` is country-scoped and holds supplier qualification and MOQ/fulfilment fields.
- `public.product_price_rules` stores the customer-facing country price.
- Existing order tables snapshot the product, supplier and prices when a request is placed.

Therefore the intelligence layer does **not** create a second `supplier_offers` table or replace the storefront's `products` table. A nullable `products.master_product_id` connects multiple supplier/country listings to one canonical product identity.

## New data objects in migration 0022

| Object | Purpose | Write model |
|---|---|---|
| `master_products` | Canonical product identity, GTIN/MPN and normalized attributes across suppliers/countries | Server-managed; no deletion |
| `supplier_offer_snapshots` | Append-only observed supplier price, stock, shipping and supplier-reported/verified sales | Append-only |
| `product_demand_signals` | Country-specific market orders, marketplace rankings, search trends and ZEEMARK customer behaviour | Append-only |
| `product_opportunity_scores` | Versioned country/offer scores, confidence, blockers and recommendation | Append-only |
| `product_decision_events` | Evidence and human-review audit history | Append-only |

A supplier-reported sales figure is stored as a supplier-offer observation. It is never written into a market-demand signal. A supplier bestseller claim cannot become a Lebanese or Egyptian market bestseller without independent market evidence.

## Security model

- All new tables have RLS enabled.
- No direct table grants or permissive policies are provided to `anon` or `authenticated`.
- Server-side Edge Functions must authenticate the caller, verify `app_metadata.role` and `app_metadata.country_code`, validate the country against the request and then use the server credential.
- Supplier snapshots, demand signals, scores and decision events are append-only even for the application service role.
- Canonical master products can be inserted/updated by the server but cannot be deleted.
- The added `products.master_product_id` is not added to the storefront's column-level SELECT grants.
- No supplier/product approval, stock confirmation, publication, customer charge or settlement is performed by this migration.

## Rollout sequence

1. Review migration and security test in PR.
2. Apply to an isolated database that matches the current production migration history.
3. Run `database/tests/intelligence_engine_security.sql` and the existing database security tests.
4. Run Supabase security advisors and inspect all new grants, policies and foreign keys.
5. Only after the isolated checks pass, prepare a production migration release and read-back verification.
6. Add the staff-only intelligence API; the API must enforce role and country checks before using service-role access.
7. Add supplier import and evidence capture, then connect the scoring engine.

## Validation boundary

The repository's standard GitHub CI runs TypeScript typecheck, Edge Function typecheck, unit tests and application builds. This PR adds a dedicated PostgreSQL 16 workflow that applies migration 0022 to a disposable minimal ZEEMARK schema fixture and executes `database/tests/intelligence_engine_security.sql`. This verifies SQL syntax, the referenced schema contracts, RLS enablement and grants. It does not reproduce the full Supabase production migration chain or validate Edge Function authorization against live Supabase Auth. Before production rollout, the migration still requires review against a full isolated Supabase environment and a fresh security-advisor run.

The production schema currently has zero product rows and supplier candidates remain pending review. This foundation creates no fake catalogue data and cannot produce genuine bestsellers until verified evidence exists.
