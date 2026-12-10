# ZEEMARK-LB — customer ordering and checkout design

**Status:** implementation specification; not a live checkout.
**Country:** Lebanon (LB) only.
**Payment brand:** ZEEMARK PAY is the customer-facing checkout, payment-status and transaction-ledger layer. A licensed payment processor/acquirer remains responsible for regulated card processing and custody/settlement of funds.

## 1. Customer journey

1. Discover — customer browses only approved, in-stock products with valid content rights and a verified Lebanon delivery route.
2. Product detail — show SKU/variant, material/specification claims, availability timestamp, customer price, delivery estimate, delivery charge and applicable customs/tax disclosure.
3. Cart — customer selects variant and quantity. Revalidate current publication status, stock timestamp, country and price before checkout.
4. Customer details — collect only necessary contact and delivery information; validate Lebanese delivery address and serviceability.
5. Delivery quote — calculate from a confirmed route and disclose who pays import charges. If a reliable quote or importer-of-record arrangement is missing, block checkout rather than invent a fee.
6. Review — show item subtotal, delivery, taxes/duties where determinable, discounts, total currency and return/cancellation terms. Customer explicitly confirms.
7. Payment — after legal, bank and PSP approvals, redirect to or embed the PSP's hosted/tokenized payment page. ZEEMARK must never collect or store PAN, CVV or raw card credentials.
8. Confirmation — create a pending order before payment initiation; mark it paid only from a verified server-side PSP webhook or trusted PSP status lookup. A browser redirect alone is not proof of payment.
9. Supplier acceptance — create a supplier order only after captured payment, supplier approval, written approved payment terms, Lebanon shipping capability, dropship capability and fresh stock confirmation. Require a human approval action for the initial pilot.
10. Fulfilment — record supplier acceptance, tracking, export/import milestones, last-mile handoff, delivery proof and exceptions. Notify the customer at meaningful state changes.
11. Close or resolve — delivered orders become eligible for normal completion. Cancellations, failed delivery, returns, refunds and disputes remain explicit states with an audit trail.

## 2. Checkout is blocked unless all release gates pass

- Legal entity and business activity are registered/approved for the intended operation.
- Bank settlement account is opened in ZEEMARK's legal name and approved by the PSP.
- PSP confirms in writing that it accepts ZEEMARK's marketplace model, including collection for goods fulfilled by third-party suppliers and onward supplier settlement.
- Product and supplier are approved for the exact SKU, variant and route.
- Stock is freshly confirmed; customer-facing content is authorized for use.
- Lebanon shipping, importer of record, Incoterm, customs responsibility, charges and last-mile process are documented.
- Customer terms, privacy notice, shipping/customs disclosure, returns/refunds and support route are reviewed.
- Payment webhooks, idempotency, reconciliation, refund handling and operational monitoring pass sandbox tests.

Until then, the website may support browsing, internal test carts and non-binding interest capture only. Do not accept customer payments, claim an order is confirmed, or send a supplier purchase instruction.

## 3. Order and payment states

### Order
`draft → awaiting_payment → payment_pending → paid_pending_supplier → supplier_accepted → preparing → dispatched → in_transit → delivered → completed`

Exception paths:
- `payment_failed`, `payment_expired`
- `supplier_rejected`, `stock_unavailable`
- `cancel_requested`, `cancelled`
- `delivery_exception`, `delivery_failed`, `return_requested`, `returned`
- `refund_pending`, `partially_refunded`, `refunded`
- `disputed`, `chargeback`

Every transition records actor/source, timestamp, reason, correlation/idempotency key and relevant external reference. Invalid transitions are rejected; state changes are not inferred from customer-facing page visits.

### Payment
`created → requires_action → authorized → captured → settlement_pending → funds_cleared`

Failure/reversal states include `failed`, `voided`, `refund_pending`, `partially_refunded`, `refunded`, `disputed`, and `chargeback`. Authorization is not capture; capture is not bank settlement; a PSP payout notice is not bank reconciliation. Supplier payout eligibility requires cleared bank funds and approved written supplier terms.

## 4. Money movement and ZEEMARK PAY ledger

1. Customer pays through the licensed PSP.
2. ZEEMARK records PSP transaction IDs, gross amount, currency, fees, status and webhook evidence in the private payment record.
3. PSP settlement is reconciled against the ZEEMARK Operating USD account; only reconciled cleared funds are available for allocation.
4. The ledger allocates gross customer receipt, PSP fees, delivery/import charges, taxes or liabilities where applicable, supplier payable, ZEEMARK margin and refund/chargeback reserve as separate entries.
5. Supplier payable is created only under approved written terms and after the order reaches the agreed release milestone. Initial pilot payouts require human approval.
6. Reserve balances are not treated as distributable profit. Refunds, disputes, tax liabilities and delivery exceptions are accounted for before releasing margin.

ZEEMARK PAY is not a licence to act as a payment service provider. It is the brand and software layer around checkout, transaction records, reconciliation and operational controls; licensed partners perform regulated payment processing and settlement.

## 5. Data boundaries

- Public storefront: approved product content, customer prices, category data and customer-facing availability/delivery statements only.
- Customer records: minimum required contact and delivery details; access restricted to authorized support/operations roles.
- Supplier records: legal identity, contacts, source SKU, private cost, terms, shipping evidence and qualification status; never public.
- Payment records: PSP references, amount/currency, status, fees and reconciliation evidence; no raw card credentials.
- Ledger and treasury: private backend-only records; no browser access.
- Country isolation: Lebanon customers, orders, PSP credentials, suppliers, ledger and bank records stay in the LB environment. Egypt is a separate later deployment and legal/financial setup.

## 6. Required operational controls

- Server-side schema validation for every request and webhook.
- PSP webhook signature verification, replay protection and idempotent processing.
- Unique order reference and idempotency key for payment creation/capture/refund.
- Price, stock, supplier status and delivery route revalidation immediately before payment.
- No supplier dispatch on authorization alone; require captured payment and approved terms.
- No supplier settlement until funds are reconciled as cleared and the supplier order meets the approved release condition.
- Dual control / human approval for supplier purchases, refunds, payout changes and manual ledger adjustments.
- Immutable event/audit history for financial and order-state changes.
- Reconciliation report for PSP transactions, bank credits, refunds, fees and supplier settlements.
- Customer-facing failure and support path for payment timeouts, duplicate callbacks, stock changes and delivery exceptions.

## 7. Implementation sequence

1. Build and test cart/checkout domain validation without connecting a payment provider.
2. Add customer identity, address and shipping-quote interfaces; keep payment disabled.
3. Implement order creation and event/state transition APIs with idempotency and audit events.
4. Build staff order queue and supplier acceptance workflow with human approval.
5. Add PSP sandbox adapter only after a candidate partner confirms the marketplace model and required integration method.
6. Test webhook replay, duplicate payment attempts, settlement reconciliation, cancellation, partial/full refunds and disputes using sandbox transactions.
7. Enable live payment only after incorporation, bank/PSP approvals, legal review, delivery proof and explicit founder go-live approval.

## 8. Current truth

- The public catalogue is live, but no products or suppliers are approved/published.
- Private order/payment/settlement/ledger database foundations exist.
- A country-scoped browser cart is implemented: it stores product IDs and quantities, reconciles against currently published products, and re-reads current effective prices. It is non-binding and does not reserve stock or create an order.
- Customer details capture, server-side order creation, customer order management, PSP integration and live payments are not implemented.
- The founder reports that M.E.M. SARL has an existing company bank account; its holder, authority, currency and suitability for ZEEMARK marketplace settlement have not yet been independently verified. No ZEEMARK settlement account or PSP is approved, and no supplier payment terms or delivery contract are confirmed.
- No customer money is being accepted and no supplier payout is active.
