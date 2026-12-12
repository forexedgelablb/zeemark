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
| Target-market demand | 30% | Independent country demand signals |
| Supplier sales | 10% | Supplier-reported or independently verified sales, kept separate |
| Profitability | 25% | Derived from net margin |
| Delivery | 10% | Verified delivery estimate and confidence |
| Supplier reliability | 15% | Fulfilment / defect / cancellation evidence |
| Returns | 10% | Observed return rate and confidence |

Weights are normalized over available components. Confidence is calculated separately; missing signals are listed and never filled with invented values. Supplier sales alone cannot be described as Lebanese or Egyptian market demand.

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

The function is implemented as pure domain logic with unit tests. It is not yet wired to live supplier records or product cards, and no supplier, offer, product or customer-facing listing is changed by running it. Production supplier evidence must be ingested through the staff-only intake and reviewed before the engine can produce meaningful live rankings.
