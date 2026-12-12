# Supplier evidence intake — Lebanon first

**Status:** intake contract and operator checklist; not a live importer.  
**Scope:** ZEEMARK LB now; schema and country-bound workflows must remain compatible with EGY later.

## Purpose

Capture supplier offers in a consistent, auditable format so ZEEMARK can compare the same product across suppliers, calculate a defensible landed-cost estimate, and distinguish supplier-reported popularity from actual Lebanese market demand.

An intake row is a lead, not an approval. Importing a row must never approve a supplier, create a published product, confirm stock, or make a customer-facing price live.

## Intake sources

Accept only sources ZEEMARK is authorized to use:

- Supplier-provided CSV, XLSX, XML, API/feed, catalogue, quotation or written confirmation.
- A supplier portal or marketplace account that ZEEMARK is authorized to access.
- Public pages only where collection and commercial reuse comply with the site's terms and applicable law.
- ZEEMARK's own first-party order and customer-behaviour data for market demand.

Do not bypass logins, CAPTCHAs, rate limits, paywalls or technical access controls. Do not use paid scraping services as a dependency. Do not copy product images or descriptions unless the supplier or rights holder has granted permission for ZEEMARK's intended commercial use. SHEIN listings and assets remain excluded until written commercial-use permission is obtained.

## Required row identity and provenance

Use `templates/supplier-offer-intake.csv`. One row represents one supplier's exact variant/offer for one country. Never merge two supplier offers into one row.

Required before a row can be considered for review:

- `country_code`: `LB` or `EG`; intake must be scoped to the authenticated country workspace.
- `supplier_name`, `supplier_reference`, `source_url`, `source_type`.
- `captured_at_utc` in ISO-8601 UTC format and `evidence_reference` (quotation number, feed row ID, supplier message reference, or file name + row).
- `product_title`, `supplier_sku` (or an explicit `not_provided` value), `variant`, and `currency`.
- `supplier_unit_cost` and whether that amount is current, quoted, or merely displayed.
- `minimum_order_quantity` as a numeric value. A missing MOQ is unknown, never assumed to be one.
- Separate values for product cost, freight, customs/duties, packaging and local delivery; unknown values stay blank, not zero.
- Evidence status for stock, ship-to-Lebanon, one-piece acceptance, image rights, product quality and category-specific compliance.

The importer must preserve the original source values and provenance. Normalization must not overwrite the raw row.

## Evidence classes

| Class | Meaning | Permitted use |
|---|---|---|
| verified | Direct, dated supplier confirmation or independently validated first-party evidence | May satisfy the matching review gate while still subject to freshness/expiry |
| reported | Supplier statement or quotation not independently validated | Display as reported; does not satisfy a hard gate unless a reviewer validates it |
| observed | Public listing/feed observation captured with source and timestamp | Candidate discovery and price/stock snapshot only |
| estimated | Explicit calculation or model estimate with inputs recorded | Planning only; never present as a supplier quote or confirmed market fact |
| unknown | No usable evidence | Gate remains blocked |

Supplier sales velocity belongs only in supplier-offer evidence. Market demand belongs in separate country-specific demand signals. A supplier saying “bestseller” does not establish that the item is a Lebanese bestseller.

## One-piece and supplier qualification gates

The product cannot be recommended for publication unless all applicable gates are satisfied:

1. Supplier identity and contact channel verified; supplier record approved by an authorized human.
2. Explicit supplier confirmation that one unit can be purchased (MOQ = 1). Do not infer from a marketplace filter or listing label alone.
3. Current stock confirmed for the exact SKU/variant, with timestamp and confirmation source.
4. Written confirmation that the supplier ships to Lebanon, including destinations, fees, delivery window and who handles last-mile delivery.
5. Product unit cost, currency and quote validity confirmed. Freight, duties, packaging, payment and return costs are separately recorded or explicitly marked unknown.
6. Image and description rights explicitly permit ZEEMARK's commercial display and advertising; retain the permission reference and scope.
7. Product-specific quality/specification evidence captured. Do not repeat unverified “hypoallergenic”, “316L”, “18K PVD”, medical, safety or performance claims as facts.
8. Applicable legal/compliance documents reviewed. Cosmetics and other regulated categories remain blocked until required Lebanese documentation/approvals are checked.
9. Returns, defects, substitutions, out-of-stock handling and supplier payment terms are documented.
10. A human reviewer records the decision and reason. Intelligence scores only prioritize review; they do not approve.

A gate may have a different evidence expiry period by field. Stock and price are volatile and must be reconfirmed close to publication and before order acceptance.

## Product matching and duplicate control

- Match first on GTIN/barcode where available, then manufacturer part number, brand + model, normalized title and category-specific attributes.
- Variant attributes (size, colour, material, finish, pack quantity) are part of identity where they change the item a customer receives.
- Do not merge visually similar items if material, dimensions, finish, pack contents or manufacturer identity differ.
- Keep one canonical master product only when identity is sufficiently supported; retain one country-scoped listing per supplier offer.
- Uncertain matches become duplicate-review candidates; do not auto-merge.

## Popularity and opportunity scoring

Keep three evidence streams separate:

1. **Supplier sales velocity:** units sold and measurement window supplied by the supplier or authorized feed; mark reported or verified.
2. **Market demand:** country-specific marketplace ranking, search trend, independent market research, or ZEEMARK first-party demand; store source, window and confidence.
3. **ZEEMARK performance:** actual ZEEMARK views, add-to-cart, checkout starts, orders, cancellations and returns; never count test traffic or uncompleted requests as sales.

Never convert missing values to zero. Missing demand evidence yields insufficient evidence, not a low-demand conclusion. Do not use supplier sales to claim local market demand.

## Landed cost and price comparison

Calculate landed cost only when inputs are available:

`landed_cost = supplier_unit_cost + international_freight + duties/taxes + packaging + handling + local_delivery_subsidy + payment_fee + returns_reserve`

Record the currency and exchange-rate source/time for every conversion. Keep estimated and confirmed costs separate. If an input is unknown, show an incomplete range or “not calculable”; do not silently assume zero.

Compare supplier offers for the same verified variant, destination country, shipping method, delivery promise and commercial terms. The cheapest unit price is not automatically the best offer.

## Import review states

- `received`: source file/offer captured; no validation yet.
- `parsed`: format understood; raw source preserved.
- `needs_clarification`: required field missing or contradictory.
- `candidate`: identity and basic offer fields are usable; gates remain open.
- `blocked`: one or more hard gates fail or evidence is prohibited.
- `ready_for_human_review`: all required evidence is present and current; still not approved.
- `approved`: only after authorized supplier/product review and existing publication checks.

The first implementation should be a staff-only, country-scoped import preview with row-level validation, duplicate suggestions and a downloadable error report. Commit/import must be a separate action from preview. No batch operation may approve or publish.

## Current production boundary

The existing intelligence schema is installed, but the production supplier candidates remain pending review and there are no product listings or evidence snapshots. This contract does not create supplier/product records or populate invented data. External supplier messages are not sent by this workflow.
