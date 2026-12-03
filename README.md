# ZEEMARKT

ZEEMARKT is a reusable marketplace platform designed to power independent country marketplaces.

## Country deployments

- **ZEEMARKT-LB** — Lebanon; first implementation target.
- **ZEEMARKT-EGY** — Egypt; later rollout using the same software.

These are separate marketplace operations and deployments, not shared customer or transaction databases.

## Architecture principles

1. One shared, modular codebase; independent country deployments.
2. Separate country data, credentials, payment providers, suppliers, orders, fulfillment, and financial records.
3. No owned physical inventory in the initial marketplace model.
4. Human approval for supplier purchases, payments, refunds, and other sensitive financial actions.
5. Test-first implementation for business logic and integrations.
6. Prefer free or low-cost infrastructure until actual usage justifies upgrades.

## Planned technology baseline

- TypeScript and pnpm workspaces
- Next.js for storefront and admin applications
- Node.js API
- PostgreSQL, with Supabase as the initial managed option
- Render for application hosting
- 9Router as the AI model gateway

Technology choices will be validated as implementation begins; this document is the current architecture baseline, not a claim that services have been provisioned.

## Repository map

See [docs/architecture/overview.md](docs/architecture/overview.md) for the system boundaries and [docs/operations/status.md](docs/operations/status.md) for verified progress.

## Development status

The repository foundation and architecture documentation are being established. No production deployment, payment integration, supplier connection, or AI automation is active yet.
