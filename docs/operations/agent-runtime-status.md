# ZEEMARK Agent Runtime Status

Last checked: 9 December 2026

## Completed

- The existing specialist role instructions in `agents/zeemark/` remain the source of truth for agent responsibilities.
- PR #22 merged the new `@zeemarkt/agent-core` package.
- The package enforces an allowlist of read-only scopes: `supplier.research.read`, `catalog.public.read`, and `country.config.read`.
- PR #24 merged typed task/result/source/finding/audit-event contracts and validators. Results cannot claim `verified` evidence without linking a supplied source ID; source links must use HTTP or HTTPS.
- Tests cover country mismatch, actor mismatch, unsupported scopes, ungranted scopes, and malformed/forged session context.
- GitHub Actions typecheck, unit tests, and application build passed for PR #22, PR #23, PR #24, and their verified merge commits.
- No new runtime dependency, model API key, database migration, production write, paid service, or Render change was introduced.

## Not yet running

The merged package is an authorization primitive, not an executing agent runtime. No specialist agent is currently running independently, and no model provider has been connected to the ZEEMARK application.

The existing storefront uses Next.js static export and is hosted on Render. The current local 9Router endpoint documented by 9Router is `http://localhost:20128/v1`; a hosted Supabase Edge Function or Render service cannot reach an operator's localhost endpoint.

## Next safe implementation sequence

1. Verify the actual local 9Router instance, version, model list, and API health on the operator's workstation.
2. Test one non-streaming Chat Completions request and a complete function-tool cycle with the exact selected model.
3. Choose the execution topology only after that test: a local agent worker beside 9Router, or a separately approved authenticated HTTPS gateway.
4. Implement the Supplier Research Assistant with authenticated staff identity, server-derived country, read-only database access, evidence URLs/timestamps, rate limits, and audit metadata.
5. Add the Trust & Quality Reviewer as a separate review stage; keep all supplier approvals and external actions human-controlled.

## Hard boundaries

- Lebanon is the first pilot; Egypt remains isolated and later.
- Do not expose a local 9Router port publicly or place its key in browser code.
- Do not add a paid provider, hosted gateway, tunnel, new Render service, or new subscription without explicit approval.
- Do not give agents Supabase service-role credentials, unrestricted SQL, customer payment data, bank access, or authority to approve suppliers, publish, contact suppliers, order, charge, refund, settle, or spend ad budget.
- Render remains the storefront host.
