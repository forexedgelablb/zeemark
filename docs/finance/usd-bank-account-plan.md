# ZEEMARK USD banking structure — Lebanon

Status: approved architecture; bank accounts not yet opened.

## Decision

ZEEMARK-LB will target two USD-denominated business accounts in the legal name of the ZEEMARK operating entity:

1. **USD Operating Account** — designated settlement destination for the licensed payment service provider (PSP), subject to PSP and bank approval. Used for customer-payment settlement, supplier payouts, approved refunds, courier/logistics payments and operating expenses.
2. **USD Reserve Account** — separate account for retained earnings, refund/chargeback reserves and working capital. Not a checkout settlement destination. Transfers into and out of this account require recorded treasury instructions and authorized approval.

Do not use a personal account for marketplace settlement where a business account is available and required by the bank/PSP.

## Money movement

1. Customer pays at ZEEMARK checkout through the contracted licensed PSP.
2. PSP captures the payment and later settles net funds to the ZEEMARK USD Operating Account.
3. ZEEMARK reconciles gross payment, PSP fees, refunds and net bank credit against the PSP settlement report.
4. Funds remain allocated in the ZEEMARK ledger to supplier payables, refunds/chargebacks, fees, taxes and available platform margin.
5. A supplier payable becomes eligible only when the supplier order is accepted under approved written post-payment terms and the relevant customer funds have cleared into the operating account.
6. Supplier payout is separately approved and sent from the operating account; the bank transfer reference is recorded.
7. A policy-defined reserve transfer may move available retained funds to the USD Reserve Account. Never transfer funds needed for due supplier settlements, refunds, chargebacks or taxes.

## Account opening and provider acceptance checklist

Before selecting a bank, obtain written answers to all of the following:

- Can the bank open and maintain a USD business account for the actual legal entity and its beneficial owners?
- Are incoming USD credits classified and available as fresh/transferable USD? What exact restrictions or fees apply?
- Can the account receive settlements from the shortlisted licensed PSP, with the legal account holder name matching the ZEEMARK merchant account?
- Can it send USD transfers to Lebanese suppliers and overseas suppliers? Ask about correspondent/intermediary banks, SWIFT fees, minimums, limits, cut-off times and rejected-transfer fees.
- Does it provide reliable online banking, downloadable statements and transaction references?
- What company, beneficial-owner, source-of-funds, tax and business-activity documents are required?
- Are there minimum balances, monthly charges, account maintenance fees or restrictions on e-commerce/marketplace activity?

Ask the PSP separately:
- Does it onboard a Lebanon-incorporated marketplace for online card acceptance?
- Which settlement currencies and Lebanese banks are supported?
- Can settlement be made to the ZEEMARK USD Operating Account?
- What are processing fees, settlement timing, rolling reserves, chargeback rules, refund fees and payout minimums?
- Does the PSP permit a marketplace that collects customer funds and separately pays third-party suppliers? Are split settlement or marketplace-specific underwriting requirements imposed?

## Financial controls

- The Operating and Reserve accounts must be separate bank accounts, not merely labels in a spreadsheet.
- Keep a double-entry, append-only transaction ledger in the ZEEMARK application.
- Reconcile PSP settlement reports to bank credits before marking funds as cleared.
- Reconcile every supplier payout to an approved supplier payable and bank transfer reference.
- Refunds and chargebacks must be reserved before calculating distributable profit.
- No supplier payment based only on a browser redirect or checkout success page; use verified PSP server-side webhooks and bank settlement reconciliation.
- Use idempotency keys to prevent duplicate order, webhook, refund or payout processing.
- Require human approval for supplier payout initiation until controls and bank/PSP integrations have passed end-to-end tests.
- Never store full bank account numbers, login credentials, card PAN/CVV, PSP secrets or banking tokens in application tables or source control. Store only provider references and masked account suffixes where necessary.

## Important limitation

The two-account structure is an internal ZEEMARK treasury design. It does not itself authorize ZEEMARK to hold client funds or operate a payment service. The licensed PSP/bank must confirm the permitted marketplace flow and regulatory responsibilities before live customer payments are accepted. Obtain Lebanese legal/accounting advice on the entity, tax, consumer protection, payment-services and customer-funds treatment.

## Current implementation status

- [x] Decision recorded: two USD business accounts, operating and reserve.
- [x] Backend-only treasury account metadata registry added to Supabase.
- [x] Registry stores role, currency, bank name, masked suffix, status and verification metadata only.
- [ ] Legal entity and beneficial-owner documentation confirmed.
- [ ] Bank selected and accounts opened.
- [ ] Fresh/transferable USD status confirmed in writing.
- [ ] PSP selected and merchant underwriting approved.
- [ ] PSP settlement to operating account tested.
- [ ] Supplier post-payment agreements signed.
- [ ] Supplier payouts and reserve transfers tested end-to-end.
