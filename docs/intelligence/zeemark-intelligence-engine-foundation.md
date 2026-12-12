# ZEEMARK Intelligence Engine — foundation

**Status:** Recommendation-only scoring, country-scoped evidence storage, staff read API, Google Ads Keyword Planner collector and supplier CSV preview are implemented in separate reviewed changes. The current product score is not yet populated from verified live supplier and product evidence.
**Scope:** Evidence collection and prioritization only. No automatic supplier approval, product publication, purchasing, customer charge, refund or settlement.

## Product model

Keep three concepts distinct:

1. **Master product** — canonical identity and normalized category-specific attributes (material, finish, size, colour, model and variant).
2. **Supplier offer / country listing** — the existing `public.products` row: one supplier's exact SKU, price, MOQ, stock, delivery terms, image permissions and quality evidence in one country.
3. **Country opportunity** — the evidence-based score and review decision for that listing in LB or EG.

A matching product from several suppliers can resolve to one master product with multiple supplier listings. Never merge variants merely because their titles look similar; use normalized attributes, GTIN/MPN when available, and reviewed duplicate candidates.

## Evidence must remain separate

- **Google Search demand (primary):** Google Ads Keyword Planner historical average monthly searches, with country geography, language, search network and metric window. Google Trends may add relative direction/seasonality when available.
- **Other market demand:** observed local market orders, marketplace rankings and ZEEMARK customer behaviour.
- **Supplier sales:** supplier-reported orders or independently verified supplier order data. This is not Lebanese or Egyptian demand.
- **Profitability:** verified landed cost, selling price and payment-cost economics.
- **Delivery:** verified destination delivery estimate and service confidence.
- **Supplier reliability:** fulfilment, defects and cancellations.
- **Returns:** verified policy and observed return experience.

Google Search is the largest individual component and must be present before a product can be recommended for human review. Keyword Planner estimates must retain geography, language, date range, network and provider metadata. Google Trends is a relative search-interest index, not an absolute search count. Neither search interest nor supplier-reported sales proves a completed purchase.

## Transparent opportunity score

The pure domain function `rankProductOpportunity` applies these weights:

| Signal | Weight |
|---|---:|
| Google Search demand | 35% |
| Other local-market demand | 10% |
| Supplier sales | 5% |
| Profitability | 25% |
| Delivery | 10% |
| Supplier reliability | 10% |
| Returns | 5% |
| **Total** | **100%** |

The opportunity score is normalized over available components. Confidence remains on a fixed 0–1 scale, so missing evidence lowers confidence instead of silently inflating it. A product with no popularity evidence has no opportunity score. A product without Google Search evidence cannot receive `recommend_for_human_review`, even if supplier sales or other signals are strong.

The current threshold for a recommendation is a score of at least 65 and confidence of at least 0.60. This is a prioritization aid, not a promise of sales or profit. LB and EG are scored independently.

## Hard gates

A recommendation cannot bypass any of these:

- supplier approved;
- exact-SKU one-piece purchase explicitly accepted (MOQ 1);
- shipping to the target country verified;
- current stock confirmed;
- applicable category compliance cleared;
- product image/resale rights verified;
- returns policy verified;
- complete landed-cost model verified, including supplier cost, shipping, handling, payment fee and local selling price.

A failed gate returns `blocked`, regardless of score. Passing gates only allows a recommendation for human review; it never approves a supplier or publishes a product automatically.

## Evidence lifecycle

`discovered → normalized → duplicate_review → offer_evidence_pending → qualified / watchlist / blocked → human_review → approved → country_published`

Supplier qualification remains a separate lifecycle from product and offer qualification. Every evidence observation must be timestamped and traceable to its source. Stale price and stock observations must be treated as unknown according to source-specific freshness rules.

## Existing data model

The intelligence layer extends the current country-bound catalogue; it does not create duplicate supplier-offer or country-listing tables:

- `master_products`: canonical identity, normalized attributes and category taxonomy.
- `public.products`: existing country-specific supplier listings, optionally linked to a master product.
- `supplier_offer_snapshots`: append-only observed price, stock, supplier sales claims and source timestamps.
- `product_demand_signals`: append-only country market-demand observations.
- `google_search_demand_observations`: country, keyword, language, geography, metric window, provider and search-volume provenance.
- `product_opportunity_scores`: versioned component scores, confidence, blockers and calculation timestamp.
- `product_decision_events`: reviewer, decision, evidence snapshot and audit trail.
- `supplier_catalogue_import_batches` / `supplier_catalogue_import_rows`: staff-only CSV intake; rows remain pending review and do not create live products.

Preserve current RLS, country isolation, staff-only supplier cost access, append-only evidence history and audited product publication.

## Data-source policy

Prefer permitted supplier feeds (API, CSV, XML or documented portal export), written supplier confirmations and first-party ZEEMARK activity. Use public marketplace signals only where access and reuse are permitted. Do not bypass access controls, scrape prohibited sources, copy protected product images/descriptions, or infer sales from a listing's view count. Store evidence provenance and mark estimates clearly.

## Delivery sequence

1. Pure scoring and unit tests.
2. Country-scoped evidence tables, RLS/security tests and production verification.
3. Staff-only intelligence read API and admin dashboard.
4. Google Search evidence collection and supplier catalogue import preview.
5. Supplier quote/stock confirmation and country demand rankings.
6. Human review, then explicit supplier/product approval and publication.
7. Learn from actual ZEEMARK orders, cancellations, defects and returns to recalibrate weights.

## Current data limitation

The last verified Lebanon production catalogue snapshot had zero published product records and supplier candidates awaiting review. Therefore ZEEMARK cannot yet calculate genuine in-house bestsellers. The engine must show `insufficient_evidence` until reliable demand, supplier, cost and fulfilment data are collected.
