# Supplier-level evidence ledger — schema and security proposal

**Status:** design proposal only; not an executable migration.
**Scope:** ZEEMARK-LB first, compatible with ZEEMARK-EGY.
**Decision boundary:** evidence collection, supplier qualification, approval, product publication and commercial actions remain separate.

## 1. Why a separate ledger is needed

The existing schema already has:
- `public.suppliers`: one supplier record per country.
- `public.supplier_offer_snapshots`: append-only, product/offer-scoped observations.
- `public.supplier_catalogue_import_batches` and `supplier_catalogue_import_rows`: supplier catalogue intake.
- `public.product_decision_events`: product decision history.

Offer snapshots cannot represent a supplier-level fact when the supplier has no product. Supplier scalar columns such as `ships_to_lebanon`, `supports_dropshipping`, `payment_terms` and `last_verified_at` also cannot preserve the source, capture time, confidence and review history for each individual field.

Do not create a second suppliers table, a second offer table, or repurpose `supplier_offer_snapshots`.

## 2. Proposed logical model

Introduce a supplier-only evidence ledger with three logical records. Exact physical names and constraints are subject to migration review.

### A. Capture run

One record represents one bounded evidence refresh or manual intake operation for one supplier and one country.

Suggested fields:
- `id` UUID primary key.
- `country_code` constrained to `LB` or `EG`.
- `supplier_id` with composite foreign key `(country_code, supplier_id) -> suppliers(country_code, id)`.
- `source_kind`: supplier-provided document/feed, authorized portal, permitted public page, or manual staff entry.
- `source_reference`: URL, document/feed reference, or internal evidence reference.
- `started_at`, `completed_at`; actor/service identity; run status.
- `run_mode`: dry-run or read-only capture. No mode may approve or publish.

A retry of the same run must reuse its run ID. This gives deterministic idempotency without suppressing a legitimate later observation.

### B. Supplier evidence observation (append-only)

One row represents one field-level claim or observation about one supplier.

Suggested fields:
- Identity: `id`, `country_code`, `supplier_id`, `capture_run_id`.
- Field: controlled `field_key` (for example `website_url`, `contact_email`, `ships_to_lebanon`, `supports_dropshipping`, `minimum_order_quantity`, `estimated_dispatch_days`, `shipping_methods`, `payment_terms`, `return_policy`, `supplier_type`, `country_of_origin`).
- Values: `raw_value` JSONB as received and optional `normalized_value` JSONB. Never replace the raw claim with a normalized value.
- Provenance: `source_kind`, `source_url` or `source_reference`, `observed_at`, `captured_at`, optional source publication/validity time, and a content/value fingerprint.
- Evidence class: `reported`, `observed`, or `estimated`. Verification is deliberately not an observation class: it is represented only by a separate human review event with decision `accepted_as_verified` and a required reviewer identity.
- `confidence` from 0 to 1, with a required method/reason; confidence alone never satisfies a hard gate.
- Every observation must carry its own source URL or source reference. A capture-run source reference alone is not enough to make a field-level observation independently traceable.
- Optional `expires_at` or `recheck_after`; freshness is field-specific.
- `created_at`.

Do not create fake evidence rows for unknown values. Unknown is represented by the absence of usable evidence and shown explicitly in the review summary.

### C. Evidence review event (append-only)

Review is a separate event stream so the observation itself is never rewritten.

Suggested fields:
- `id`, `country_code`, `supplier_id`, `evidence_observation_id`.
- `decision`: `accepted_as_verified`, `kept_as_reported`, `rejected`, or `needs_clarification`.
- `reviewed_by` required authenticated staff user, `reviewed_at`, reason/notes.
- Optional `supersedes_review_event_id` to make a later correction explicit.

The current review state is derived from the latest valid review event. A reviewer cannot make a supplier approved by accepting one evidence item; supplier approval remains a separate existing human workflow.

## 3. Evidence lifecycle and semantics

Keep these concepts distinct:

| Concept | Meaning |
|---|---|
| Evidence class | reported, observed, verified, estimated |
| Review decision | accepted as verified, kept as reported, rejected, needs clarification |
| Freshness | current, stale, expired, or unknown under a field-specific rule |
| Qualification gate | satisfied, failed, or unresolved based on the required evidence |
| Supplier status | existing supplier workflow status; changed only by authorized human action |

Rules:
1. Supplier statements remain `reported` until independently checked and accepted by an authorized reviewer.
2. Public-page observations remain `observed`; they do not prove supplier commitments such as MOQ, destination delivery, returns, or payment terms.
3. Estimates remain planning-only and never satisfy hard gates.
4. A missing field is unknown, not false, zero, or a negative qualification result.
5. A record-level `last_verified_at` must never be promoted into field-level provenance.
6. A newer unverified claim must never overwrite an older accepted verification. Both observations remain in history; the review projection identifies which evidence currently supports the field.
7. Volatile fields (stock, price, shipping availability and dispatch promise) require short, field-specific freshness windows. Legal identity, image rights and returns terms need their own review/expiry policies. Do not invent one global stale threshold.
8. Field-policy configuration should initially live in versioned application code, with tests. Do not create an editable policy table until there is a concrete administrative requirement.

## 4. Idempotency, correction and audit

- Each capture run has a stable UUID. Retrying the same run must not create duplicate observations.
- Add a unique constraint using country, supplier, run, field key and a deterministic evidence fingerprint.
- A later run may record a new observation, including an unchanged value, so freshness can be renewed without rewriting history.
- A changed source value creates a new observation; it does not update the old row.
- Corrections are new observations and/or review events with explicit references to the earlier record.
- Append-only triggers reject UPDATE/DELETE on observations and review events; grants also deny UPDATE, DELETE and TRUNCATE to application roles. Capture runs permit only one terminal status transition and cannot be deleted. Corrections are additive.
- Store a source URL/reference and a bounded excerpt or hash where permitted; avoid copying entire webpages or catalogues without a documented right and need.

## 5. Country isolation and security

- Every ledger table carries `country_code` and uses composite foreign keys to the supplier and parent records. A supplier ID alone is never a sufficient relationship.
- Constrain country values to `LB` and `EG`.
- Enable RLS; revoke all direct access from `anon` and `authenticated`.
- Grant only the minimum server-role operations needed. Observations and review events are append-only; capture-run lifecycle updates should be narrowly constrained.
- Every staff API call must validate JWT identity, trusted `app_metadata.role`, and trusted `app_metadata.country_code` before querying with service credentials. Never trust a request-body country code.
- A Lebanon staff session cannot read, write, summarize or infer Egypt supplier evidence, and vice versa.
- Keep supplier contact details and commercial terms staff-only. Do not expose evidence URLs, internal notes, supplier costs or confidence internals on public catalogue endpoints.
- Never store portal passwords, session cookies, API secrets, payment credentials or other authentication material in evidence rows.

## 6. Read model for the existing supplier review queue

The admin queue should combine:
- Existing supplier scalar values and supplier status.
- Latest usable evidence per field.
- Evidence class, source/reference, capture time and reviewer decision.
- Freshness based on the field policy.
- Explicit missing/unknown requirements and unresolved conflicts.

The read model must not write back to supplier scalar columns. The current scalar columns remain operational compatibility fields; future edits to them should be made only through an authorized human workflow with an audit trail.

The UI must label supplier-reported values as reported, not verified. It should show when no field-level source exists. It must not interpret a high completeness score as supplier quality or approval.

## 7. Collection boundary

Initial release should support manual evidence entry and a dry-run/read-only refresh preview from explicitly permitted sources only.

Permitted sources:
- Supplier-provided quotations, catalogues, feeds and written confirmations.
- Supplier portals ZEEMARK is authorized to access.
- Public pages only where collection and commercial reuse comply with applicable terms and law.

Prohibited:
- Login, CAPTCHA, paywall, rate-limit or access-control bypass.
- Scraping behind credentials not explicitly authorized for ZEEMARK.
- Automatic supplier outreach or messaging.
- Auto-approval, rejection, product creation/publication, purchase, payment, refund or settlement.
- Replacing verified evidence with unverified claims.
- Collecting supplier images/descriptions for commercial use without rights evidence.

Collection must be disabled by default until the schema, permissions, source policy and tests are reviewed.

## 8. Rollout sequence and acceptance criteria

1. Review this design against the deployed supplier schema and current Edge Function authorization model.
2. Agree the controlled field-key vocabulary, evidence semantics and field-specific freshness policy.
3. Write migration and PostgreSQL security tests on a feature branch only.
4. Test cross-country foreign keys, RLS/grants, append-only behavior, deterministic retry, new-run freshness, provenance preservation and reviewer audit.
5. Add a staff-only read endpoint and extend the existing review queue; do not create a duplicate queue.
6. Add manual evidence entry before any automated collection.
7. Enable a bounded read-only collector only after source permissions and operational limits are approved.

Acceptance requires:
- Unknown remains unknown; no missing-to-zero or missing-to-false coercion.
- Source/reference, observed/captured timestamps, evidence class and confidence are retained per field.
- Repeated retries are idempotent; later runs preserve observation history.
- Unverified evidence cannot replace accepted verification.
- LB and EG data are isolated at database and API layers.
- Browser roles cannot read or mutate ledger records.
- Supplier status and public products are unchanged by evidence capture.
- No external outreach, purchase, payment or publication is possible from this subsystem.

## 9. Explicit non-goals

This proposal does not authorize a migration, production schema change, deployment, source scraping, supplier contact, supplier approval, product approval, catalogue publication, purchase, payment, refund, settlement, paid infrastructure or changes to authentication/access-control policy.

**Recommended next implementation unit:** a disposable-database migration prototype plus security tests on a feature branch. Keep it unmerged and undeployed until reviewed.
