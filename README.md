# ZEEMARK

ZEEMARK is a curated, supplier-connected marketplace platform for independent country markets.

## Country marketplaces

- **ZEEMARK-LB** — Lebanon; first live pilot.
- **ZEEMARK-EGY** — Egypt; planned next deployment using the shared codebase and independent country infrastructure.

## Current live milestone

- Public Lebanon storefront: https://zeemark-lb.onrender.com
- Public catalogue: https://zeemark-lb.onrender.com/catalogue
- Hosting: Render, Free plan, Frankfurt region.
- Database: Supabase project `zeemarkt-lb-dev` in `eu-central-1`.
- Six Lebanon categories are seeded and confirmed visible on the live catalogue.
- Product and supplier records are still empty; no supplier feed or customer checkout is live.

## Architecture principles

1. One shared, modular codebase; independent country deployments.
2. Separate country data, credentials, payment providers, suppliers, orders, fulfillment, and financial records.
3. No owned physical inventory in the initial marketplace model.
4. Human approval for supplier purchases, payments, refunds, and other sensitive financial actions.
5. Test-first implementation for business logic and integrations.
6. Prefer free or low-cost infrastructure until actual usage justifies upgrades.

## Technology

- TypeScript and pnpm workspaces
- Next.js storefront and operations console
- PostgreSQL/Supabase for catalogue data and authentication
- Render for hosting
- 9Router planned as the AI model gateway

## Repository map

- `apps/storefront` — public storefront and staff console
- `packages/catalog-data` — Supabase catalogue access and validation
- `packages/catalog-domain` — catalogue and pricing domain logic
- `agents/zeemark` — specialist role instructions
- `docs/architecture/overview.md` — system boundaries
- `docs/operations/status.md` — verified implementation status

## Not yet live

Supplier onboarding, product imports, customer accounts, cart, checkout, order management, payment orchestration, delivery integrations, and executable AI agents are not yet active.
