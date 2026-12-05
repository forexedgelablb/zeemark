# ZEEMARK USD banking structure — Lebanon

Status: target treasury architecture; founder reports that M.E.M. SARL already has a bank account. Its account holder, currency treatment, e-commerce suitability and PSP settlement acceptance have not yet been document-verified.

## Decision

If M.E.M. SARL is confirmed as the ZEEMARK-LB operating entity, first assess its existing company bank account as the candidate USD Operating Account. Do not open duplicate accounts until the bank, Lebanese counsel/accountant and licensed PSP confirm the required structure. The longer-term target may include two USD-denominated business accounts in the legal name of the approved operating entity:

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
- [ ] Existing M.E.M. SARL bank account reviewed for account-holder name, active status, currency and legal-entity match.
- [ ] Bank confirms in writing that the existing account can support the intended e-commerce/marketplace activity and incoming licensed-PSP settlements.
- [ ] Determine whether an additional separate USD Reserve Account is required; do not duplicate the existing account unnecessarily.
- [ ] Any required additional account opened only after explicit approval.
- [ ] Fresh/transferable USD status confirmed in writing.
- [ ] PSP selected and merchant underwriting approved.
- [ ] PSP settlement to operating account tested.
- [ ] Supplier post-payment agreements signed.
- [ ] Supplier payouts and reserve transfers tested end-to-end.


## Initial Lebanon bank and PSP candidate screen — 4 December 2026

This is a public-information shortlist for enquiries, not an endorsement or confirmation of account opening or merchant acceptance.

### Banks to approach for written corporate USD terms

1. **Byblos Bank** — its published business account page advertises USD/LBP/EUR options, local and international transfers, online payment gateway/POS solutions, digital banking, and eligibility for fully registered companies and individual establishments. Ask specifically for a fresh/transferable USD business operating account and a separate reserve account; ask whether the same legal entity may hold two accounts and whether the PSP can settle into them.
2. **BLOM Bank — Business Plus** — its published Business Plus page says it is for businesses receiving incoming transfers from abroad or depositing cash banknotes in LBP or foreign currency; it advertises local/international transfers, eBLOM and USD 5 monthly account fees. Confirm fresh USD classification, outgoing supplier transfer fees and merchant settlement acceptance.
3. **SGBL — Business Fresh Account** — its published page describes business cashflow, supplier payments, customer receipts and international incoming/outgoing transfers. Obtain written fees, USD settlement details and online banking access.
4. **Bank Audi — Business External Account** — published information describes a business external account in major foreign currencies under BDL Basic Circular 150. Confirm current corporate onboarding, fees, account eligibility and exact transfer treatment directly with the bank.

### Payment provider candidate to approach

**MontyPay / Monty Finance SAL** publishes a Lebanon payment-gateway Key Facts Statement dated 21 October 2026. It states that merchants must be a duly registered entity or licensed individual; transaction and settlement currencies include USD and LBP; settlement cycle is transaction date + 2 days depending on where the settlement account is held; it lists local-card pricing of 2%, international-card pricing of 3.5%, supported digital-wallet pricing of 1.5%, USD 0.30 processing fee, USD 150 initial setup per domain and USD 35 monthly maintenance per domain. Payouts to MyMonty Business accounts are listed as free; payouts to bank accounts depend on acquiring-bank fees. The KFS mentions Whish Money as the supported Lebanese digital wallet at this stage.

These published charges may be too expensive for a no-cost pilot. Request a written quote, waivers or a low-volume pilot arrangement before committing. Crucially, obtain written approval that ZEEMARK's marketplace model—collecting customer checkout funds and then paying independent third-party suppliers—is permitted, and confirm the exact settlement bank/account-holder requirements.

### Regulatory boundary

The Banque du Liban Basic Circular No. 1 describes payment facilitator services (including payment gateways/third-party processors) as requiring prior BDL licensing for a non-bank institution. ZEEMARK's launch architecture therefore remains a merchant checkout and marketplace ledger integrated with a licensed PSP/acquiring partner; ZEEMARK will not itself hold itself out as an independent payment facilitator or process card data.

### Decision gate before opening

Do not select the bank based on product-page claims alone. Compare written answers from at least two banks and one PSP for: business onboarding; USD fresh/transferable status; PSP settlement acceptance; supplier SWIFT/local transfer costs; account fees; marketplace underwriting; chargebacks/refunds; payout timing; reserves/holds; and account-name matching. No application or paid setup should be initiated without the user's explicit approval.


## Existing M.E.M. SARL account update — 5 December 2026

The founder reports that M.E.M. SARL, the existing Lebanese company being assessed as ZEEMARK-LB's candidate legal operator, already has a bank account. This changes the sequence: evaluate the existing corporate account first rather than assuming a fresh account must be opened.

The following remain unverified until company-authorized bank confirmation is obtained: exact account-holder name, active status, available currencies, fresh/transferable USD treatment, incoming international/PSP settlement support, outgoing international supplier transfers, fees/limits, and the bank's acceptance of the intended e-commerce/marketplace activity.

If the bank and PSP approve the existing account as the operating settlement account, retain it as the primary account and assess whether a separate reserve account is necessary. The reserve account remains a target control, not an instruction to open a duplicate account immediately. No bank application, account change, paid setup or transfer is authorized by this update.
