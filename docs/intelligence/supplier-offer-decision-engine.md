# Supplier offer decision engine

The supplier-offer comparison is a country-specific decision-support calculation. It compares an exact supplier SKU against a local selling price and a complete per-unit cost model.

## Cost model

All monetary inputs must first be converted into the same currency using an explicitly sourced FX rate. The engine never silently converts currencies or treats unknown costs as zero.

- Supplier unit cost
- Shipping cost allocated per unit to the destination
- Handling / fulfilment cost per unit
- Payment processing fee (basis points applied to local selling price)

`landed cost = supplier cost + shipping + handling`

`net profit = local selling price - landed cost - payment fee`

`net margin = net profit / local selling price`

Taxes, refunds, discounts, failed-delivery costs and any other material per-order costs must be included in the cost inputs before a commercial decision. The current function does not claim to model those automatically.

## Transparent score weights

| Component | Weight | Evidence |
|---|---:|---|
| **Google Search demand** | **35%** | Primary signal: Lebanon-specific Google Keyword Planner estimates and Google Trends direction/seasonality |
| Other local-market demand | 10% | Marketplace rankings, observed market orders and ZEEMARK customer behaviour |
| Supplier sales | 5% | Supplier-reported or independently verified sales, kept separate |
| Profitability | 25% | Derived from verified net margin |
| Delivery | 10% | Verified delivery estimate and confidence |
| Supplier reliability | 10% | Fulfilment / defect / cancellation evidence |
| Returns | 5% | Observed return rate and confidence |

Weights total 100% and are normalized over available components. Google Search is the largest individual component and is mandatory before an offer can be recommended for human review. Google Trends is a relative index (not absolute search volume); Keyword Planner estimates must retain their geography, language, date range and source metadata. Confidence is calculated separately; missing signals are listed and never filled with invented values. Supplier sales alone cannot be described as Lebanese or Egyptian market demand.

## Hard qualification gates

Any failed gate returns `blocked`, regardless of score:

- supplier is approved;
- exact offer explicitly supports one-piece ordering and MOQ is exactly 1;
- destination shipping is verified;
- stock is confirmed;
- applicable category compliance is cleared;
- product image and resale rights are verified;
- returns policy is verified;
- supplier cost, shipping cost, handling cost, payment fee and local selling price are verified;
- complete landed-cost inputs and local selling price exist.

A score of 65 or higher with confidence of at least 0.60 may be marked `recommend_for_human_review`. This is not approval, purchase authorization or publication.

## Droparabia

Droparabia is a supplier/fulfilment candidate for ZEEMARK-LB with status **Pending Evaluation**. Public catalogue and platform claims are not treated as verified SKU-level facts. No product is eligible until Droparabia confirms exact-SKU MOQ 1, stock, Lebanon delivery, per-unit costs, returns/failed-delivery terms, image rights and the required ZEEMARK checkout/fulfilment arrangement.

## Current limitation

The function is implemented as pure domain logic with unit tests. It is not yet wired to live supplier records or product cards, and no supplier, offer, product or customer-facing listing is changed by running it. Google data is not yet automatically collected; evidence must be captured with country, query/category, language, date range, source, metric and confidence before staff can use it in a ranking.
