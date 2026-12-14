# ZEEMARK Cloud-First Control Plane

Status: architecture baseline and execution plan  
Date: 14 December 2026  
Repository: `forexedgelablb/zeemark`  
Primary pilot: ZEEMARK-LB  
Secondary country: ZEEMARK-EGY

## Objective

Make ZEEMARK independent of any founder laptop. GitHub is the source of truth; Render hosts the application; Supabase is the managed data platform; cloud-native scheduled workers and queues perform repeatable work. A founder computer is an optional authorized workstation, never the production runtime.

ChatGPT is the operator interface and planning/review layer. It is not itself a permanently running daemon. Durable automation must execute in ZEEMARK-owned cloud services with logs, retries, idempotency, least-privilege credentials, and explicit approval gates.

## Verified infrastructure baseline

- GitHub repository: `forexedgelablb/zeemark`, default branch `main`.
- Render workspace: Elie's workspace (`tea-dboa0cuc6qcc73d2f8vg`).
- Render service: `zeemark-lb` (`srv-dc9a1jrrjlhs73bnq7e0`), Free plan, Frankfurt, auto-deploy from `main`.
- Render URL: https://zeemark-lb.onrender.com
- Supabase production: `ZEEMARK-LB-PRODUCTION`, ref `dkjjxhpxrpomehizbskj`, region `eu-central-1`, healthy.
- Production data snapshot: 116 supplier leads, six categories, zero products, zero price rules, zero orders. Supplier leads are not approved suppliers.
- Current production security warnings: leaked-password protection disabled; two authenticated SECURITY DEFINER RPCs flagged (`staff_approve_product_with_landed_pricing` and `staff_review_promotion`). Review call sites and trusted role/country checks before changing grants or function modes.
- No remote Desktop Commander device is currently connected. Local MCP verification on a founder computer is not a cloud runtime and does not prove ChatGPT client authentication.

## Target architecture

1. **Source and release control — GitHub**
   - Protected, reviewable changes; CI required for typecheck, tests, and build.
   - Work on feature branches and pull requests; do not push experimental changes directly to production branch.
   - Keep infrastructure and application configuration versioned; never commit secrets.

2. **Application hosting — Render**
   - Keep the current Lebanon web service as the pilot.
   - Add background workers or cron jobs only when their workload, execution budget, idempotency, and free-tier constraints are understood.
   - Do not upgrade plans or create paid services without explicit approval.
   - Egypt remains a separate country configuration/deployment decision; do not point it at Lebanon production data.

3. **Data and backend — Supabase**
   - Keep the existing dedicated ZEEMARK-LB production project.
   - Use Edge Functions / database functions for server-side operations.
   - Use RLS, country claims, trusted staff roles, and service-role secrets only on trusted server-side paths.
   - Do not run speculative DDL, change grants, or alter production auth settings without a reviewed migration and a rollback plan.

4. **Automation runtime**
   - Prefer existing Supabase Edge Functions and GitHub Actions for event-driven CI/maintenance before introducing another always-on service.
   - Use scheduled Render cron jobs or Supabase scheduled functions only for durable tasks that need recurring execution.
   - Store task state, deduplication keys, run history, failures, and retry metadata in a controlled database schema.
   - Each job must be idempotent, bounded, observable, and safe to retry.
   - AI-assisted research can produce candidate records and evidence; it must not approve suppliers, publish products, contact suppliers, purchase stock, or initiate payments automatically.

5. **Operator access**
   - ChatGPT can coordinate repository/cloud tools that are explicitly connected and authorized.
   - Remote computer control is optional and per-device. No laptop should be required for the live storefront or scheduled cloud jobs.
   - A local MCP endpoint bound to 127.0.0.1 is not remotely reachable by ChatGPT web. Any remote MCP exposure must use an approved secure tunnel/OAuth design, never a raw public endpoint or pasted bearer token.
   - Keep separate identities and credentials for the user's distinct GitHub/Supabase accounts.

## Execution sequence

### Phase 0 — Preserve and verify
- [x] Confirm the correct GitHub, Render, and Supabase resources with the owner.
- [x] Read current Render service and deployment state.
- [x] Read production Supabase table inventory and security warnings.
- [ ] Verify the live site and latest CI result after this baseline commit/PR.
- [ ] Capture a current backup/restore point before any production schema or auth change.

### Phase 1 — Cloud release foundation
- [ ] Confirm branch protection and required CI checks on `main`.
- [ ] Add a deployment health check and post-deploy smoke test.
- [ ] Add deployment rollback runbook and environment inventory.
- [ ] Keep Render Free until measured limits justify a paid plan.

### Phase 2 — Safe automation foundation
- [ ] Define job registry, run ledger, idempotency, retry, timeout, and dead-letter behavior.
- [ ] Implement a read-only supplier/product intelligence refresh first.
- [ ] Record sources, observed time, confidence, and verification status.
- [ ] Keep supplier approval, product publication, outreach, purchases, payments, refunds, and settlements behind human approval.

### Phase 3 — Operations control plane
- [ ] Build a role-scoped operations dashboard for job status, exceptions, supplier review, product review, and audit history.
- [ ] Add alerts for failed jobs, stale supplier evidence, stock/price changes, and deployment failures.
- [ ] Keep finance and customer data server-side; redact sensitive fields from logs.

### Phase 4 — Multi-country readiness
- [ ] Keep LB and EGY data and credentials isolated.
- [ ] Add Egypt only after the Lebanon pilot's legal, supplier, delivery, and payment gates pass.
- [ ] Reuse application code and country configuration, not production data or credentials.

## Approval boundaries

Automation may read, classify, score, draft, test, and prepare proposed changes. Explicit owner approval is required before:
- production schema/auth/security changes with access-control impact;
- supplier approval or external supplier contact;
- product publication or price changes that affect customers;
- customer charges, refunds, supplier orders, payouts, or settlement;
- paid infrastructure, subscriptions, or resource upgrades;
- merging a change that materially alters production behavior.

## Immediate next engineering actions

1. Review the two SECURITY DEFINER RPCs and their actual callers; do not blanket-revoke authenticated execution until the trusted staff flow is verified.
2. Confirm leaked-password protection plan eligibility and provider settings; enable only after verifying impact and rollback.
3. Add automated deployment smoke tests and operational health reporting.
4. Implement read-only supplier intelligence refresh as the first durable scheduled cloud job.
5. Establish an auditable operator action queue for approval-gated actions.

## Non-goals for this phase

- No production customer payment activation.
- No automatic supplier approval or product publishing.
- No supplier outreach, purchases, refunds, or payouts.
- No new paid cloud services.
- No public exposure of local MCP or secrets.
