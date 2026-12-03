# ZEEMARKT Architecture Overview

## Product structure

ZEEMARKT is one software platform deployed as independent country marketplaces:

- ZEEMARKT-LB: Lebanon
- ZEEMARKT-EGY: Egypt

The country code is deployment configuration. It must not be used as a substitute for security isolation.

## Shared software

The shared codebase will contain:

- Storefront and category/catalog experience
- Admin and operations console
- API and domain services
- Supplier directory and supplier integrations
- Product normalization and pricing rules (initial tested pricing engine in `packages/catalog-domain`)
- Cart, checkout, order lifecycle, and customer support
- Payment orchestration and reconciliation
- Fulfillment, delivery, returns, and refunds
- AI agent runtime and 9Router adapter
- Authentication, authorization, audit logging, and observability

## Country isolation

Each country deployment must have independent:

- Database and backups
- Customer and supplier records
- Orders and order events
- Payment provider credentials and transactions
- Delivery and returns configuration
- Financial ledger and reconciliation
- Admin credentials, secrets, and access policies
- Domain, legal text, currency, tax, and localization settings

Do not combine Lebanon and Egypt customer, payment, or financial records in a shared production database.

## Initial business model

The initial model is a marketplace/filter rather than a stock-owning retailer. Suppliers are expected to hold and fulfill products. This is a business assumption to validate supplier by supplier; it is not yet a confirmed operational capability.

No supplier purchase, customer charge, refund, or other financial side effect may be triggered autonomously in the initial release. Such actions require explicit human approval and an auditable record.

## Architecture style

Start with a modular monolith and clear package boundaries. Do not introduce microservices until scale or operational requirements demonstrate a real need.

## Initial stack proposal

- TypeScript
- pnpm workspaces and Turborepo
- Next.js storefront/admin
- Node.js API
- PostgreSQL
- Supabase as an initial managed database/auth option
- Render hosting
- 9Router as the model gateway

Validate versions, pricing, regional availability, data residency, and operational limits before production use.

## Quality and security requirements

- Contract-first API design and runtime input validation
- Consistent error response shape
- Pagination for collection endpoints
- Idempotency for order/payment operations
- Role-based access control and audit logs
- Separate country secrets and databases
- Automated tests for domain logic and critical workflows
- No secrets in source control
