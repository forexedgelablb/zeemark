# Order profitability integration plan

Status: schema review complete; domain calculator and a staff-only manual scenario planner are implemented. Live order persistence/integration remains outstanding. This document maps the merged `calculateOrderContribution` domain helper to the existing Lebanon order model.

## Verified production state

- `orders`, `order_items`, `payments` and `supplier_payment_terms` each currently contain zero rows.
- These financial/order tables have RLS enabled and browser roles revoked; trusted server-side functions use `service_role`. Do not query or mutate them directly from browser code.
- `create_guest_order_request` is an atomic order-request function, not a payment capture. It creates an order in `awaiting_supplier_confirmation` and explicitly does not capture payment.
- `supplier_payment_terms` defaults to `after_customer_funds_cleared`, but approval requires a written agreement URL, approver and approval timestamp. No supplier payment terms are approved or recorded.
- `payments.processor_fee_minor` stores the actual processor fee in minor units when available.
- `order_items` stores quantity, supplier unit cost, retail unit price and a per-item `delivery_cost_minor` snapshot. The exact business meaning of that product delivery field must be confirmed before using it as supplier dispatch or courier cost.

## Existing-to-calculator mapping

| Calculator input | Existing source | Integration decision |
|---|---|---|
| Currency | `orders.currency` | Use order currency; all item currencies must match. |
| Merchandise revenue | `orders.subtotal_minor` | Use merchandise subtotal before discounts and shipping. |
| Customer shipping charged | `orders.shipping_minor` | Treat as pass-through recovery, not merchandise revenue. |
| Discounts | `orders.discount_minor` | Apply to merchandise revenue; confirm checkout discount semantics before mapping. |
| Supplier cost | Sum of `order_items.supplier_unit_cost_minor × quantity` | Use immutable order-item snapshots, not today's product cost. |
| Supplier dispatch | Not clearly separated | Add an explicit order-level cost input or document how supplier dispatch is captured. |
| Duties/taxes absorbed | Not stored at order level | Add a nullable order-level input; never default unknown to zero. |
| Packaging/handling | Not stored | Add a nullable order-level input; never default unknown to zero. |
| Courier cost | Not clearly separated from product `delivery_cost_minor` | Add an explicit order-level courier cost after confirming the current field's meaning. |
| Processor fee | `payments.processor_fee_minor` | Use actual captured fee when present; do not infer from a default zero on a pending payment. |
| Returns/failed-delivery reserve | Not stored | Add a nullable order-level reserve or approved country/category rule. |
| Customer-acquisition cost | Not stored | Add a nullable order-level CAC; zero only when verified organic/no paid acquisition. |
| Target contribution margin | Country/category policy | Keep as an explicit versioned rule, not a hardcoded guess. |

## Available manual planning tool

- Staff-only route: `/admin/profitability`.
- Requires the trusted `catalog_admin` role for the configured country.
- Accepts manually entered scenario inputs, blocks missing costs, and displays contribution before/after CAC and break-even CAC.
- Inputs are not persisted or sent to Supabase. It does not read or change live orders, approve suppliers, publish products or collect payment.

## Required next implementation

1. Confirm the exact semantics of `products.delivery_cost_minor` and `order_items.delivery_cost_minor` from the staff product form and product approval workflow.
2. Design a server-only order-profitability snapshot table or nullable order-level cost fields. Keep missing cost inputs as NULL so the calculator returns blockers rather than false profit.
3. Record the calculation version, currency, inputs, outputs, target margin, calculated timestamp and staff actor for auditability.
4. Use the actual `payments.processor_fee_minor` after capture. Before capture, use a provider-specific estimate only when the provider's written fee schedule is known.
5. Calculate from immutable order-item snapshots and verified supplier/courier quotes. Keep customer shipping outside merchandise revenue and offset courier expense only up to the actual courier cost.
6. Add a staff-only profitability panel that shows contribution before/after CAC, break-even CAC, missing inputs and target-margin status.
7. Do not allow a profitability label of “positive” while any required input is missing. Do not automatically reject or change a customer order without a reviewed operational policy.
8. Create the database migration using the Supabase CLI migration workflow, run local SQL tests, then apply to production only after the schema and access review. Maintain the existing service-role-only boundary and do not add blanket RLS policies.

## Current blockers

- No real customer orders or captured payments exist to validate the mapping.
- No supplier has approved written payment terms or a verified one-piece fulfilment agreement.
- Courier prices and supplier-pickup charges are still being quoted.
- Whish Money has acknowledged the marketplace/payment enquiry (ticket 2456733), but has not confirmed marketplace eligibility, gateway fees, card acceptance, settlement or supplier payout support.
- Therefore the calculator is merged and tested, but the live system does not yet calculate or enforce order profitability.
