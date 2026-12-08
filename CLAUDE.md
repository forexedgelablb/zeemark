# ZEEMARK — Claude Code Project Instructions

## Project identity and boundaries

- This repository is the existing ZEEMARK project: `forexedgelablb/zeemark`.
- Customer-facing brand: ZEEMARK.
- Country deployments: ZEEMARK-LB (Lebanon pilot) and ZEEMARK-EGY (planned).
- Keep the shared codebase, but preserve strict country isolation for databases, credentials, customers, suppliers, orders, payments, fulfillment, and financial records.
- Never access, modify, reuse, or merge resources belonging to Coneissy, Imperial Elite, or ForexEdgeLab's other projects. Do not copy credentials between projects.
- Read `docs/operations/status.md`, `docs/architecture/overview.md`, and the relevant domain documentation before making changes.

## Existing stack and commands

- TypeScript, pnpm 9.15, Turborepo, Next.js, React, Supabase/PostgreSQL, Render.
- Use the repository's pinned package manager and lockfile. Do not switch package managers.
- Useful root commands: `pnpm typecheck`, `pnpm test`, `pnpm lint`, `pnpm build`.
- Run the narrowest relevant tests while developing, then the full applicable checks before proposing a merge.
- Follow test-driven development for business logic and behavior changes.

## Engineering workflow

1. Inspect the current branch, working tree, relevant files, and existing patterns before editing.
2. State a short implementation plan and identify country/security/payment implications.
3. Make the smallest coherent change; do not rewrite unrelated files or duplicate existing modules.
4. Add or update tests for behavior changes.
5. Run checks and report exact commands and outcomes. Never claim a check passed unless it was run.
6. Summarize changed files, risks, deployment impact, and any manual step still required.

## ZEEMARK business and security rules

- The initial marketplace is a supplier-connected filter/marketplace, not a stock-owning retailer. Do not assume suppliers support dropshipping, credit, COD, or direct fulfillment until written terms are verified.
- AI may research, classify, draft, calculate, compare, and recommend.
- Human approval is mandatory before supplier orders, customer charges, transfers, payouts, refunds, chargebacks, ad spend, publication, or legally binding commitments.
- Never invent suppliers, product facts, stock, prices, delivery times, certifications, legal status, or integration capabilities. Mark unsupported information Unverified.
- Never put secrets in source control, prompts, logs, browser bundles, or documentation. Never expose Supabase service-role credentials to client code.
- Preserve Supabase RLS, least privilege, auditability, idempotency, and country-specific credentials.
- Do not apply database migrations or change live infrastructure without inspecting the current state, reviewing the migration, and confirming the intended target country/project.
- Keep free/low-cost defaults where practical. Do not introduce paid APIs, subscriptions, hosting upgrades, or advertising spend without explicit owner approval.

## AI roles and toolchain

- Existing role instructions live in `agents/zeemark/`. They are specifications, not a running autonomous agent runtime.
- The planned model gateway is 9Router; inspect current configuration before proposing provider changes.
- Claude Code is a developer-side coding assistant. It is not the production ZEEMARK agent runtime and must not be embedded in the storefront or deployed as a server-side customer-facing agent.
- Use `docs/architecture/ai-toolchain-integration.md` for the approved integration approach to Claude Code, the community mods catalogue, and AI visual trend references.
- Treat community mods as untrusted third-party code. Review source, declared read/write/process/network access, version requirements, maintenance, license, and compatibility before installation. Do not install a mod merely because it appears in a catalogue.
- Treat external image prompts as creative inspiration. Do not copy protected images, logos, branded designs, or another person's likeness without permission. Keep product representations faithful to approved product facts and source imagery.

## Country and data handling

- Every operational task and record must have an explicit country context (LB or EGY).
- Do not combine Lebanon and Egypt customer, supplier, order, payment, or financial data.
- Shared code and generic templates are allowed; country-specific secrets, databases, legal terms, payment providers, and reports are not shared.
- If the target country or Supabase project is ambiguous, stop and ask before changing data or infrastructure.
