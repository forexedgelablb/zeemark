# ZEEMARK

ZEEMARK is a curated, supplier-connected marketplace platform for independent country markets.

## Country marketplaces

- **ZEEMARK-LB** — Lebanon; first live pilot.
- **ZEEMARK-EGY** — Egypt; next rollout using the shared codebase and independent country infrastructure.

## Current Lebanon pilot — verified 13 December 2026

- Public storefront: https://zeemark-lb.onrender.com
- Public catalogue: https://zeemark-lb.onrender.com/catalogue
- Hosting: Render, Free plan, Frankfurt region; service `zeemark-lb`, connected to `forexedgelablb/zeemark` on `main`.
- Production database: Supabase project **ZEEMARK-LB-PRODUCTION**, ref `dkjjxhpxrpomehizbskj`, region `eu-central-1`, status `ACTIVE_HEALTHY`.
- Catalogue data: six active Lebanon categories, 116 supplier leads pending review, zero approved suppliers, zero products and zero customer orders.
- First-administrator bootstrap is claimed: production has one email-confirmed Auth identity whose invited email matches the bootstrap record, whose user ID matches the claimed bootstrap user, and whose trusted app metadata is `country_code=LB` and `role=catalog_admin`. Browser sign-in and staff-console workflows still require end-to-end verification.
- Active Edge Functions include public non-payment `order-request` and authenticated staff order review/status endpoints.
- One-piece customer ordering is supported by the request validation (quantity 1–10); products must still pass the supplier's exact-SKU one-piece, stock, delivery, image-rights and landed-cost gates before publication.
- No card payment capture, paid checkout, refunds, supplier purchases, or supplier settlements are active.

## Business model and operating safeguards

1. One shared, modular codebase; independent country deployments.
2. Separate country data, credentials, payment providers, suppliers, orders, fulfillment, and financial records.
3. No owned physical inventory in the initial marketplace model.
4. Human approval for supplier purchases, payments, refunds, publication and other sensitive actions.
5. Supplier and product records remain unpublished until evidence-based review is complete.
6. Prefer free or low-cost infrastructure until actual usage justifies upgrades.

## Existing Lebanese company foundation — founder-reported

The founder reports that **M.E.M. SARL** is an existing Lebanese company with import/export activities and a bank account. Its suitability as ZEEMARK's legal operator, the founder's authority, bank/PSP acceptance and the precise funds flow still require documentary and professional verification. Do not treat this as legal, bank or PSP approval.

## Technology

- TypeScript and pnpm workspaces
- Next.js storefront and operations console
- PostgreSQL/Supabase for catalogue data and authentication
- Render for hosting
- 9Router planned as the AI model gateway

## Repository map

- `apps/storefront` — public storefront and staff console
- `packages/catalog-data` — Supabase catalogue access and validation
- `packages/catalog-domain` — catalogue, pricing and order workflow domain logic
- `agents/zeemark` — specialist role instructions (not autonomous workers)
- `docs/architecture` — system boundaries and workflow specifications
- `docs/operations/status.md` — project verification history

## Not yet live

Supplier feeds and direct integrations, automated supplier purchasing, paid checkout and payment orchestration, refunds, live fulfillment, autonomous AI agents and ZEEMARK-EGY deployment are not active.
