# ZEEMARK live verification — 10 December 2026

## Deployment

- [x] Main repository: `forexedgelablb/zeemark`, branch `main`.
- [x] Hot Deals integration merged in PR #31 at commit `0c99bb6a473c915d3297aef4675ec2e9eae790fc`.
- [x] Render service `srv-dc9a1jrrjlhs73bnq7e0` deployment `dep-dcd93aflk1mc73daevt0` reached `live` at 11:50:10 UTC on 10 December 2026.
- [x] The deployment includes the homepage Hot Deals section and dedicated `/hot-deals/` page.
- [x] The public promotion reader exposes only customer-safe offer fields; supplier cost and review metadata remain private.
- [ ] The promotions table currently has zero rows. No product, supplier, discount or customer offer has been fabricated.
- [ ] A live browser route check for `/hot-deals/` was not completed in this verification; Render reported the deployment as live.

## Current Supabase verification

Project: `zeemarkt-lb-dev`, ref `oyplifwgdduxzlqzharj`, region `eu-central-1`, under the Supabase organization `charbel oneissy`. This is distinct from the GitHub owner `forexedgelablb` and from the unrelated Imperial Elite project.

- [x] All inspected public-schema tables have RLS enabled.
- [x] Six Lebanon categories remain seeded.
- [x] Supplier and product tables contain zero rows; the promotions table contains zero rows.
- [x] Orders, payments, supplier orders, settlements, financial ledger and treasury records remain empty and restricted to trusted server-side workflows; no browser SELECT grants were found for the private finance/order records in the earlier grant verification.
- [x] Edge Functions `staff-product-costs` and `staff-media-access` are ACTIVE with JWT verification enabled.
- [x] `staff-media-access` checks trusted `app_metadata` role and country claims; no service-role secret is exposed to the browser.
- [ ] Auth currently has zero users. No trusted Lebanon staff identity exists, so staff-only workflows and campaign persistence cannot yet be end-to-end tested.
- [ ] Supabase issue scan reports one warning: authenticated execution of `public.staff_review_promotion(uuid,text)`, a SECURITY DEFINER RPC. Read-only inspection confirmed it checks `auth.uid()`, trusted `app_metadata.role`, and marketplace `app_metadata.country_code`; it excludes anon. Do not revoke or alter it without a trusted staff test and a reviewed replacement path.

## Repository changes now on main

- [x] PR #30 merged: Campaign Studio draft persistence and staff media access verification.
- [x] PR #31 merged: Hot Deals homepage section, page, public-safe reader, migrations and tests.
- [x] PR #31 GitHub Actions CI passed before merge.
- [ ] PR #4 remains a draft integrated Media Agency foundation; its migrations and latest-head CI/security review must be completed before considering merge.
- [ ] PR #7 remains a draft 9Router capability adapter; it is not deployed or connected. The local 9Router endpoint is not reachable from Render/Supabase and no secure network path has been established.
- [ ] Older PRs #2, #3 and #15 are superseded in part or in full by merged mainline work (#31 and #30); do not merge them as-is.
- [ ] PR #29 is an older draft status note and may be stale against the merged mainline; use this verification note and the current main branch as the newer record.

## Launch gates — still not cleared

1. Provision the first trusted Lebanon staff Auth user through a supported, secure owner/admin process. Do not insert directly into `auth.users`, expose service-role credentials, or use the unrelated Supabase project.
2. Complete authenticated tests of supplier intake, supplier review, product review/publishing, Campaign Studio save/load, and role/country isolation.
3. Research and independently verify suppliers, obtain written Lebanon shipping, returns, image/resale rights and payment terms, and confirm courier handoff/settlement terms. No supplier has been approved or contacted in this verification.
4. Add genuine, evidence-backed suppliers and products only after the staff workflow and evidence checks pass.
5. Complete legal/accounting review of M.E.M. SARL's suitability and signatory authority, bank settlement suitability, and licensed PSP underwriting for the intended marketplace funds flow.
6. Implement and test customer checkout, persisted order lifecycle, payment confirmation/webhooks, refunds, reconciliation and supplier settlement only after the legal, banking, PSP and supplier gates pass.
7. Keep public launch, real customer collection, supplier purchases, refunds, payouts, paid infrastructure and ad spend disabled until the corresponding approvals are in place.

## Explicit boundary

Render Free remains the pilot host. Supabase remains the database and trusted server-side function layer; it is not replacing Render hosting. This verification did not create users, seed suppliers/products/promotions, change database schema or grants, initiate payments, contact suppliers, or authorize paid services.
