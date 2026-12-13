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
- Catalogue data (live database check, 13 December 2026): six active Lebanon categories; 116 Lebanon supplier leads, all pending review; 113 distinct supplier names after identifying three duplicate-name pairs. Working classification from research notes: 17 beauty/cosmetics, 25 fashion/apparel, 6 home/lifestyle, 47 jewellery/accessories, 6 lingerie/underwear, and 15 other/unclear. Seventeen individual supplier partnership enquiries were sent on 13 December 2026; courier quotation enquiries were also sent separately. Replies and commercial terms are pending. Four lingerie/underwear candidates were added: Feitrouni Confection, Haddad Trading (Ellina), Retail Systems (Nai Lingerie), and Maison du Cotton. Four additional jewellery candidates were added from a 2025 trade-fair exhibitor catalogue: Davio Jewelry, GP Luka, Rora Jewellery and VHP Jewelry; 2M Silver Jewellery's public contact was also verified. Zero approved suppliers, products, product price rules, supplier catalogue import rows, demand observations, opportunity scores, or customer orders.
- Supabase Auth contains one user with trusted `app_metadata.role=catalog_admin` and `app_metadata.country_code=LB` claims. The claim check is verified; end-to-end browser login is not yet smoke-tested.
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
- `packages/catalog-data/src/order-contribution.ts` — tested order-level contribution calculation
- `apps/storefront/app/admin/profitability/` — staff-only manual profitability planner (inputs are not persisted)
- `agents/zeemark` — specialist role instructions (not autonomous workers)
- `docs/architecture` — system boundaries and workflow specifications
- `docs/operations/status.md` — project verification history
- `docs/suppliers/` — Lebanon supplier qualification, shortlist and profitability gates
- `docs/payments/` — Lebanon payment gateway options and fee comparison

## Not yet live

Supplier feeds and direct integrations, automated supplier purchasing, paid checkout and payment orchestration, refunds, live fulfillment, autonomous AI agents and ZEEMARK-EGY deployment are not active. A staff-only manual scenario planner uses the order-level contribution calculator; it is not yet connected to live order records or automated approval.
