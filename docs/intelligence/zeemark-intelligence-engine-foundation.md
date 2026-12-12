# ZEEMARK Intelligence Engine — foundation

**Status:** First domain-logic slice implemented on `feat/intelligence-engine-foundation`.
**Scope:** Recommendation logic only. No supplier, product, order, payment, stock, or publication records are changed.

## Product model

Keep three concepts distinct:

1. **Master product** — canonical identity and normalized category-specific attributes (for example, material, finish, size, colour, model and variant).
2. **Supplier offer** — one supplier's exact SKU, price, MOQ, stock observation, delivery terms, image permissions, quality evidence and quote history.
3. **Country listing** — the country-specific offer decision, local price, eligibility, demand evidence and fulfilment rules for LB or EG.

A matching product from several suppliers should resolve to one master product with multiple supplier offers. Never merge variants merely because their titles look similar; use normalized attributes, GTIN/MPN when available, and reviewed duplicate candidates.

## Popularity signals must remain separate

- **Market demand:** observed orders where available, marketplace bestseller/rank signals, search trends and ZEEMARK customer behaviour.
- **Supplier sales:** supplier-reported orders or verified supplier order data.
- **Profitability:** verified landed-cost and selling-price economics.
- **Supplier reliability:** fulfilment, defect, cancellation and returns history.

A supplier bestseller claim is not evidence of Lebanese or Egyptian market demand. Each signal must retain source, observation time, country, measurement window and confidence. Supplier claims are labelled as reported, not verified.

## First scoring slice

The pure domain function `rankProductOpportunity` applies transparent weights:

| Signal | Weight |
|---|---:|
| Country market demand | 35% |
| Supplier sales velocity | 25% |
| Verified/estimated profitability | 25% |
| Supplier reliability | 15% |

Scores are normalized over available signals; confidence remains on a fixed 0–1 scale, so missing evidence is visible rather than silently treated as a positive signal. A product with no popularity evidence has no opportunity score.

The score is a prioritization aid, not a promise of sales or profit. LB and EG are scored independently.

## Hard gates

A recommendation cannot bypass any of these:

- supplier approved;
- one-piece purchase explicitly accepted (MOQ 1);
- shipping to the target country verified;
- current stock confirmed;
- applicable category compliance cleared;
- product image/resale rights verified.

A failed gate returns `blocked`, regardless of score. Passing gates only allows a recommendation for human review; it never approves a supplier or publishes a product automatically.

## Evidence lifecycle

`discovered → normalized → duplicate_review → offer_evidence_pending → qualified / watchlist / blocked → human_review → approved → country_published`

Supplier qualification remains a separate lifecycle from product and offer qualification. Every evidence observation should be timestamped and traceable to its source. Stale price/stock observations should expire according to source-specific freshness rules.

## Data model direction

Extend the existing country-bound catalogue without replacing it abruptly:

- `master_products`: canonical identity, normalized attributes, category taxonomy.
- `supplier_offers`: supplier, master product, exact SKU/variant, MOQ, cost, shipping, stock and rights/compliance state.
- `supplier_offer_snapshots`: append-only observed price, stock, orders/rank claims and source timestamps.
- `country_product_listings`: country-specific price, cost model, availability, demand score and publication state.
- `product_demand_signals`: source, country, metric, value, observation window, confidence and evidence URL/reference.
- `product_opportunity_scores`: component scores, weights/version, confidence, blockers and calculation timestamp.
- `product_decision_events`: reviewer, decision, evidence snapshot and audit trail.

Before migrations, map these concepts onto the current `products`, `suppliers`, `categories`, `product_price_rules`, `orders` and `order_items` constraints. Preserve current RLS, country isolation, staff-only cost access and audited product publication.

## Data-source policy

Prefer permitted supplier feeds (API, CSV, XML or documented portal export), written supplier confirmations and first-party ZEEMARK activity. Use public marketplace signals only where access and reuse are permitted. Do not bypass access controls, scrape prohibited sources, copy protected product images/descriptions, or infer sales from a listing's view count. Store evidence provenance and mark estimates clearly.

## Delivery sequence

1. Pure scoring and tests (this branch).
2. Backward-compatible database migration and RLS/security tests.
3. Staff-only intelligence read API and admin dashboard.
4. Supplier catalogue import adapters and evidence snapshots.
5. Country demand rankings and performance feedback from ZEEMARK orders.
6. Human review workflow; no automatic supplier approval or product publication.

## Current data limitation

The live production catalogue previously checked on 12 December 2026 had zero product records and 86 Lebanon supplier candidates awaiting review. Consequently, ZEEMARK cannot yet calculate genuine in-house bestsellers. The engine must show "insufficient evidence" until reliable demand and supplier data are collected.
