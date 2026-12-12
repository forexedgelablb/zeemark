# Staff Intelligence API

**Endpoint:** `staff-intelligence` (Supabase Edge Function)  
**Method:** `GET`  
**Authentication:** Supabase user JWT required; `verify_jwt = true`  
**Status:** Implemented in GitHub branch; not deployed.

## Authorization

The handler accepts only trusted JWT `app_metadata` claims:

- `country_code` must be `LB` or `EG`.
- `role` must be `catalog_admin` or `supplier_manager`.

The request cannot choose or override its country. The handler filters every country-scoped query using the JWT country. It never uses user-editable metadata for authorization.

## Query parameters

- `decision`: optional allowlisted value: `recommend_for_human_review`, `watchlist`, `insufficient_evidence`, or `blocked`.
- `limit`: optional integer, defaults to 50 and is clamped to 1–100.

Unknown decisions and malformed limits return HTTP 400.

## Response

Returns the newest opportunity score per product listing, limited to the requested page size, with:

- Product and supplier details for the caller's country.
- The latest supplier offer snapshot (including source, verification status, stock, cost, sales window and evidence provenance).
- Country-specific market demand evidence associated with the canonical master product.
- Score, confidence, component scores, decision and hard blockers.

Supplier sales snapshots and market-demand signals remain separate fields and are never combined into a single unqualified popularity claim.

## Safety

- Read-only endpoint; it does not approve suppliers, confirm stock, create products, publish listings or change scores.
- Internal supplier costs and evidence are returned only to authorized staff through the server-side Supabase admin client.
- Service-role credentials never reach the browser.
- Country scope is enforced from the signed JWT claim, not from query parameters.
- Endpoint deployment is intentionally held until migration 0022 is installed and verified in an isolated Supabase environment. Deploying it earlier would make its new-table queries fail.

## Verification

The query parser has unit tests for defaults, supported decisions, bounded limits and invalid filters. Standard CI typechecks the Edge Function and runs the package test suite.
