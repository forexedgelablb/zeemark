# ZEEMARK production read-back — 13 December 2026

This note records a read-only verification of the connected production systems. No production data, credentials, payment settings, supplier records, or deployment configuration were changed.

## Verified infrastructure

- Main repository: `forexedgelablb/zeemark`, default branch `main`.
- Render service: `zeemark-lb`, Free plan, Frankfurt, automatic deployment from `main`; service is not suspended.
- Supabase production project: `dkjjxhpxrpomehizbskj`, region `eu-central-1`.
- The production migration registry includes `0025_landed_cost_product_approval`.
- The following Edge Functions are active: `admin-bootstrap`, `order-request`, `staff-order-requests`, `staff-order-status`, `staff-product-costs`, `staff-media-access`, `staff-intelligence`, `staff-google-demand-csv-import`, `staff-google-demand-collector`, and `staff-supplier-catalogue-import`.

## Current production data

- Lebanon categories: 6 active.
- Lebanon supplier records: 116, all `pending_review`; zero approved suppliers.
- Products: zero.
- Customer orders: zero.
- The public order-request function is active, but no approved product exists to exercise a real-item order journey.

Supplier leads are not approved suppliers. No supplier outreach, sample purchase, supplier order, or product publication is implied by these records.

## First administrator

Read-only checks confirm one Auth identity. Its email is confirmed; its email matches the designated bootstrap email; its user ID matches the claimed bootstrap user; and its trusted app metadata is `country_code=LB`, `role=catalog_admin`. The first-admin bootstrap row is marked claimed.

This resolves the previous zero-user/provisioning blocker at the identity-and-role level. A real browser sign-in and end-to-end staff-console authorization test have not yet been recorded, so do not claim those workflows are fully verified.

## Security findings requiring careful review

Supabase's current warning-level scan reports:

1. Leaked-password protection is disabled.
2. Six RLS policies on media/promotion tables have an initialization-plan performance warning.
3. Two authenticated-executable `SECURITY DEFINER` functions: `staff_approve_product_with_landed_pricing` and `staff_review_promotion`.
4. One table/action has multiple permissive SELECT policies on `promotions`.

These are review findings, not proof of compromise. Do not weaken server-only order/finance boundaries or change grants until each function's intended callers, body-level authorization, and application call sites are reviewed.

## Remaining launch gates

- Verify supplier-specific written MOQ-one terms, exact SKU stock, Lebanon delivery, returns/defects, image rights, direct fulfilment, and landed cost.
- Approve a supplier and product only after all evidence gates pass.
- Test authenticated staff sign-in and role boundaries.
- Test a real non-payment order request against an approved SKU.
- Complete legal, bank, and licensed payment-provider underwriting before enabling customer payment collection.
- Keep purchases, publication, payments, refunds, and settlements behind explicit human approval.

## Verification boundary

This was a read-only production inspection plus a documentation update proposal. It did not send supplier messages, create products, approve suppliers, collect customer data, charge customers, or change production schema/data.
