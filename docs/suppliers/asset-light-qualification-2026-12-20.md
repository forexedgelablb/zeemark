# Lebanon asset-light catalogue qualification — 20 December 2026

Owner direction; design and qualification policy, not proof of contracts, current production data, legal approval, or authorization to publish.

## Commercial gates

- No owned stock or advance supplier payment; exact SKU must permit one-piece fulfilment.
- Customer pays actual delivery; supplier prepares and packages at its own expense. Enter zero ZEEMARK packaging/dispatch cost only when written terms support it.
- Supplier settlement follows successful delivery AND actual collection; online payment through a licensed partner only. No live payment, settlement, order placement or publication is authorized by this document.
- Supplier-caused failure/defect/return liability must be allocated in writing. Customer refusal, non-supplier failed delivery, reverse shipping and refund fees remain unresolved; do not enter a zero reserve by default.
- No unauthorized subscription, marketing expense or financial commitment.

## Per-SKU evidence

Record independently: country, supplier identity, exact SKU/EAN and variant, source and observed timestamp, current quote validity, USD unit cost and applicable taxes, stock, MOQ, supplier packing/dispatch, delivery zones/fees/SLA, liability and return/warranty terms, settlement timing, licensed payment fees, image rights; record competitor exact SKU retail and delivery separately. Compare delivered totals for the same destination, availability and terms. Alternatives are not exact matches. Preserve missing fields as unknown rather than inferred zero. Seek 5–10 competing offers where available; do not invent evidence or treat retail as a trade quote.

Maintain the 60 pilot IDs and broad research universe (at least 11,000 candidates, not a publication target), across the user's categories. Restricted or unsafe items remain on hold until relevant compliance and provider eligibility are confirmed. Research intake remains draft only.

## Margin calculation

Use the existing `packages/catalog-data/src/order-contribution.ts` calculator for staff scenarios. Customer delivery recovery offsets actual courier expense and is not merchandise revenue. Processor fees may apply to the full collected amount, including delivery; enter actual contractual fee basis when supported by the calculator, otherwise mark unsupported/unknown. Do not default payment fees, CAC, reserves, or target margin. Gross merchandise spread is net merchandise revenue minus supplier merchandise cost; it excludes other variable costs and is not verified contribution or net operating profit. Evaluate both dollar contribution and percentage. Any target remains provisional until management approves it. Missing cost inputs block contribution; do not promote a product on gross spread alone.

## Progress reporting

Separate discovered, exact-priced, RFQ sent, written quote received, commercial conditions confirmed, contribution calculable, reviewed and approved. Quote-based scenarios are not realized sales. Report missing information and evidence links/timestamps; do not commit confidential supplier quotes or customer information to Git.

## Release boundary

No schema, runtime, payment settings, Auth permissions, flags or production changes. Regression tests explicitly exercise customer-paid delivery, supplier-paid packing, prepaid payment fees and unresolved liability. The example zero fees/reserves are synthetic, not real commercial assumptions. Main auto-deploys; do not merge without release authorization.
