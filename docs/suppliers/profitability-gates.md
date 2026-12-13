# ZEEMARK Lebanon profitability gates

Status: operating standard for the Lebanon pilot. This document is a decision framework, not evidence that any supplier or product is currently profitable.

## 1. Measure contribution, not markup

A product is not profitable merely because its retail price is higher than its supplier price. Calculate the economics at the order/basket level:

`Order contribution = merchandise revenue - merchandise discounts - supplier item cost - supplier dispatch/freight - duties/taxes absorbed - packaging/handling - max(0, courier cost - customer shipping collected) - payment fees on the full checkout amount - expected returns/failed-delivery cost - variable customer-acquisition cost.`

Customer-paid shipping is treated as a pass-through, not merchandise revenue. It offsets courier cost only up to the actual courier cost; any excess is not counted as product contribution. Percentage payment fees are calculated on the full amount charged, including shipping.

Then:

`Operating profit = total order contribution - allocated fixed operating costs.`

Keep customer shipping charged separately where the courier cost is a pass-through. Offer free delivery only when the basket's contribution after all variable costs remains above the approved minimum.

## 2. Separate product margin from order economics

The `calculateSellingPrice` function calculates a gross-margin price after its captured landed-cost inputs and payment fees; it does not include customer-acquisition cost (CAC) or allocated fixed overhead. The new `calculateOrderContribution` domain function in `packages/catalog-data/src/order-contribution.ts` evaluates order/basket contribution after discounts, supplier costs, shipping recovery, payment fees, returns/failed-delivery reserve and CAC. It does not include allocated fixed company overhead. A staff-only manual scenario planner is available at `/admin/profitability`; it does not read or persist live order records. Therefore:
- A selling-price result is a **gross-margin price**, not a guarantee of net profit.
- Use `calculateOrderContribution` with actual basket/order data before describing an order as profitable.
- Keep CAC as an order-level input; one ad conversion may generate a multi-item basket.
- Record actual order outcomes later so expected returns, failed-delivery and CAC assumptions can be calibrated.
- The manual planner is a scenario tool, not an automated order approval gate. Do not label live orders profitable until order-cost data is integrated and persisted.

## 3. Basket and delivery rules

- Obtain written destination-specific courier rates and service levels before setting a delivery charge or free-shipping threshold.
- For local jewellery leads such as Poshewix, public pages currently show USD 3 Beirut / USD 4 outside Beirut and conflicting free-delivery thresholds (USD 40 vs USD 50). These are public consumer terms, not ZEEMARK trade terms; get a written quote before pricing.
- Low-ticket single items must not silently absorb a USD 3–4 courier cost. Use customer-paid shipping, multi-item bundles, add-ons or a basket threshold supported by real contribution calculations.
- Model failed delivery and return cost on a per-order basis, including reverse logistics and any non-refundable processor fee.
- Do not use a supplier's consumer retail price as ZEEMARK's supplier cost.

## 4. Supplier qualification gates

A supplier can move from lead to approved only after written evidence for:
1. Legal business identity and authorized reseller access.
2. Exact SKU, variant, material/specification and current stock.
3. MOQ one for the exact item and size/colour combination.
4. Unit reseller price and currency, price validity, and any volume tiers.
5. Direct-to-customer dispatch, destination coverage, delivery fee and SLA.
6. Neutral packaging and no supplier marketing inserts unless agreed.
7. Permission to use product images, descriptions and brand assets.
8. Defect, wrong-item, return, cancellation and failed-delivery responsibility.
9. Payment timing that does not force ZEEMARK to pre-purchase inventory, unless separately approved.
10. A sample or other quality-verification route appropriate to the product.

A public wholesale claim, MOQ badge, directory listing or email response alone does not pass these gates.

## 5. Category-level launch posture

- **Jewellery/accessories:** first operational test category because products are usually compact and easier to bundle. Still require material proof, exact SKU stock, image rights and viable order value.
- **Lingerie/underwear:** source actively to fill the catalogue gap. Prioritise reliable size/colour availability, hygienic return rules and bundle economics; size exchanges can erase margin.
- **Fashion/apparel:** hold until size/colour stock, return liability and fulfilment are clear.
- **Beauty/cosmetics:** compliance-gated. Verify product registration/labeling, batch/expiry, authenticity and relevant import requirements before listing.
- **Home/lifestyle:** evaluate weight, dimensions, breakage and courier surcharges before adding to the launch set.
- **Tech/electronics:** avoid early launch unless warranty, authenticity, returns and after-sales obligations are contractually clear.

## 6. Minimum evidence before a SKU can be called launch-ready

- Written supplier price and exact-SKU stock confirmation.
- Confirmed one-piece fulfilment and delivery quote for the customer's destination.
- Complete landed-cost fields and a price calculation.
- Basket-level contribution after delivery, payment fees, returns/failed delivery and CAC.
- Image/content rights and return/defect allocation.
- Human approval in the ZEEMARK review workflow.

Until these are documented, the SKU stays unpublished and no customer payment or supplier purchase is triggered.
