# Staff Supplier Evidence API

**Endpoint:** `staff-supplier-evidence` (Supabase Edge Function)  
**Method:** `GET`  
**Authentication:** Supabase user JWT required; gateway JWT verification enabled.

## Authorization and country isolation

The handler accepts only trusted signed JWT `app_metadata` claims:

- `country_code` must be `LB` or `EG`.
- `role` must be `catalog_admin` or `supplier_manager`.

The caller cannot select or override the country. Every supplier, observation and review query is filtered by the JWT country. The optional supplier ID narrows results within that country; it cannot broaden access.

## Query parameters

- `supplier_id`: optional UUID to inspect one supplier.
- `limit`: optional integer, defaults to 50 and is clamped to 1–100.

Malformed values return HTTP 400. Non-GET methods return HTTP 405.

## Response

Returns supplier summaries, field-level evidence observations, review history and the tracked field list. Each observation includes source reference, observation/capture timestamps, evidence class, confidence and confidence rationale. Each observation is paired with its latest review event when one exists. Supplier summaries report only fields represented in the returned page; they do not claim other fields have no evidence. The response flags when the bounded observation or review history reached its cap.

A supplier field with no observation remains unknown. Supplier-reported and estimated observations are not independently verified by this endpoint. A review event is evidence review only; it does not approve a supplier or publish a product.

The ledger enforces these integrity boundaries:

- Capture runs must be created in the `running` state and may transition only once to `completed` or `failed`.
- Every observation must include a non-empty source URL or source reference and a confidence rationale.
- Evidence observations and review events are append-only.
- A review event may supersede only a prior review event for the same evidence observation.
- Estimated observations cannot be accepted as independently verified.

## Safety

- Read-only GET endpoint; no evidence capture, review decisions, supplier approvals or product publication.
- Uses the server-side Supabase admin client only after JWT role/country checks.
- Service-role credentials never reach the browser.
- Response uses `Cache-Control: no-store`.
- The function depends on migration 0026 from the supplier evidence ledger prototype PR. Do not deploy until that migration is reviewed, merged and separately approved for deployment.
- No automated scraping, supplier outreach, portal login or commercial action is part of this endpoint.
