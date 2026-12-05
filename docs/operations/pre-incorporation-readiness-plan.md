# ZEEMARK-LB — pre-incorporation completion and launch-readiness plan

**Owner decision:** ZEEMARK is not yet a registered legal entity. Complete the business, product, supplier, delivery, technology and compliance design before incorporation. Incorporation, bank accounts, PSP onboarding and live trading remain later legal/financial gates.

**Operating model:** a no-inventory marketplace/curation interface. ZEEMARK must not promise supplier credit, direct shipping, import clearance, delivery dates or resale rights until documented with the relevant counterparty. Customer money must not be accepted until the legal entity, licensed PSP, bank settlement route, customer terms and fulfilment process are approved.

## 1. Work permitted before incorporation

- Complete brand, storefront, customer journey, catalogue taxonomy, support design, operating procedures, technical architecture and internal test data.
- Conduct non-binding supplier and courier enquiries; request samples/quotes without placing paid orders.
- Seek written permission for product images, descriptions, trademarks and resale/fulfilment.
- Run clearly labelled interest tests that do not accept payment or promise unverified availability/delivery.
- Prepare draft contracts, incorporation pack, bank/PSP applications and import compliance matrix for review by Lebanese counsel/accountant/customs broker.

Do not sign commercial commitments in ZEEMARK's name as if it were already incorporated; do not collect customer funds, issue company invoices, import goods as ZEEMARK, hire staff as ZEEMARK, or represent a supplier/courier/bank/PSP as a partner before formal approval. A lawyer should confirm what the founder may sign personally during pre-incorporation negotiations.

## 2. Business model and scope to finalize

### Launch scope — Lebanon only
- Customer-facing brand: ZEEMARK.
- Initial market: ZEEMARK-LB. Egypt remains a separate future rollout and needs its own entity, tax, import, payment and fulfilment review.
- No owned inventory and no paid warehousing in the initial pilot.
- Phase 1 catalogue: fashion accessories, jewelry/bijouterie with verified material claims, and selected small non-food-contact stainless-steel/home accessories.
- Phase 2 only after controls: lingerie and non-formula beauty accessories; cosmetics/formula products remain on hold pending product-specific regulatory review.
- Phase 3: latex/role-play apparel only after demand validation, product/IP checks and documented returns/safety handling.
- SHEIN is a trend/price research source only unless written commercial resale, content-use and fulfilment authorization is obtained. Alibaba sellers are assessed individually; Alibaba membership is not supplier approval.

### Customer promise
- Display only products with rights to use the listing content, current stock evidence, a confirmed destination route, a documented landed-cost estimate and a realistic delivery range.
- Show total customer price, delivery charges, delivery estimate, customs/tax treatment, return/exchange conditions and support contact before checkout.
- Never describe supplier dispatch as confirmed until supplier acceptance is received.
- Never take payment for an item that has not passed supplier, shipping and compliance approval.

## 3. Supplier approval — evidence required for every seller and SKU

A marketplace is a discovery channel, not a contracted supplier. Each seller must pass all hard gates:
1. Legal/business identity and verifiable contact.
2. Exact SKU, variant, materials/ingredients, specifications, packaging and original listing URL.
3. Written permission for resale and use of product photos/descriptions/brand assets.
4. Written confirmation of one-piece fulfilment (if claimed), current stock, dispatch SLA and shipment tracking.
5. Written Lebanon delivery quote to representative Lebanese postcodes/areas, including carrier, route, transit range, dimensional/actual weight and quote expiry.
6. Incoterm and named party responsible for export clearance, freight, insurance, Lebanon import declaration, duties/VAT, customs broker, last mile and failed delivery.
7. Written payment timing, currency, payment method, post-payment/credit terms, limits and refund/chargeback handling. No post-payment assumption.
8. Written returns, defects, lost parcel, replacement, refund and reverse-logistics terms.
9. Product-specific safety/compliance documents and evidence appropriate to category.
10. Seller score and reviewer sign-off; all hard gates must pass regardless of score.

**Supplier status values:** discovered → contacted → evidence pending → conditional → approved for named SKUs/route → suspended/rejected. Approval is not transferable across sellers, products, variants or destinations.

## 4. Lebanon delivery and import proof

For each approved route, obtain a written end-to-end process map covering:
- Seller dispatch location and export country.
- Air/sea/parcel carrier and tracking events.
- Whether shipment is supplier-direct to customer, consolidated then locally dispatched, or local supplier stock.
- Importer of record and whose name/tax registration appears on the customs declaration.
- HS code proposed by the broker, customs duty basis/rate, VAT, clearance, handling and storage charges.
- Incoterm (for example, DAP or DDP) and who pays/advances import charges. Do not advertise DDP unless the carrier/seller contract confirms it for Lebanon.
- Required commercial invoice, packing list, certificate of origin where applicable, permits/certificates, product labels and any conformity/health documents.
- Customs inspection, restricted/prohibited goods, failed clearance, abandoned parcel and return-to-origin cost.
- Last-mile handoff, delivery proof, customer refusal, failed delivery, returns and refund responsibility.

Do not assume a courier's domestic COD service can collect a parcel directly from a Chinese supplier or settle the proceeds to ZEEMARK. Obtain an explicit written agreement covering supplier-origin pickup, cross-border import handoff, merchant/shipper-of-record, collection, remittance currency/timing, API/reporting, returns and fees. For the current online-payment model, separately prove PSP capture → cleared bank settlement → supplier payout.

## 5. Category compliance gates

- **Fashion/textiles/lingerie:** fibre and care labels, size/variant accuracy, textile/product safety evidence where required, hygiene seal and lawful return/exchange rules.
- **Jewelry/bijouterie:** exact base metal and plating disclosure; substantiation for stainless-steel grade and hypoallergenic/tarnish claims; request relevant nickel/lead/cadmium test evidence.
- **Stainless-steel household goods:** grade/material evidence; food-contact suitability and related documentation before any food-contact claim or listing.
- **Cosmetics and formula beauty:** hold until Lebanese counsel/import broker and competent authorities confirm product registration/notification, importer obligations, ingredient/INCI and label requirements, manufacturer/batch traceability, expiry, claims and required certificates for each SKU.
- **Electrical/tech/batteries:** confirm applicable conformity, voltage/plug, battery transport classification, carrier acceptance, warranty and replacement route before listing.
- **Latex/role-play:** verify composition, care, safety, image/content rights, age-appropriate merchandising and returns; do not list merely because a marketplace carries it.

This is a screening checklist, not a substitute for product-by-product classification or official permits.

## 6. Technology completion gates

### Already built (verify again before release)
- Shared TypeScript/pnpm workspace; Lebanon and Egypt country configuration.
- ZEEMARK-LB storefront and public category catalogue.
- Supabase catalogue with public-safe reads and private supplier/cost data.
- Staff-only supplier/product review and atomic product publication gates.
- Private order/payment/supplier-settlement/financial-ledger schema.
- Private USD treasury account metadata registry for Operating and Reserve account roles.
- Supplier qualification, market research, logistics research and treasury design documents.

### Still required before a controlled customer pilot
- Secure first trusted LB staff account and test staff/customer authorization boundaries.
- Complete product intake/review experience and audit trail.
- Customer identity/contact capture, cart, address validation, shipping quote and checkout.
- PSP-hosted/tokenized payment integration; server-side webhook signature verification and idempotency.
- Order state machine: draft → awaiting payment → paid/pending settlement → funds cleared → supplier accepted → dispatched → in transit → delivered; plus cancellation, failed delivery, refund and dispute paths.
- Supplier order creation and manual approval queue; no auto-purchase or payout until controls pass.
- Bank reconciliation, double-entry ledger, supplier payable approvals, refund/chargeback reserve and operating/reserve treasury controls.
- Customer notifications, support cases, delivery tracking and admin reporting.
- Privacy, terms, returns/refunds, shipping/customs disclosure and consent pages.
- End-to-end tests with sandbox/test transactions and test suppliers before any live payments.

## 7. Legal establishment sequence — Lebanon

The exact structure and documents must be confirmed with a Lebanese lawyer/accountant based on ownership, nationality/residency, intended activity, capital and governance. Do not assume a generic company template is sufficient.

1. Check ZEEMARK name availability in the Commercial Register and trademark availability with the Ministry of Economy and Trade.
2. Select the legal form (evaluate SARL versus SAL with counsel); confirm permitted objects cover online marketplace/e-commerce, retail/intermediation, import/export if applicable, and related services.
3. Confirm shareholders/partners, manager, beneficial owners, registered office, capital and any activity-specific restrictions.
4. Prepare articles/bylaws, subscription documents, partner/shareholder resolutions, commercial circular and registered-office evidence.
5. Complete required capital/bank-under-incorporation steps for the selected legal form, then notarial and Commercial Register filings as applicable.
6. Obtain commercial registration documents and complete Ministry of Finance tax registration/TIN and commencement-of-activity filings within the applicable deadlines.
7. Confirm VAT status before trading/importing. The Ministry of Finance helpdesk currently states VAT registration applies above the stated turnover threshold and that importers/exporters must register regardless of turnover; confirm the current law, threshold and ZEEMARK's precise activity with a Lebanese tax professional.
8. Complete any applicable social security/employer registration before hiring; obtain accounting books, invoicing, tax and payroll procedures.
9. Register ZEEMARK trademark and secure domain/social handles; confirm IP ownership and assignment of software/design assets to the company.
10. Obtain any activity- or product-specific permits before importing/listing regulated products.

Official starting references:
- IDAL, Plan a Business: https://investinlebanon.gov.lb/en/doing_business/starting_a_business/plan_a_business
- IDAL, Choose a Business Structure: https://www.investinlebanon.gov.lb/en/doing_business/starting_a_business/choose_a_business_structure
- IDAL, Set Up a Business: https://investinlebanon.gov.lb/en/doing_business/starting_a_business/set_up_a_business
- IDAL, Register your Business: https://investinlebanon.gov.lb/en/en/doing_business/starting_a_business/register_your_business
- Lebanese Dawlati, Start a Business: https://dawlati.gov.lb/en/life_events/start-a-business/
- Ministry of Economy & Trade helpdesk, company and tax-registration steps: https://helpdesk.economy.gov.lb/knowledge-single/2?tab=10

The IDAL registration guide lists articles/bylaws, subscription deed, bank letter/capital confirmation, constitutive/partner meeting minutes, registration request, commercial circular and registered-office evidence for SARL/SAL routes. The current legal professional and competent authorities must confirm the precise checklist and current fees/timing.

## 8. Bank, payment and treasury activation — after registration

- Approach at least two banks for written corporate USD Operating and USD Reserve account terms.
- Confirm legal-entity onboarding, beneficial-owner KYC, source of funds, fresh/transferable USD treatment, incoming PSP settlement, local and international supplier transfers, fees, limits and online banking.
- Obtain written acceptance from a licensed PSP for ZEEMARK's exact marketplace flow: customer checkout collection and subsequent payments to independent suppliers. Confirm settlement currency/account, settlement cycle, reserves, chargebacks, refunds and any marketplace/split-settlement rules.
- Open the USD Operating Account for approved PSP settlements and operating supplier/refund/logistics payments.
- Open the separate USD Reserve Account for ring-fenced refunds, chargebacks and working capital.
- Obtain business debit/online banking cards only if offered and approved; set role-based limits and dual approval. A card is not a substitute for bank-transfer controls.
- Keep PSP/bank custody and regulated payment processing with licensed providers. ZEEMARK's ledger and checkout brand do not grant authority to operate a payment service.

## 9. Release gates — no skipping

| Gate | Required evidence | Release decision |
|---|---|---|
| G1 Business design | Final scope, business model, pricing, customer promise, roles and SOPs | Ready for legal review |
| G2 Supply | Seller identity, SKU evidence, rights, stock, written payment/returns terms | Named SKU eligible for pilot |
| G3 Delivery/import | Written route, landed-cost quote, importer of record, customs/returns process | Destination delivery proven |
| G4 Legal | Incorporation, Commercial Register, tax/TIN, VAT/import status, required permits | Entity authorized for intended activity |
| G5 Banking/PSP | Two USD accounts, PSP underwriting, written marketplace acceptance | Funds can lawfully settle |
| G6 Technology | Staff security, checkout/webhooks, reconciliation, order/refund tests | Controlled pilot ready |
| G7 Pilot | Small catalogue, support coverage, live route test and incident plan | Launch approval |

**Current truthful status:** G1 is being finalized; research and technical foundations exist. G2 and G3 are not passed: no supplier/courier has been contracted or route quote verified. G4 is not passed: ZEEMARK is not registered. G5 is not passed: no business bank accounts or PSP merchant approval. G6 is partial; customer checkout and full order lifecycle are not yet end-to-end. No customer payments or supplier payouts are live.

## 10. Cost-control rule

No paid subscription, sample order, incorporation filing, registered office lease, lawyer engagement, customs broker, bank setup, PSP setup or logistics commitment is authorized by this plan. Collect no-cost written information first, then present the actual unavoidable costs and obtain explicit approval before any spend.


---

## 11. Existing company update — 5 December 2026

The founder has now reported an existing Lebanese company, **M.E.M. SARL**, owned by the founder's sister (also the founder's business partner), registered for import/export activities, with an existing bank account. This supersedes the earlier working assumption in this plan that no existing legal entity was available.

**Revised legal sequence:** Do not assume ZEEMARK needs a new incorporation. First assess M.E.M. SARL as the candidate legal operator/importer for ZEEMARK-LB. Determine whether ZEEMARK can operate as a disclosed brand/business line of M.E.M. SARL, or whether a separate ZEEMARK entity is required for legal, tax, ownership, liability, bank or PSP reasons.

The company facts are founder-reported, not independently document-verified. Before relying on M.E.M. SARL for contracts, invoices, customs declarations, bank settlement or PSP merchant onboarding, review its current Commercial Register extract, articles/business objects, tax/VAT and import/export status, management/signatory authority, and bank account holder/permissions. Confirm the founder's formal role and authority; a personal business partnership does not by itself establish registered shareholding or signing power.

**Updated gate G4 — legal operator:** M.E.M. SARL's documents and Lebanese professional review confirm that the existing company may lawfully conduct the exact ZEEMARK activities and act as importer of record where appropriate, or counsel confirms the specific amendments/new entity required.

**Updated gate G5 — banking/PSP:** The existing bank confirms in writing that the company's account supports the intended e-commerce/marketplace activity, incoming settlements from a licensed PSP and international supplier payments; the PSP separately approves M.E.M. SARL and the exact marketplace funds flow. The existing account is not automatically approved for these uses.

All other release gates remain in force. No paid filing, bank product, PSP contract, supplier purchase, customer collection or other financial commitment is authorized by this update. See `docs/legal/existing-company-integration.md` for the complete evidence checklist.
