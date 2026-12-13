# Current production verification — 11 December 2026 (continued)

This entry supersedes earlier counts and deployment references below.

## Verified current state
- Latest Render deployment: `dep-dce5hjj855lc73d3ruq0`, commit `7ebba96464e74f9f0954d8100955f716e284fa94`, status `live`; Render service `zeemark-lb` remains on the Free plan in Frankfurt.
- GitHub Actions CI for that exact deployed commit completed successfully (run #444).
- Production Supabase project: `ZEEMARK-LB-PRODUCTION`, ref `dkjjxhpxrpomehizbskj`.
- Current live Lebanon counts, read directly from production: 72 supplier leads; all 72 are `pending_review`; zero approved suppliers; zero products; zero price rules; zero orders.
- The earlier 61-lead figure is superseded by this fresh database count. Supplier candidates are leads only, not approved partners.

## Additional local jewelry supplier evidence
- Existing `Silver City Jewellery` lead enriched with official site and wholesale contact page. Its official About page describes a Lebanese sterling-silver retailer/wholesaler; contact page lists wholesale phone +961 3 347 185 and Bourj Hammoud address. Official site states 925 sterling silver, 2–3 business-day domestic delivery and a 7-day return window for eligible unused online purchases. Still unverified: ZEEMARK wholesale price list, MOQ of one, SKU stock, reseller/image rights, direct-to-customer fulfilment, neutral packaging, post-order payment and B2B returns/defects. Sources: https://silvercityjewellery.com/pages/about-us and https://silvercityjewellery.com/pages/contact-us.
- Existing `AGII Silver Jewellery Wholesale` lead enriched with the public business profile/domain and contact details. Public listings describe a Beirut silver wholesaler, showroom at Mar Elias St, Kanafani Center, and phone +961 1 309 932. Treat the website/domain and contact as requiring direct confirmation. Still unverified: legal entity, one-piece MOQ, reseller prices, stock, delivery, image rights, direct fulfilment, payment timing and B2B returns/defects. Source: https://www.gemlis.com/LB/Beirut/197237533645354/AG2 and https://www.agiiplata.com/.
- Both records remain `pending_review`; no supplier was approved, contacted, sampled or purchased from.

## Security review — current finding
- Supabase Security Issues reports two warning-level findings: leaked-password protection disabled, and `public.staff_review_promotion(uuid,text)` is a `SECURITY DEFINER` function executable by `authenticated`.
- Read-only ACL inspection shows the function is executable by `authenticated` and `service_role`; it is not granted to `anon` or `PUBLIC`. Its body requires a signed-in identity, trusted `app_metadata.role` of `catalog_admin` or `supplier_manager`, and matching country claim before modifying a promotion. This reduces exposure but does not remove the warning. Do not change grants or execution mode until all call sites and the trusted staff review path are checked; keep the server-only order/finance boundaries intact.
- Supabase documentation explains that SECURITY DEFINER functions run with owner privileges and should have narrowly scoped EXECUTE grants; review the function's intended callers before modifying it: https://supabase.com/docs/guides/observability/advisors?lint=0029_authenticated_security_definer_function_executable.
- Leaked-password protection is an Auth configuration warning, not evidence that an account password was leaked. Confirm plan eligibility and the correct Email provider setting before attempting to enable it: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.

## Still blocking public sales
- No approved suppliers or published SKUs; customer catalogue is empty.
- No real-item order journey has been tested end-to-end.
- No paid checkout, card capture, refunds, supplier purchases, or settlements are active.
- One-piece ordering remains a hard rule: publish only exact SKUs with written MOQ `1` or less and verified Lebanon fulfilment economics.
- Supplier outreach, samples, purchases, customer charges, publishing and payouts remain behind explicit human approval.

---

# Current production verification — 11 December 2026

This section supersedes earlier status entries that referred to the former development project or reported zero supplier records. Historical entries below are retained as an audit trail.

## Verified infrastructure

- Main repository: `forexedgelablb/zeemark`, branch `main`.
- Render service: `zeemark-lb`, service ID `srv-dc9a1jrrjlhs73bnq7e0`, Free plan, Frankfurt, auto-deploy from `main`.
- Latest verified deployment: `dep-dce5f9eq1p3s73a53hng`, commit `faa2f9e36fc2b597f5a958c1290af9d759ed7985`, status `live`.
- Latest commit CI check: Typecheck and test completed successfully on 11 December 2026.
- Active ZEEMARK-LB production Supabase project: `ZEEMARK-LB-PRODUCTION`, ref `dkjjxhpxrpomehizbskj`, `eu-central-1`, `ACTIVE_HEALTHY`. Do not use Imperial Elite's Supabase project.

## Verified production data

- Six active Lebanon categories.
- 61 supplier leads, all still `pending_review`.
- Zero products and zero product price rules.
- Zero customer orders.
- One Auth identity with trusted app metadata `role=catalog_admin` and `country_code=LB`.
- Supplier leads are not supplier approvals. Do not mark a supplier approved from a public listing or MOQ badge alone.

## Order-request capability

- Edge Functions `order-request`, `staff-order-requests`, and `staff-order-status` are deployed and active.
- Public `order-request` accepts guest requests through a server-side service-role call; the underlying privileged database function is not executable by anon/authenticated browser roles.
- The order request is non-payment and non-binding: supplier availability, final delivery and final amount must be confirmed before any payment request.
- Quantity validation accepts one unit (1–10). The database function selects only approved, in-stock, published products with an approved supplier and active customer price.
- The end-to-end customer flow cannot yet be completed with a real item because the production catalogue contains zero products.
- No card capture, paid checkout, refund, supplier purchase or settlement is active.

## One-piece sourcing update

- One-piece ordering is a ZEEMARK launch rule: reject any exact SKU whose supplier-confirmed minimum exceeds one.
- Alibaba MOQ-1 search listings are candidate signals only; they do not prove one-piece dropshipping, Lebanon shipping, neutral packaging, post-order payment, or image rights.
- Added **Poshewix** as a local Lebanon supplier lead, `pending_review`. Its official website advertises single-piece shopping and wholesale deals for shops/resellers. The contact-page FAQ states Beirut delivery USD 3 (usually next day), outside Beirut USD 4 (1–2 days), and free above USD 50; the homepage separately states USD 4 in 1–4 days, so obtain a written destination-specific quote. Public retail examples include rings around USD 3.50–4.20 and a stainless-steel arm cuff around USD 5.60; these are not ZEEMARK wholesale prices. Wholesale MOQ/pricing, direct fulfilment, neutral packaging, stock, reseller permission, image rights, returns/defects and payment terms remain unverified. Sources: https://poshewix.com/ and https://poshewix.com/pages/contact.
- No supplier has been approved, no supplier RFQ has been sent, no sample or purchase has been made, and no product has been published.

## Current release blockers

1. Verify supplier-specific one-piece reseller terms, exact SKU availability, shipping to Lebanon, returns/defects, image permission and one-unit landed cost.
2. Approve the first supplier and product only after all evidence gates pass; then exercise the public order-request flow using that real approved SKU.
3. Complete legal/bank/PSP underwriting before enabling customer payment collection.
4. Review the current Supabase warning-level security findings, including leaked-password protection configuration and the exposed authenticated SECURITY DEFINER promotion-review RPC, without weakening the server-only order/finance boundaries.
5. Keep all supplier purchases, payments, refunds, publication and payouts behind human approval.

# ZEEMARK Project Status

Last verified: 2026-12-10

## Confirmed decisions

- [x] Correct customer-facing brand: ZEEMARK (no trailing T)
- [x] Main repository: `forexedgelablb/zeemark`, branch `main`
- [x] One shared software platform
- [x] Two independent country marketplaces: ZEEMARK-LB and ZEEMARK-EGY
- [x] Lebanon is the first live pilot; Egypt is a later rollout
- [x] No physical inventory ownership in the initial business model
- [x] Human approval required for sensitive financial actions
- [x] No paid infrastructure or financial commitments without explicit approval
- [x] ZEEMARK uses a dedicated Supabase project, separate from Imperial Elite resources

## Live infrastructure — verified

- [x] Render web service: `zeemark-lb`
- [x] Public URL: https://zeemark-lb.onrender.com
- [x] Render plan: Free; region: Frankfurt
- [x] Render deployment for commit `c984c7629c50dae192157b468923894cba270352` reached `live`
- [x] Public homepage opened successfully in a real browser
- [x] Main navigation, catalogue CTA, category cards, and footer link passed browser checks
- [x] No browser errors, broken images, or 404s detected during the homepage check
- [x] Public catalogue route loads from Supabase and displays all six seeded Lebanon categories
- [x] Supabase project `zeemarkt-lb-dev`, ref `oyplifwgdduxzlqzharj`, region `eu-central-1`, status `ACTIVE_HEALTHY`

## Repository foundation

- [x] TypeScript/pnpm workspace and Turborepo pipeline
- [x] Separate Lebanon and Egypt country configuration files and validation tests
- [x] GitHub Actions CI for typecheck, tests, and application builds
- [x] Next.js storefront with responsive ZEEMARK Lebanon landing page
- [x] Static export configuration; Render serves the generated storefront using the installed `serve` dependency
- [x] Catalogue-domain package with product onboarding validation and pricing calculations
- [x] Supabase catalogue data-access package with public reads and staff-gated supplier/product submission and review functions
- [x] Staff sign-in/session/sign-out flow and read-only operations console at `/admin`
- [x] Eight ZEEMARK specialist role instruction files in `agents/zeemark/`; these are role definitions, not a running agent system

## Supabase database

Project: `zeemarkt-lb-dev` (`oyplifwgdduxzlqzharj`), `eu-central-1`, `ACTIVE_HEALTHY`.

Verified public tables:
- `suppliers`
- `categories`
- `products`
- `product_price_rules`
- `marketplace_settings`

Security and data:
- [x] RLS enabled on all five tables
- [x] Database country lock set to LB
- [x] Six active Lebanon categories seeded: Fashion, Jewelry & Bijouterie, Beauty & Personal Care, Home & Living, Accessories, Tech & Gadgets
- [x] Anonymous users can read customer-safe category/product/retail-price fields only
- [x] Supplier records and supplier cost/markup data are not publicly readable
- [x] Staff-only `staff-product-costs` Edge Function is deployed and validates trusted Auth app_metadata role and country claims
- [x] No service-role key is used in browser code
- [ ] Supplier and product tables are still empty
- [ ] First trusted LB staff account and claims have not been provisioned
- [ ] Staff console has not yet been exercised with a real trusted staff account

## Storefront behavior

- [x] Landing page is live and browser-tested
- [x] Catalogue page reads categories, approved/in-stock products, and customer-safe price rules from Supabase
- [x] Six live Lebanon categories were observed in the public catalogue
- [ ] No approved products exist yet, so there are no live product listings
- [x] Country-scoped browser cart with add/change/remove and current-price reconciliation is implemented; it is non-binding and does not reserve stock or create an order
- [ ] Customer accounts, checkout, payment, and persisted customer order lifecycle are not implemented end-to-end

## Next implementation sequence

1. Confirm M.E.M. SARL's current company documents, registered business objects, ownership/management and the founder's formal signing authority; obtain Lebanese legal/accounting confirmation that it can operate the ZEEMARK model.
2. Ask M.E.M. SARL's existing bank to confirm the account holder, currency status, e-commerce suitability, PSP settlement acceptance and international supplier-transfer capability.
3. Obtain licensed-PSP underwriting approval for M.E.M. SARL and ZEEMARK's exact marketplace funds flow; do not collect customer funds before approval.
4. Provision the first trusted LB staff account securely, without exposing service-role credentials, then test staff/customer authorization boundaries.
5. Use the existing supplier intake, product intake and review console to add only genuinely researched candidates and evidence-backed SKUs.
6. Verify supplier and courier terms, landed costs, returns and supplier payment timing; no supplier is approved on marketplace presence alone.
7. Complete customer cart, checkout, order lifecycle, COD/payment collection, refunds and supplier settlement only after the legal, banking and supplier gates pass.
8. Add order tracking, delivery coordination, notifications and support workflows.
9. Activate 9Router-backed AI roles with scoped permissions and human approval for financial/supplier actions; pilot ZEEMARK-LB before preparing ZEEMARK-EGY.

## Explicitly not active

Supplier marketplace integrations, automated supplier ordering, customer payments, refunds, live order fulfillment, production customer accounts, and executable AI agent runtime are not active. The Render Free service is a pilot deployment, not a production-readiness certification.


## Supplier qualification and database expansion

- [x] Supplier qualification standard committed at docs/suppliers/qualification-standard.md.
- [x] Hard approval gates and weighted 100-point score defined.
- [x] Category-specific checks documented for lingerie, fashion, jewelry, stainless steel, cosmetics, home and tech.
- [x] SHEIN treated as a discovery/retail marketplace unless resale and fulfillment terms are verified; Alibaba sellers are assessed individually.
- [x] Migration 20261204113802_supplier_due_diligence_and_product_source_fields applied and verified in Supabase.
- [x] Supplier schema now captures supplier type, source marketplace, website, origin, Lebanon shipping, dropshipping, MOQ, dispatch estimate, shipping methods, payment/return terms and verification notes.
- [x] Product schema now captures source URL, image URL, source currency/price, weight and last stock-check timestamp.
- [x] Supabase security, performance and health checks currently report no warning-level issues.
- [x] Initial seller-level desk screening started for NihaoJewelry and JewelryBund; published MOQ, payment, dropship fee and shipping claims are recorded in the category shortlist.
- [ ] Lebanon-specific landed-cost quotes, sample checks, written supplier credit/post-COD terms and independent seller verification remain outstanding.
- [ ] Supplier and product tables remain empty.
- [ ] First trusted Lebanon staff account is not provisioned, so staff workflows still require end-to-end authorization testing.


## Security hardening follow-up

- [x] Migration 20261204113850_restrict_catalog_browser_write_grants applied and verified.
- [x] Anonymous role cannot INSERT, UPDATE, DELETE, or REFERENCES on categories, suppliers, products, or product_price_rules.
- [x] Browser roles cannot DELETE core catalogue records; staff updates/inserts remain subject to the existing country-and-role RLS policies.
- [x] Supabase security, performance, and health issue checks return no warning-level findings after the change.


## China marketplace channel research — 4 December 2026

- [x] Initial ten-channel discovery shortlist documented for lingerie, jewelry/bijouterie, stainless-steel goods, fashion/role-play apparel, and cosmetics in `docs/suppliers/china-marketplace-shortlist.md`.
- [x] Follow-up check on 4 December 2026 found FashionTIY's current notice says dropshipping is discontinued; the shortlist was corrected to remove it as an active dropship candidate.
- [x] SHEIN treated separately: trend/price benchmark only until written commercial resale and content-use permission is obtained; ordinary retail terms are not evidence of a wholesale/dropship arrangement.
- [x] Cosmetics flagged as a compliance-gated category requiring product-specific documentation and Lebanon import checks before sourcing or listing.
- [x] Universal qualification checklist covers legal identity, product specs, MOQ, shipping to Lebanon, dropshipping, payment timing, returns, IP rights and landed cost.
- [ ] No supplier contacted, sampled, independently verified or approved yet; no supplier data inserted into production tables.
- [ ] Zero-upfront / COD-funded supplier settlement is not yet confirmed with any supplier or Lebanon logistics provider.


## Lebanon COD and supplier settlement research — 4 December 2026

- [x] Public COD/last-mile provider shortlist documented for Wakilni, Aramex, MIK Express, Khazzin, MEGO, Droply and iCARRY in `docs/operations/lebanon-cod-logistics-research.md`.
- [x] Public settlement claims and missing commercial terms distinguished; no provider quote or account agreement is claimed.
- [x] Identified the key model constraint: domestic COD pickup does not automatically support direct China-to-customer parcels; supplier-origin pickup and third-party stock ownership must be agreed.
- [x] China supplier RFQ template and candidate comparison worksheet committed under `docs/suppliers/`.
- [x] Lebanon import document and cosmetics approval screening notes added to the China marketplace shortlist.
- [ ] No courier or supplier has been contacted or contracted; no payout or supplier settlement flow is active.
- [ ] Exact Lebanon COD rates, remittance schedule, supplier-site pickup, cross-border handoff and post-COD supplier settlement remain unverified.


## Supplier and product review workflows — 4 December 2026

- [x] Supplier intake now includes an evidence-gated review queue. Approval requires traceable contact, confirmed Lebanon shipping, one-piece dropshipping, MOQ of one or less, shipping methods, written payment terms, written returns/defects policy, verification notes, and an explicit staff evidence-check confirmation.
- [x] Supplier approval sets `status=approved` and `last_verified_at` only after the authorized staff action. Rejection is a separate staff action. Neither action purchases stock or sends payment.
- [x] Added staff product review route `/admin/review` with supplier qualification gates, source/image evidence, landed-cost display, markup/platform-fee inputs, and a live-stock confirmation checkbox.
- [x] Added atomic database RPC `staff_approve_product_and_publish`: verifies trusted country staff claims, approved/verified supplier, Lebanon shipping, source/image evidence, positive supplier cost and explicit stock confirmation; inserts a pricing rule and publishes in one transaction.
- [x] RPC uses SECURITY INVOKER, RLS remains enforced, anonymous execution is revoked, and the function is executable only by authenticated users.
- [x] Added RLS-scoped SELECT grants for public and authenticated product catalogue reads; removed TRUNCATE, TRIGGER and REFERENCES privileges from anon/authenticated catalogue roles.
- [x] Tested the approval RPC inside a rollback-only transaction using a simulated Lebanon catalog_admin claim. It returned the expected test retail price of 1,643 USD minor units for 1,000 supplier + 200 delivery cost, 3,000 markup bps and 500 fee bps. The test supplier/product were rolled back; persistent test-row counts are zero.
- [x] Supabase warning-level security/health issue check returned no issues after the grant/function changes.
- [x] GitHub CI typecheck, unit tests and application build passed for the review workflow commit.
- [x] Latest Render deployment `dep-dc9appug51as73ap09cg` for commit `643f3e7a50997e2c79095b5db1a25a3e65838857` reached `live` on 4 December 2026.
- [x] Live browser verification returned HTTP 200 for `/admin/products/` and `/admin/review/`; both correctly display the staff-only sign-in gate when signed out.
- [ ] Authenticated staff review queue, product submission and publish flow remain untested because no trusted LB staff account has been provisioned.
- [ ] Actual staff login and UI submission/publish remain untested because no trusted LB staff account has been provisioned.
- [ ] No supplier or product records have been added to production; the catalog remains empty pending genuine sourcing and staff review.


## Lebanon category demand assessment — 4 December 2026

- [x] Lebanon demand evidence and competition caveats documented in `docs/market-research/lebanon-category-demand-and-pilot.md`.
- [x] Ipsos evidence used directionally: fashion is the leading measured online-shopping category (66% of online shoppers in the 2024 survey); personal care is 34%; convenience and promotions are major purchase drivers.
- [x] Trade.gov 2026 guidance supports treating COD and customer trust as important local commerce constraints.
- [x] Proposed Phase 1 tests: fashion accessories, jewelry/bijouterie and selected small non-food-contact stainless-steel/home accessories.
- [x] Lingerie and cosmetics deferred to gated Phase 2; latex/role-play apparel deferred to Phase 3 pending specific demand and supplier evidence.
- [x] No-cost demand-validation protocol documented; no customer payment is to be taken during the interest-test phase.
- [ ] No actual customer interest test or sales campaign has started. No sales forecast or category profitability is claimed.


## ZEEMARK PAY and USD treasury architecture — 4 December 2026

- [x] Decision confirmed: ZEEMARK owns its payment brand, checkout, transaction ledger, supplier payable/settlement controls and refunds; a licensed PSP/bank partner handles regulated card processing and settlement.
- [x] Payment flow defined: customer pays online at ZEEMARK checkout; PSP captures payment; cleared net settlement reaches ZEEMARK USD Operating Account; ZEEMARK separately pays suppliers under written post-payment terms and retains the residual after fees, refunds, chargebacks and taxes.
- [x] Added migration 0013 for private orders, order items, payment records, supplier payment terms, supplier orders, supplier settlements and financial ledger entries.
- [x] Migration 0013 applied successfully to Supabase project `oyplifwgdduxzlqzharj`.
- [x] Verified all seven financial/order tables have RLS enabled; anon and authenticated roles cannot SELECT; service_role can SELECT.
- [x] Added migration 0014 for private treasury account metadata, with USD operating and reserve account roles. Migration applied successfully.
- [x] Treasury registry intentionally stores metadata and masked suffix only; no full bank account numbers, passwords, card data or provider secrets.
- [x] Documented two-account banking design and bank/PSP due-diligence checklist in `docs/finance/usd-bank-account-plan.md`.
- [x] Added domain tests for supplier routing and settlement gates; supplier settlement requires captured payment, cleared funds, approved written terms and supplier acceptance/fulfilment status.
- [x] Founder reports that M.E.M. SARL already has a corporate bank account.
- [ ] Existing M.E.M. SARL account holder, active status, currency/fresh-USD treatment, e-commerce suitability, incoming PSP settlement acceptance and international supplier-transfer capability remain unverified.
- [ ] No separate ZEEMARK account has been opened; do not open duplicate accounts until the existing account is assessed.
- [ ] No licensed PSP selected or merchant account approved; no real card payments, refunds or supplier bank payouts are active.
- [ ] Supplier post-payment credit terms remain unnegotiated and unsigned.
- [ ] Typecheck, unit tests, CI and Render deployment for these latest commits still require verification.


## Pre-incorporation completion programme — 4 December 2026

- [x] Founder confirmed the ZEEMARK brand itself is not separately incorporated.
- [x] Founder later reported that M.E.M. SARL is an existing Lebanese import/export company with a corporate bank account; the legal sequence is revised to assess M.E.M. SARL as the candidate ZEEMARK-LB operator before considering a new incorporation.
- [x] Added master readiness plan at `docs/operations/pre-incorporation-readiness-plan.md`, covering pre-registration boundaries, Lebanon-first scope, supplier evidence gates, China-to-Lebanon delivery/import proof, category compliance, technology completion, legal establishment sequence, banking/PSP activation and release gates.
- [ ] Lebanese counsel/accountant to confirm legal form, activity wording, shareholder/manager/beneficial-owner requirements, current capital and filing requirements.
- [ ] No-cost supplier and courier enquiries to obtain written Lebanon route, landed-cost, importer-of-record, customs, returns and post-payment terms.
- [ ] Customer checkout/order lifecycle, staff authorization and end-to-end sandbox tests remain to be implemented and verified.
- [ ] No paid commitments, new incorporation filing, supplier contract or PSP account authorized or completed. M.E.M. SARL's reported existing bank account is not yet approved for ZEEMARK marketplace settlement.


## Existing Lebanese company — founder update, 5 December 2026

- [x] Founder reports that an existing Lebanese company, **M.E.M. SARL**, is registered in Lebanon.
- [x] Founder reports that M.E.M. SARL is officially registered for import/export activities.
- [x] Founder reports that the company is owned by the founder's sister, who is also the founder's business partner.
- [x] Founder reports that the company already has a bank account.
- [x] ZEEMARK's working plan is updated to assess M.E.M. SARL as the candidate legal operating/importing foundation for ZEEMARK-LB, rather than assuming a new company must be incorporated immediately.
- [ ] Documentary verification remains outstanding: current Commercial Register extract, articles/business objects, tax/VAT/customs status, import/export evidence, manager/signatory authority and bank account holder/permissions have not been reviewed in this project.
- [ ] Confirm whether the founder is a registered partner/shareholder, manager, authorized signatory or holds a written company mandate; personal partnership does not itself establish legal signing authority.
- [ ] Lebanese counsel/accountant must confirm whether M.E.M. SARL's existing objects and registrations cover ZEEMARK's exact marketplace/e-commerce, customer invoicing, import, resale and contracting activities.
- [ ] Existing bank must confirm in writing whether its account supports ZEEMARK's intended e-commerce activity, incoming licensed-PSP settlements and international supplier transfers.
- [ ] PSP underwriting, import/customs requirements and product-specific permits remain separate launch gates.
- [ ] No new incorporation filing, bank/PSP commitment, supplier purchase, customer collection or paid service has been initiated by this update.
- [x] Detailed assessment and evidence checklist recorded in `docs/legal/existing-company-integration.md`.


## Lebanon payment provider onboarding — 5 December 2026

- [x] Whish Money / Whish Pay added as a priority local merchant-provider candidate for ZEEMARK-LB.
- [x] Founder reports having a personal Whish account and believes a Whish Business account can be opened using M.E.M. SARL documents.
- [x] Decision recorded: do not use the founder's personal wallet for ZEEMARK business collections; apply for a merchant/business facility in M.E.M. SARL's legal name after company/signatory verification.
- [x] Written due-diligence checklist added at `docs/finance/lebanon-payment-provider-onboarding.md`, including Visa acceptance, API/sandbox, marketplace approval, settlement-to-bank route, withdrawal limits, fees, refunds and chargebacks.
- [x] MontyPay, NetCommerce, areeba, COD and bank transfer retained as comparison candidates; none is represented as approved or integrated.
- [ ] Whish Business onboarding requirements and merchant application not yet received/submitted.
- [ ] Whish wallet and Visa merchant acceptance scope, marketplace permissions, settlement destination, limits and merchant fees not yet confirmed in writing.
- [ ] No Whish Pay API credentials or sandbox tests; no customer payments are active.


## ZEEMARK Media Agency — product direction, 5 December 2026

- [x] Founder approved an integrated ZEEMARK Media Agency, with ZEEMARK as its first client and external-client servicing as a later revenue stream.
- [x] Product specification committed at `docs/architecture/media-agency.md`.
- [x] Defined specialist agent roles for research, strategy, art direction, image creative, video creative, copy/localization, social publishing, ads, partnerships, SEO, analytics and compliance.
- [x] Defined visual outputs: product creatives, homepage/Hot Deals banners, social posts/stories/carousels, ad variants and short-video creative packs.
- [x] Defined human approval gates for public publishing, outreach, paid campaigns, spend and factual product/offer claims.
- [x] Defined country/client isolation, private asset handling, rights tracking and provider-secret security requirements.
- [ ] Dashboard module, database schema, asset library, agent orchestration and template renderer are not implemented yet.
- [ ] Generative image/video provider and social publishing integrations are not connected; no API credentials or paid usage authorized.
- [ ] External-client workspaces, agency billing and reporting are later-phase work.


## Database maintenance — 8 December 2026

- [x] Confirmed direct Supabase connector access to the existing project `zeemarkt-lb-dev` (`oyplifwgdduxzlqzharj`), status `ACTIVE_HEALTHY`; no replacement project was created.
- [x] Confirmed Auth currently contains zero users. No staff accounts have been created or invited.
- [x] Optimized the three `promotions` staff RLS policies by wrapping stable Auth helper calls in scalar SELECTs; verified the resulting policy definitions.
- [x] Merged the public and staff promotion SELECT rules into one policy with equivalent public visibility and country-scoped staff visibility.
- [x] Re-ran Supabase issue checks: the three RLS initialization-plan warnings and duplicate permissive SELECT-policy warning are cleared.
- [x] Ran rollback-only authorization checks confirming that non-staff app_metadata and wrong-country staff claims are rejected by `staff_review_promotion`.
- [ ] One Supabase security advisory remains for the exposed `SECURITY DEFINER` promotion-review RPC. Its body checks authenticated identity, trusted app_metadata role and country before any operation; its grants exclude anon. Do not change its execution mode until it can be safely tested with a real trusted staff account.
- [ ] Staff provisioning remains blocked until the authorized ZEEMARK project-owner session is confirmed. Do not use an unrelated Supabase organization or project to provision ZEEMARK staff.
- [ ] Staff provisioning, real staff-console testing, supplier/product onboarding, customer checkout and payment activation remain outstanding.


## Live storefront verification — 8 December 2026

- [x] Public ZEEMARK-LB homepage and catalogue opened successfully in a real browser.
- [x] Six active Lebanon categories are visible; category selection filters the catalogue in place.
- [x] Render deployment `dep-dcbkfoflot8c73f1m0j0` for commit `5a17aacc639c406dbdd12f3e459e6767323dd999` reached `live`.
- [x] The latest deployment contains documentation only; no application behavior or production data was changed by the deployment.
- [x] Render Free cold-start delay observed at approximately 25–40 seconds before the first page became available.
- [ ] No approved supplier or product records exist, so the live product catalogue remains empty.
- [ ] Customer cart, checkout, customer accounts, order lifecycle, payment collection, refunds and supplier settlement are not live.
- [ ] Staff provisioning and authenticated staff workflow testing remain blocked; no trusted Lebanon staff account has been created or invited in this work session.
- [ ] No supplier has been contacted, sampled, independently verified or approved; no customer funds or supplier payments are active.

## Media Agency first creative workflow — 8 December 2026

- [x] Added the `@zeemarkt/media-agency` domain package with campaign brief generation and Vitest acceptance tests.
- [x] Added staff-only route `/admin/media.html` and linked it from the operations console.
- [x] Added English/Arabic caption drafts, platform format/aspect-ratio presets, product-faithful visual prompts and pre-approval checklist.
- [x] Draft validation requires verified product facts and prevents unsupported discount language; Hot Deal drafts require a supplied verified price or discount.
- [x] Browser-local drafts are scoped by country and authenticated staff user.
- [x] Added `docs/architecture/media-agency-toolbox.md` assessing EGYMOD3 creative references and the Pippit AI free tier; no third-party service was integrated or purchased.
- [x] GitHub Actions CI passed for the implementation (typecheck, tests and application build).
- [x] Render deployment for commit `d7d8646b686fe641d5d1e3a62264ed714cb968b9` reached the live service; the operations page links to `/admin/media.html`, and the live route was fetched successfully.
- [ ] Drafts are not yet stored in Supabase; no shared asset library, asset provenance database, image-generation API, approval queue, social connection, publishing or analytics is active.
- [ ] No external service credentials, paid credits, subscriptions, or advertising spend have been added.



## AI agent toolkit decision — 8 December 2026

- [x] Reviewed the 20-repository AI-agent article and checked current official documentation for the TypeScript Agents SDK, LangGraph, and n8n.
- [x] Added the architecture decision at `docs/architecture/ai-agent-toolkit.md`.
- [x] Selected the OpenAI Agents SDK for TypeScript as the proposed first agent runtime; MCP as the connector standard; n8n Community Edition as an optional internal automation layer.
- [x] Reuse the existing ZEEMARK specialist role files and Media Agency domain package; do not duplicate role instructions or validation logic.
- [x] Defined country isolation, least-privilege tools, audit logging, and human approval gates for supplier approvals, publishing, orders, payments, refunds, and payouts.
- [x] Deferred overlapping frameworks and separate memory/vector systems to avoid unnecessary dependencies and costs.
- [ ] No agent framework packages have been installed and no executable agent runtime has been deployed.
- [ ] 9Router/provider compatibility, model/tool-call behavior, evaluation results, and operating costs must be tested before activation.
- [ ] First implementation should be a read-only Supplier Research Assistant in a non-production/test context.


## AI agent skills engineering workflow — 8 December 2026

- [x] Reviewed the five agent-skill collections from the KDnuggets article and confirmed the five upstream GitHub repositories.
- [x] Added root `AGENTS.md` with ZEEMARK-wide coding-agent instructions, test-first delivery, verification, security and country-isolation rules.
- [x] Added `docs/engineering/agent-skills-playbook.md` mapping selected practices from Superpowers, Matt Pocock Skills, ECC, Awesome LLM Apps and Addy Osmani Agent Skills to ZEEMARK.
- [x] Adopted one shared delivery workflow: understand, specify, plan, test, implement, verify, review, ship and record evidence.
- [x] Explicitly avoided copying entire upstream skill collections or installing overlapping frameworks; existing eight ZEEMARK role files and current engineering toolchain remain authoritative.
- [ ] No upstream skill bundle, hooks, self-modifying agent, new package or executable workflow has been installed by this documentation change.
- [ ] Apply the playbook to the next code change and verify its tests/CI; security scanning and additional skill modules remain subject to separate evaluation.


## Supplier qualification scoring — 8 December 2026

- [x] Added a tested shared supplier score in `@zeemarkt/catalog-domain`, using the existing Lebanon standard weights (15/20/15/15/15/10/10).
- [x] Mandatory evidence gates override the score; missing gates return `pending_review`.
- [x] Score bands are encoded as controlled-pilot eligible (85–100 with every hard gate passed), conditional (70–84), and hold (below 70).
- [x] Supplier sourcing role instructions now require traceable, timestamped evidence and use of the shared scorer; scores do not authorize supplier approval, outreach, purchases or payments.
- [ ] No supplier has been contacted, verified, approved, sampled or added to production by this code change.


## Customer cart implementation — 9 December 2026

- [x] Added a country-scoped browser cart to the storefront; Lebanon and Egypt selections use separate storage keys.
- [x] Customers can add products, change quantities (maximum 10 per product), and remove cart lines.
- [x] Cart contents are reconciled against currently published products when opened; prices are re-read from current effective catalogue price rules rather than trusted from browser storage.
- [x] Cart displays per-currency subtotals and explains that it is non-binding.
- [x] Added unit tests for add, increment, quantity caps, remove, malformed/stale selections and immutability.
- [x] GitHub Actions passed typecheck, tests and application build for merge commit `127b562f4c4567cc87e7d6f82471ca5111600764`.
- [x] Render deployment for the cart commit reached `live`; TinyFish browser verification confirmed `/cart` loads its empty-cart state without errors and `/catalogue` shows a working `Cart (0)` link. No products are published yet, so add-to-cart could not be exercised with a real product.
- [ ] No server-side order request is enabled; the cart does not reserve stock, collect personal/payment details, create orders or initiate payment.


## Jewelry supplier desk screening — 9 December 2026

- [x] Rechecked official NihaoJewelry FAQ, business model, after-sales and IP policy pages.
- [x] Rechecked JewelryBund dropship membership, shipping and returns pages.
- [x] Screened two Alibaba seller profiles/catalogues: Yiwu Gaovo Jewelry Co., Ltd. and Dongguan Cherry Stainless Steel Jewelry Co., Ltd.
- [x] Recorded current MOQ, published price examples, dropship fee/payment model, return windows, shipping claims and missing evidence in `docs/suppliers/china-marketplace-shortlist.md`.
- [ ] No candidate is approved; no seller was contacted and no sample, membership or order was purchased.
- [ ] Lebanon delivery quotes, beneficiary/payment terms, independent identity verification, product testing, content rights and post-COD supplier settlement remain unconfirmed.


## Repository verification — 10 December 2026

- [x] Confirmed the repository default branch is `main` at commit `86c3454ec26a5eb968199a90c9f3248c29cec220`.
- [x] Confirmed the latest main-branch CI run (#48183167636) completed successfully on 8 December 2026.
- [x] Confirmed scheduled free storefront health checks #48289647220 (9 December) and #48460829381 (10 December) completed successfully; the latest run passed the homepage, catalogue and cart smoke-check step.
- [x] Reviewed current open pull requests #2, #3, #4, #6, #7 and #15; none was merged during this verification. Existing PR descriptions identify migration review, latest-head CI, provider credentials, or authenticated staff-account verification as outstanding gates on their respective work.
- [x] Reconfirmed the public Lebanon storefront and six-category catalogue as the documented live pilot baseline; this verification did not access production credentials, change database data, deploy, or alter payment settings.
- [ ] First trusted Lebanon staff account and role claims remain unprovisioned; authenticated staff workflows and campaign draft persistence cannot yet be end-to-end verified.
- [ ] Product and supplier tables remain empty; no customer product listings, checkout, payments, supplier orders, or settlements are active.
- [ ] Legal/bank/PSP underwriting and supplier/courier commercial terms remain external launch gates; no commitments or outreach were made.

### Next safe engineering priorities

1. Obtain a trusted Lebanon staff account through the approved account-provisioning process, then verify staff/customer authorization boundaries without exposing service-role credentials.
2. Review the latest heads and required CI for open PRs before any merge; keep draft PRs draft where their own acceptance notes require human approval or unresolved migration review.
3. Continue implementing and testing customer order-request lifecycle only after its non-binding boundary is explicit; do not collect customer payment or create supplier commitments.
4. Keep supplier/product publication, PSP activation, settlement, and production deployment behind their documented human/legal approval gates.


## ZEEMARK Supabase verification — 10 December 2026

- [x] Identified the correct ZEEMARK development project as `zeemarkt-lb-dev` (`oyplifwgdduxzlqzharj`), region `eu-central-1`, status `ACTIVE_HEALTHY`. The separate `imperial-elite-drago-db` project is unrelated and must not be used for ZEEMARK work.
- [x] Confirmed the ZEEMARK project contains the existing country-scoped catalogue, supplier, order, payment, ledger, settlement and campaign tables; all inspected public tables have RLS enabled.
- [x] Read-only aggregate query confirmed zero Auth users, products, suppliers, orders, payments and financial ledger entries.
- [x] Confirmed one active Edge Function, `staff-product-costs`, with JWT verification enabled.
- [ ] No trusted staff Auth user exists; authenticated staff workflows cannot yet be exercised end-to-end.
- [ ] Supabase issue scan reports one warning for authenticated execution of `public.staff_review_promotion`, a SECURITY DEFINER function. Its authorization body and grants require careful review with a trusted staff test account before any change.
- [ ] The issue scan reports no RLS policies on several finance/order tables. These tables appear intended for trusted server-side workflows only; confirm their intended access model and grants before adding policies or changing permissions.
- [ ] No production data, schema, credentials, Edge Function code or deployment settings were changed during this verification.

### Next safe Supabase steps

1. Confirm the authorized project-owner session and provision the first trusted Lebanon staff identity through the approved process.
2. Review the promotion-review RPC security warning and private-table grants without weakening the current server-only boundary.
3. Verify the existing Edge Function and its secret configuration without exposing secret values.
4. Only then run authenticated end-to-end staff and catalogue workflows; do not create demo products or supplier records in production.


## Free storefront health automation — verified 10 December 2026

- [x] GitHub Actions workflow `ZEEMARK Free Storefront Health Check` is active on `main` (workflow ID `446191117`).
- [x] Two scheduled runs verified: #48289647220 and #48460829381; both completed successfully.
- [x] Latest job's route-check step completed successfully for `/`, `/catalogue/` and `/cart/` on `https://zeemark-lb.onrender.com`.
- [ ] Continue monitoring; two successful runs do not prove every six-hour interval is always delivered on time.
- [ ] The check verifies HTTP 200 and non-empty response bodies only; it does not test checkout, authentication, orders, payments or supplier fulfilment.


## Verified continuation — 10 December 2026

- [x] Free GitHub Actions storefront monitor has two verified scheduled successes (9 and 10 December); the latest run passed checks for the Render homepage, catalogue and cart routes. This is an HTTP smoke check, not checkout or fulfilment testing.
- [x] PR #26 merged: operations status and checkout architecture notes updated with the current verification boundaries.
- [x] PR #27 merged: pure non-binding customer order-request lifecycle added to `@zeemarkt/catalog-domain`. It validates LB/EG caller-country match, allowed transitions, timestamps and expiry. It does not persist requests, collect customer data, reserve stock, create orders or trigger supplier/payment actions.
- [x] PR #6 merged: `@zeemarkt/mcp-core` policy-only package added. Automatic MCP tool use is limited to exact allowlisted read-only tools with read-only annotations; unknown/write tools require approval and destructive/high-impact tools are denied.
- [x] CI passed for PR #27 after correcting the export-line ending and invalid-state test typing.
- [ ] MCP server/client runtime is not connected; endpoint DNS/IP validation and network egress controls remain activation gates.
- [ ] The specialist files under `agents/zeemark/` remain role definitions, not autonomous workers.
- [ ] First trusted LB staff account remains unprovisioned; authenticated staff workflows have not been end-to-end tested.
- [ ] No approved suppliers/products, customer checkout, payment provider, live supplier ordering, refunds or fulfilment.
- [ ] Draft PRs #2 (Hot Deals), #3/#4 (Media Agency), #7 (9Router capabilities) and #15 (campaign persistence) require dependency/security review before merge or activation. In particular, no 9Router runtime may be enabled until the local endpoint/model/tool-call compatibility is tested and an approved secure network path exists.


## Integrated Media Agency runtime — 10 December 2026

- [x] Applied and read-back-verified the four timestamped Media Agency schema migrations in the ZEEMARK-LB development project.
- [x] Preserved the existing Campaign Studio table and saved briefs; legacy and integrated campaign enum values remain accepted during rollout.
- [x] Added country-scoped campaign/product links, human approval and append-only event records, audited staff RPCs, and private AI task persistence.
- [x] Added the integrated staff campaign workspace and specialist task runner source to the mainline codebase.
- [x] CI includes Deno typechecking for the private Supabase Edge Function.
- [ ] The Edge Function is not deployed yet; server-side 9Router secrets and a private HTTPS endpoint are not configured.
- [ ] No approved products exist yet, so campaign production cannot be executed against a real catalogue item.
- [ ] The first trusted Lebanon staff Auth account still needs secure provisioning and a real login test.
- [ ] Image/video rendering, social publishing, scheduling and analytics remain disabled; no external actions or advertising spend are triggered.


## Launch-readiness refresh — 10 December 2026

Verified against the current mainline after PR #36:

- [x] PR #36 merged: reviewed product image URLs are included in public catalogue data and rendered only when they pass HTTPS URL validation.
- [x] GitHub Actions CI passed for the PR #36 merge commit.
- [x] Render deployment for merge commit `ac601cdea831c89aaae84313703c4c711baa8a5f` reached `live`.
- [x] No open GitHub issues were returned by the repository issue search.
- [ ] Supabase production-pilot tables remain empty for suppliers, products, orders, payments, supplier orders, supplier settlements and promotions (verified 10 December 2026).
- [ ] The cart remains a saved, non-binding selection; the customer-facing order-request submission flow is not yet enabled.
- [ ] The first trusted Lebanon staff Auth user is still not provisioned. The founder's primary administrator email has already been supplied in project discussions; do not ask the founder to reconfirm it. Provisioning still requires an authorized Supabase project administrator to invite the account and assign trusted `app_metadata` claims.
- [ ] The Media Agent Runner source is in GitHub but is not deployed. The 9Router provider endpoint and server-side secrets are not configured for the hosted runtime.
- [ ] No payment processor approval, customer payment capture, refunds, supplier orders or settlements are active.

### Next execution order

1. Resolve secure first-staff account provisioning through an authorized Supabase project administrator; never create or promote an Auth user through an insecure public bootstrap.
2. Sign in to the deployed admin console and exercise supplier intake, product intake, review and approval with the trusted Lebanon role.
3. Add only independently verified supplier and SKU evidence, including written shipping, dropship, payment, returns and image-use terms.
4. Build and test the non-binding customer order-request submission and staff review workflow without capturing funds or promising stock.
5. Complete payment-provider onboarding and the legally approved marketplace funds flow before enabling paid checkout, refunds or supplier settlement.
6. Configure the 9Router-backed agent runtime only through a secure hosted endpoint and server-side secrets; keep all supplier, publication and financial actions behind human approval.

The Render Free deployment is a pilot environment, not a certification of public-launch readiness. No supplier, product, customer or financial records were seeded as part of this refresh.


## Supplier sourcing continuation — 11 December 2026
- [x] Added **Canivro** as a pending Lebanon wholesale lead. Its official accessories page invites retail-partner wholesale enquiries and says minimums, prices, availability and delivery are confirmed individually; no one-piece MOQ or fulfilment promise is assumed. Source: https://canivro.com/collections/accessories.
- [x] Added **Hersh Jewellery** as a pending Lebanon wholesale lead. Its official About page describes a Beirut silver-jewellery business with a wholesale showroom in Barbir and a 925 silver range. Displayed prices are retail examples only, not ZEEMARK wholesale costs. Source: https://hershjewellery.com/pages/about-us.
- [x] Both supplier records remain `pending_review`; no outreach, approval, sample, purchase or product publication occurred.
- [ ] Written MOQ-one reseller pricing, SKU-level stock, shipping, direct fulfilment, packaging, payment timing, image rights and B2B returns/defects remain unverified.


## Supplier sourcing and production refresh — 11 December 2026 (latest read-back)

- Production Supabase read-back: 84 supplier records; all 84 are `pending_review`; zero approved suppliers; zero products; zero price rules; zero orders. The earlier 77-lead count is superseded.
- Three local jewelry/accessory leads are present in the production supplier table and remain pending:
  - **Sernay** — official site advertises handmade gold-plated jewelry and B2B wholesale inquiries; Beirut/Bourj Hammoud contact is listed. MOQ-one, reseller price list, SKU stock, ZEEMARK fulfilment, image rights and post-order payment are not established. Source: https://ser-nay.com/ and https://ser-nay.com/contact-sernay/.
  - **JLC Atelier** — Beirut-based jewelry/accessory development and manufacturing studio; its site advertises no MOQ and sampling from a single prototype. This is a custom-development/manufacturing lead, not proof of ready-stock single-piece dropshipping. Quote, production lead time, unit economics, fulfilment and content rights require direct written confirmation. Source: https://www.jlcatelier.com/.
  - **STRASSCO** — public business listing describes wholesale and retail beads, crystals and jewelry-making supplies in Zalka. This is a components/supplies lead, not yet a finished consumer-product supplier. Ready-to-sell SKUs, reseller terms, MOQ, fulfilment and price list remain unknown. Source: https://www.strassco.com/ and https://www.gemlis.com/LB/Beirut/446690745514880/Strassco.
- Additional local businesses surfaced for future screening include Jad Jewelry, Orjoan, Cult Wholesale and Deker Bros; public listings suggest relevant wholesale activity but do not prove MOQ-one or direct fulfilment. Do not approve or publish from directory evidence.
- No supplier was contacted, no RFQ was sent, no sample/purchase was made, and no supplier or SKU was approved or published.
- Deployment/CI state at this read-back: commit `10bcc26459d7e059986c8de2ff8cab9c9ae6cda1` has a queued Render deployment and GitHub CI run #452 still in progress. A prior documentation-only commit `6effb7a1b6347d733d246f344c0c55a188ca95fc` is live; later queued commits may supersede it.
- Launch remains blocked by verified one-piece supplier terms and SKU-level economics, plus the absence of approved products. Do not claim ZEEMARK is ready for paid sales.


## Poshewix one-piece pilot SKU desk screen — 11 December 2026

- [x] Added `docs/suppliers/poshewix-one-piece-pilot-candidates.md` with three exact public SKU candidates, source URLs, captured retail/stock snapshots, provisional delivery arithmetic, and the written-evidence gates required before listing.
- [x] Official Poshewix pages confirm single-piece retail and wholesale offers to shops/resellers in Lebanon, but public delivery fees/thresholds conflict across pages; obtain a written destination-specific quote.
- [x] Candidate retail snapshots: Square golden shape ear piercing (6mm), SKU `SK79481336`, public $2.00 / 11 units in the prior supplier-record snapshot; Butterfly Pearl Drop Earrings, SKU `4114418126`, public $5.00 / 4 units in that snapshot; Stainless steel small Clover Bracelet, SKU `SK74644392`, public sale $3.50 / 4 units in the current public search result.
- [ ] None of these retail prices is a ZEEMARK wholesale cost. No reseller discount, image-use licence, direct fulfilment, neutral packaging, stock reservation, post-order payment or B2B defect/return agreement has been confirmed.
- [ ] No product row was created, no supplier status changed, and no supplier was contacted or purchased from. Do not publish until all mandatory gates are documented and approved.
- [ ] This commit is documentation-only; Render deployment and CI must be checked separately before describing it as live.


# Production verification — 13 December 2026

## Live checks
- Supabase project `ZEEMARK-LB-PRODUCTION` (`dkjjxhpxrpomehizbskj`) reports `ACTIVE_HEALTHY` on PostgreSQL 17.12.
- Live supplier query: 106 Lebanon supplier records; all 106 are `pending_review`. No supplier is approved.
- Live operational counts: 0 products, 0 product price rules, 0 customer orders, 0 supplier catalogue import rows, 0 Google demand observations and 0 product opportunity scores.
- Supabase Auth contains one user. Its trusted `app_metadata` role and country claims have not yet been verified; staff-console readiness remains unconfirmed.
- Render service `zeemark-lb` is on the Free plan in Frankfurt, auto-deploys from `main`, and its latest observed deployment `dep-dcf0t6p5efls73e78p9g` is `live` for commit `4f38f5437051a74f6414bca2d1acb2c53dba28d9`. Runtime logs show Next.js became ready and Render reported the service live.

## Security review findings requiring owner-level review
- Supabase Security Advisors currently report leaked-password protection disabled.
- Advisors also report two authenticated-callable `SECURITY DEFINER` functions: `staff_approve_product_with_landed_pricing` and `staff_review_promotion`. Do not change grants or function security mode until trusted staff call paths and function bodies have been reviewed.
- Advisors report several RLS-enabled tables without policies. Review each table's intended access model and whether it is in an exposed schema before adding policies or grants; do not apply blanket policies.

## Current launch blockers
- Supplier verification and written one-piece fulfilment/returns/image-rights/payment evidence remain outstanding; 106 pending leads are not approved partners.
- No real SKU is approved or published, so a real-item customer order journey cannot yet be completed.
- No payment capture, refunds, supplier purchases, settlements or automated supplier ordering are active.
- Google Keyword Planner CSV import code exists, but no demand evidence has been imported; provider credentials and country geo-target configuration still need confirmation.
- Nanobrowser remains a documented supervised research workflow; installation, 9Router connection and CSV smoke test are not verified.
- Desktop Commander currently reports no connected computers. Tailscale connectivity alone does not provide ChatGPT with Windows shell or desktop access.

No supplier was contacted, no product was published, and no financial or customer-facing production behavior was changed during this verification.


# Production verification addendum — 13 December 2026, 06:50 Lebanon time

## First-admin and privileged product review path
- Rechecked production `auth.users` without retrieving identity or email fields: exactly one Auth user exists, with trusted `raw_app_meta_data.role=catalog_admin` and `raw_app_meta_data.country_code=LB`. The first-admin claim check is now verified; this does not by itself prove the browser login works end-to-end.
- Read-only inspection of `public.staff_approve_product_with_landed_pricing` confirms it is `SECURITY DEFINER`, has a fixed `search_path`, and checks `auth.uid()`, trusted app-metadata role (`catalog_admin` or `supplier_manager`), marketplace country, pending/unpublished state, source and image URLs, approved/verified supplier, Lebanon shipping, explicit stock confirmation, and complete landed-cost inputs before it creates a price rule and publishes.
- The product-review page intentionally calls this RPC using the authenticated staff session. Its migration revokes `PUBLIC` and `anon` execution and grants only `authenticated`; the RPC is therefore a deliberate staff action, not an anonymous endpoint. Do not revoke the authenticated grant or switch to `SECURITY INVOKER` without redesigning the review flow. Continue to keep the trusted app-metadata claim issuance restricted to administrators.
- The separate `staff_review_promotion` function is also authenticated-callable and `SECURITY DEFINER`; its body checks identity, trusted staff role and country, but its current application call path has not yet been traced. Leave its ACL unchanged until that trace is complete.

## RLS advisor interpretation
- Current advisors report 19 public tables with RLS enabled and no policies (INFO), plus the two authenticated-callable `SECURITY DEFINER` functions (WARN) and leaked-password protection disabled (WARN).
- RLS-enabled tables with no policies fail closed for API roles, but the current privilege matrix includes some explicit grants to `anon` or `authenticated` (including promotions and internal media-campaign tables). Do not add generic policies or broad grants. Review each table against its intended service-role, staff, and public access paths before changing it.
- No production grants, policies, function ACLs, Auth settings, supplier records, product records, or customer-facing behavior were changed during this check.

## Deployment status
- Render deployment for documentation commit `0201ba2f585a2b1e47695b75337d1017686e60cf` was still `update_in_progress` at the latest check. The preceding README update commit `e50956194c32fcf4c5c1027dd835e5072e82a7fc` had reached `live`. Do not describe the newest status-document update as live until Render reports `live`.


# Supplier qualification and outreach — 13 December 2026

## Live register reconciliation
- The Lebanon supplier register now contains 108 records, all still `pending_review`. No supplier was approved and no product was created or published.
- Two additional lingerie/underwear leads were added after checking their public business pages: Doucette (official wholesale page for underwear, clothing, sleepwear and socks) and Fox Lingerie (brand owner/contact details confirmed, but wholesale capability is not yet established).
- Working classification from the current verification notes (one primary bucket per record): 17 beauty/cosmetics, 25 fashion/apparel, 6 home/lifestyle, 43 jewellery/accessories, 2 lingerie/underwear, 15 other/unclear. This is a research-note classification, not a final catalogue taxonomy.
- Three duplicate-name pairs were identified and deliberately left untouched pending reconciliation: Kallas Wholesale Jewelry, R1 Outlet and Silver City Jewellery. There are 105 distinct names after accounting for those three duplicate rows; records were not deleted or merged.
- No supplier currently has verified ZEEMARK-ready one-piece dropshipping, direct-to-customer dispatch, stock sync, image licence, returns/defect handling and post-customer-order payment terms. Public retail or wholesale claims do not establish these terms.

## Partnership outreach sent
- Twelve individual, category-specific emails were sent from the ZEEMARK Gmail account on 13 December 2026: Poshewix, JLC Atelier, Adourian Jewelry, Armanor, Abdul Ghani Trading (AGT), Mains Câlines, BYCOP, Romex, Ste. Assaad Gabriel & Fils, Maison Khatib, Doucette and Fox Lingerie.
- The messages requested catalogue and reseller pricing, MOQ, stock confirmation, one-piece supply, direct-to-customer fulfilment, neutral packaging, image/content permission, delivery, returns/defect handling and payment/settlement terms. They did not promise exclusivity, order volumes, or payment commitments.
- The emails are sent; supplier replies have not yet been verified. Outreach is not supplier approval. All corresponding supplier records remain `pending_review`.
- Public email/contact fields were enriched in the existing supplier records where a reliable public address was found. Adourian and Armanor contact emails came from the public World Jewellery exhibitor catalogue; other updated addresses were taken from the respective official business pages or public authority listing. These contacts still require response and business verification.
- 2H Metals was not emailed because the available evidence points to jewellery-making materials/tools rather than finished retail products; its contact details were recorded, but it remains a lower-priority referral/component lead.

## Next qualification gates
1. Triage replies by category and verify legal business identity, current catalogue and product-level price/stock.
2. Reject or deprioritize suppliers that require inventory pre-purchase or batch MOQs incompatible with the launch model, unless a small test batch is explicitly approved.
3. Obtain written confirmation of per-order fulfilment, shipping cost and SLA, neutral packaging, image rights, returns/defects, and payment timing.
4. Only then approve a supplier and move exact SKUs into product import/review; no supplier email alone qualifies a product for publication.
5. Continue filling the lingerie gap beyond these two exploratory leads and investigate the 15 other/unclear records before treating the 108-record pool as complete.

# Supplier qualification expansion — 13 December 2026 (latest read-back)

## Live register
- Production Supabase read-back after this update: **112 Lebanon supplier leads; all 112 remain `pending_review`; zero approved; 14 records contain a public contact-email field.**
- The three previously identified duplicate-name pairs remain untouched. Current working distinct-name count is 109; no records were merged or deleted.
- Four additional lingerie/underwear leads were added as pending research candidates: **Feitrouni Confection Sarl** (Baabda manufacturer/wholesaler; +961 5 463 936), **Haddad Trading Co. Ltd. / Ellina** (clothes and underwear; ellinalingerie.com; directory phone +961 1 352 629), **Retail Systems SAL / Nai Lingerie** (men's, women's and children's underwear/nightwear; nailingerie.com; directory phone +961 4 916 624), and **Maison du Cotton** (Bauchrieh lingerie/nightwear manufacturer/distributor; no verified direct contact found in this pass).
- These four are directory-supported leads, not approved suppliers. Their contact channels, current operating status, wholesale prices, MOQ one, live stock, direct dispatch, neutral packaging, image rights, returns and payment timing still require direct confirmation. No email was sent to them because a reliable email address was not established.

## Supplier mailbox and outreach
- Inbox review found no supplier replies to the 12 ZEEMARK partnership enquiries as of this check. The 12 sent messages remain confirmed in Sent.
- Do not send to placeholder or malformed email fields. In particular, the public Sernay email is masked in available directory output; obtain a working address or use its verified contact form/phone rather than guessing.
- 2H Metals remains a component/tool lead, not a confirmed finished retail supplier, and was not emailed.
- All suppliers remain `pending_review`; no product rows, price rules, or orders were created.

## Commercial priority and launch economics
- **First local test candidate: Poshewix jewellery.** Its official pages advertise single-piece sales and wholesale offers to shops/resellers in Lebanon. Its contact FAQ currently states USD 3 delivery in Beirut and USD 4 outside Beirut, free above USD 50; its homepage separately advertises free delivery above USD 40 and different delivery wording. Treat the conflicting public terms as provisional and obtain one written, destination-specific quote. Public retail prices are not ZEEMARK reseller costs. Sources: https://poshewix.com/ and https://poshewix.com/pages/contact.
- This means low-priced single-item orders are unlikely to absorb a USD 3–4 delivery charge profitably unless the customer pays delivery separately or the basket is large enough. Prioritise multi-item baskets, bundles and add-ons; do not subsidise free delivery until the full basket contribution is modelled.
- **Lingerie sourcing priority:** Feitrouni, Ellina/Haddad, Nai Lingerie and Doucette have the strongest documented category fit in this expansion. Ask first for their current wholesale catalogue and size/colour matrix, then MOQ one, stock reservation, order-level dispatch, packaging, image rights, returns and post-order settlement. Fox Lingerie remains a brand/contact lead only until it confirms wholesale supply.
- **Pricing engine:** the merged `calculateSellingPrice` domain function and its CI tests are present on main. It blocks publication when any landed-cost input is missing and calculates against fixed landed costs, percentage payment fees and a target gross margin. Real supplier quotes, customs/duty, courier rates, payment fees, refunds/returns reserve and any tax treatment must be supplied; the engine does not infer them.
- No supplier agreement or product is yet proven profitable. Keep all leads pending until written commercial terms and SKU-level contribution margins pass review.

## Current verified engineering state
- Latest mainline GitHub Actions CI runs for the supplier README and operations-status updates completed successfully.
- Earlier feature-branch CI failures on the selling-price calculator were followed by successful runs and a successful merge to main; do not treat those superseded failures as current mainline failures.
- Render deployment for the newest documentation commits must still be checked before claiming these documentation updates are live.

## Lebanon courier economics and quotation outreach — 13 December 2026
- Public courier research identified three relevant merchant-delivery candidates:
  - **MIK Express** — official pages advertise delivery starting at USD 4/order, 24–48-hour service, daily pickups and daily COD payouts; exact rates depend on parcel and volume. Contact: Info@mikexpress.com. Sources: https://mikexpress.com/delivery-services-lebanon/ and https://mikexpress.com/contact/.
  - **Wakilni** — official e-commerce page describes COD/card-on-delivery, Lebanon coverage and weekly or twice-monthly collection payouts; published range is USD 6–15+, subject to quote. Contact: frontdesk@wakilni.com. Source: https://www.wakilni.com/e-commerce.
  - **PickApp** — official site describes nationwide delivery and logistics for businesses; contact info@getpickapp.com. Source: https://getpickapp.com/.
- Three separate non-binding quotation emails were sent from the ZEEMARK Gmail account. They ask whether the courier can collect individual orders from multiple supplier locations, deliver directly to customers, handle COD and settlement, manage failed deliveries/returns, provide tracking/API and quote volume tiers. No volume, exclusivity, payment or service commitment was made.
- Critical fit test: the ZEEMARK supplier-direct model requires pickup from third-party supplier locations. A courier that only collects from one merchant warehouse may not fit without changing the operating model. Do not assume a public starting rate includes remote supplier pickups, COD fees, returns or failed-delivery charges.
- Courier prices are not yet confirmed for ZEEMARK. Keep them as provisional benchmarks only and obtain written quotes before finalising basket thresholds or product pricing.

- Follow-up clarification sent in all three courier threads: ZEEMARK's intended customer flow is online prepayment through ZEEMARK checkout and a licensed payment provider. COD is not the planned primary payment method; courier quotes should focus on prepaid parcel collection/delivery and failed-delivery/return costs. COD rates were requested for comparison only.

# Jewellery lead expansion — 13 December 2026 (latest read-back)

- Production Supabase read-back: **116 Lebanon supplier leads, all 116 pending_review, zero approved, and 19 with a public contact-email field**.
- Duplicate check still returns only three duplicate-name pairs: Kallas Wholesale Jewelry, R1 Outlet and Silver City Jewellery. No merges or deletions were performed; working distinct-name count is 113.
- Working research-note classification now totals 17 beauty/cosmetics, 25 fashion/apparel, 6 home/lifestyle, 47 jewellery/accessories, 6 lingerie/underwear and 15 other/unclear.
- The 2025 Watch & Jewellery Middle East Show exhibitor catalogue provided public contact emails for additional Lebanon jewellery leads. 2M Silver Jewellery's record was enriched; Davio Jewelry, GP Luka, Rora Jewellery and VHP Jewelry were added as pending leads. Individual category-specific partnership enquiries were sent to all five contacts. Exhibitor-listing evidence does not prove current operating status, wholesale access, MOQ one, stock, direct fulfilment, image rights or payment terms.
- Latest 13 December supplier outreach total: **17 individual partnership enquiries** (the earlier 12 plus these five). Supplier replies have not been verified. All leads remain pending review.
- No products, product price rules, customer orders or supplier approvals were created.
- Source for the additional jewellery contacts: 56th Watch & Jewellery Middle East Show exhibitor catalogue, September 2025, Lebanon entries pp. 82–85: https://mideastjewellery.com/wp-content/uploads/2025/10/WJ-Catalog.pdf.

## Payment gateway verification — 13 December 2026
- ZEEMARK sent a non-binding merchant/marketplace integration enquiry to **info@whish.money**. It asks for corporate onboarding, Whish Pay/API and card acceptance, fees, settlement timing, marketplace/merchant-of-record eligibility, supplier payouts, refunds and disputes. No account application, activation or commitment was made; no reply is verified yet.
- Public Whish information confirms corporate-account applications for legally registered companies, a stated 3–5 business-day review after complete documents, and a USD 30,000 corporate-wallet balance limit. Whish Pay is described as a website/app gateway for Whish-wallet payments; payment links can accept card payments into a Whish wallet. The public schedule lists 3% for payment links but does not publish a clear Whish Pay merchant-gateway rate. Do not assume direct card acquiring or marketplace split settlement.
- MontyPay's official 21 October 2026 gateway KFS lists USD 150 setup/domain, USD 35 monthly/domain, 2% local-card fee, 3.5% international-card fee, 1.5% digital-wallet fee and USD 0.30 per transaction; settlement is T+2 in USD/LBP depending on account, with weekly digital-wallet payouts. At low volume the fixed fees are a meaningful per-order burden. This is a published benchmark, not an approved provider or final negotiated quote.
- BDL Decision 13790 Article 39 requires prior BDL licensing and PCI DSS for non-bank payment facilitators. The ZEEMARK marketplace/funds flow must be confirmed with the licensed provider and Lebanese counsel; do not treat a standard merchant wallet as escrow or split-settlement authorization.
- Detailed comparison and sources: `docs/payments/lebanon-gateway-options.md`.

## Order-level profitability engine — 13 December 2026
- PR #78, `feat/order-contribution-profitability`, was merged to main as `f1b204e39fc4b8e4635a87096f24e498eac45d47` after CI passed typecheck, Supabase Edge Function typecheck, tests and application builds.
- Added `calculateOrderContribution` in `packages/catalog-data/src/order-contribution.ts` and exported it from the package.
- The function calculates merchandise contribution after discounts, supplier cost, supplier dispatch, duties/taxes absorbed, packaging/handling, courier cost net of customer shipping recovery, payment fees, returns/failed-delivery reserve and customer-acquisition cost. It returns contribution before/after CAC, break-even CAC, contribution margin and target-margin status; it blocks calculation when required inputs are missing.
- Customer-paid delivery is excluded from merchandise revenue and offsets courier cost only up to the actual courier cost. Percentage payment fees are calculated on the full checkout amount, including shipping.
- This is a domain helper only. It is not yet wired into the staff/order UI, live order records or database fields, and it does not include allocated fixed overhead. Do not claim the live product automatically blocks unprofitable orders until that integration is built and tested.
- Updated operating rules: `docs/suppliers/profitability-gates.md`.

- Whish Money acknowledged the merchant/marketplace enquiry with support ticket **2456733** and stated it is under review. This is an acknowledgement only; no merchant eligibility, fees, integration or marketplace approval has been confirmed.

## Order profitability integration schema review — 13 December 2026
- Production schema read-back confirmed zero rows in `orders`, `order_items`, `payments` and `supplier_payment_terms`.
- Order/payment/supplier settlement tables remain RLS-enabled and service-role-only; no browser grants were added.
- The existing `create_guest_order_request` creates a request in `awaiting_supplier_confirmation`; it deliberately does not capture payment. No paid checkout is live.
- `payments.processor_fee_minor` is available for actual captured processor fees. Supplier unit cost is snapshotted on order items. Product/order item `delivery_cost_minor` exists but its exact business meaning must be confirmed before mapping it to courier or supplier-dispatch cost.
- Supplier payment terms are structurally designed for settlement after customer funds clear, but there are no approved terms or records yet.
- Integration mapping and safe next steps: `docs/architecture/order-profitability-integration.md`.

## Staff profitability scenario planner — 13 December 2026
- Added `/admin/profitability`, linked from the operations overview. It is restricted to the trusted country `catalog_admin` account.
- The planner uses the merged `calculateOrderContribution` function. Staff can manually enter a basket's merchandise revenue, shipping recovery, discounts, supplier/dispatch/duty/packaging/courier costs, processor fees, returns reserve, CAC and target margin.
- Missing required inputs block the calculation; shipping charged is not treated as merchandise revenue; it offsets courier cost only up to actual courier cost. The tool reports contribution before/after CAC and break-even CAC.
- Scenario values are not saved or sent to Supabase. The planner does not read live orders, create orders, approve suppliers, publish products or collect payment.
- GitHub CI for the planner route and admin navigation passed typecheck, Edge Function typecheck, tests and app build. Render deployment for commit `fdec5d2348263b4872918685e6a971e655266e35` was still updating at the latest check; verify the route after Render reports live.

- Live route check: unauthenticated access to `/admin/profitability` is redirected by the existing staff-access proxy to `/admin?auth=required`. The route is therefore behind the expected country-staff session gate. A signed-in browser test was not performed.
