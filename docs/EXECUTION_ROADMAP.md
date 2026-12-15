# ZEEMARK — Execution Roadmap

**Status:** implementation backlog and launch controls  
**Primary launch:** ZEEMARK LB  
**Next country rollout:** ZEEMARK EGY  
**Operating model:** asset-light, supplier-connected marketplace

## Operating rules

- Keep country data, credentials, suppliers, products, orders, payment providers, fulfillment and financial ledgers isolated by country.
- Preserve the current Lebanon pilot and its audit history. Do not reset production data.
- Do not publish supplier or product records until identity, exact SKU, stock, one-piece fulfilment, delivery, image rights, landed cost and commercial terms are evidenced.
- Keep payment capture, refunds, supplier purchases, settlements and product publication behind explicit human approval.
- Never store secrets in Git. Use deployment secret stores.
- Do not represent M.E.M. SARL as approved legal operator or payment partner until documentary, legal, bank and PSP verification is complete.

## Workstreams and deliverables

### 1. Stabilize the Lebanon pilot — P0
- Verify production deployment, health endpoint, database connectivity and Supabase Auth browser login.
- Run smoke tests for catalogue, country scoping, admin access and order-request workflow.
- Reconcile supplier-lead counts and duplicates; preserve source evidence and contact history.
- Create supplier qualification states: discovered, contacted, replied, due-diligence, approved, rejected, suspended.
- Add a launch-readiness dashboard showing blockers and evidence links.

**Exit gate:** repeatable smoke tests pass; no cross-country data leakage; at least one supplier and one exact product pass all approval gates before public product launch.

### 2. Catalogue and supplier operations — P0
- Build import templates and validation for supplier catalogues.
- Record exact SKU/variant, price currency, stock timestamp, minimum order, single-unit eligibility, shipping origin, delivery estimate, returns, warranty, image licence and contact evidence.
- Calculate landed cost and contribution using country-specific costs and configurable margin rules.
- Keep draft products private until a reviewer approves them.
- Add supplier response and quotation tracking; no automated purchasing.

**Exit gate:** an operator can qualify a supplier, import a product draft, calculate margin and approve publication with an audit trail.

### 3. Order workflow — P0
- Keep customer requests distinct from confirmed orders.
- Add explicit states: requested, review, supplier-confirmation-pending, confirmed, rejected, cancelled, fulfilled, closed.
- Record supplier confirmation, customer communication, delivery evidence and exception reasons.
- Add idempotency and audit logging to all state-changing operations.
- Keep customer payment disabled until a licensed processor, settlement flow, refunds and reconciliation are approved.

**Exit gate:** an end-to-end test request can be reviewed and progressed without collecting money or triggering a supplier purchase.

### 4. ZEEMARK PAY — P1, gated
- Design checkout, transaction ledger, supplier payable, fees, refunds and reconciliation.
- Evaluate licensed processors and country eligibility for Lebanon and Egypt separately.
- Verify merchant onboarding, currencies, settlement accounts, chargebacks, refunds and prohibited categories.
- Do not custody or transmit regulated funds independently.
- Keep payment integration in sandbox until contracts, legal review and processor approval are complete.

**Exit gate:** written processor approval, reviewed funds-flow diagram, tested sandbox transactions and refund/reconciliation scenarios.

### 5. ZEEMARK EGY — P1
- Reuse shared application code with independent Egypt deployment and database.
- Define EGP pricing, tax/shipping rules, local suppliers, delivery/returns and country-specific legal terms.
- Enforce country scope in database policies, API validation, admin roles and deployment secrets.
- Do not copy Lebanon suppliers, customers or orders into Egypt.

**Exit gate:** Egypt-specific infrastructure and security tests pass; local supplier and fulfilment evidence is approved.

### 6. Media and growth — P1
- Create campaign briefs, product photography standards, short-form video templates and content calendar.
- Build SEO landing pages by category and country.
- Track source, lead, conversion and contribution; avoid vanity-only metrics.
- Obtain image, video, influencer and brand usage permissions.

### 7. AI and automation — P2, controlled
- Use agents for research, draft listings, classify supplier replies, prepare content and summarize operational exceptions.
- Agents may not independently publish products, spend money, purchase inventory, issue refunds, change payout details or make legal/compliance decisions.
- Require human review for customer-impacting and financial actions.
- Log agent inputs, outputs, approvals and resulting actions.

## 30 / 60 / 90-day sequence

### Days 1–30: stabilize and prove
- Complete production smoke tests and admin login test.
- Clean and qualify Lebanon supplier pipeline.
- Approve the first small set of exact products only after evidence gates.
- Complete order-request operational playbook.
- Publish transparent terms, privacy, returns and contact information after legal review.

### Days 31–60: controlled commercial pilot
- Run limited catalogue pilot with approved suppliers.
- Measure enquiry-to-confirmation, supplier response time, cancellation, delivery reliability and contribution.
- Add operational reporting and exception queues.
- Complete Egypt localization and infrastructure design.

### Days 61–90: expand only on evidence
- Launch Egypt pilot only after local supplier, fulfilment, legal and security gates pass.
- Start payment sandbox integration only after processor selection and approval.
- Automate low-risk research and administrative work with review controls.
- Decide scale-up based on real order economics and service reliability.

## Launch dashboard metrics

- Approved suppliers / contacted suppliers
- Approved exact products / draft products
- Supplier response time
- Enquiry-to-confirmation rate
- Cancellation and fulfilment exception rates
- On-time delivery rate
- Contribution per completed order
- Refund/complaint rate (once payment is enabled)
- Country-scoping and security test results

## Immediate next actions

1. Run the existing test, typecheck, lint and build commands and record the actual results.
2. Verify the deployed Lebanon app and Supabase auth in a browser.
3. Inspect current schema and policies before any migration.
4. Build supplier/product qualification and review workflow without enabling payments.
5. Create a separate Egypt deployment plan; do not reuse Lebanon credentials.

**Definition of done:** working software, passing tests, approved providers, evidenced unit economics, secure country separation and an auditable human-approved operating process. A roadmap document alone is not proof that these gates have passed.
