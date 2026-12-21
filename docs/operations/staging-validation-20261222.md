# ZEEMARK staging validation — 2026-12-22

## Environment boundaries
- Production: Render `zeemark-lb` from `main`; Supabase `ZEEMARK-LB-PRODUCTION` (`dkjjxhpxrpomehizbskj`). Never run staging migrations or synthetic writes here.
- Staging code: `staging/isolated-validation-20261222` in existing `forexedgelablb/zeemark` repository.
- Candidate staging database: existing Supabase `zeemarkt-lb-dev` (`oyplifwgdduxzlqzharj`), observed INACTIVE on 2026-12-22. Restoration was not authorized; do not assume ready or schema-compatible.
- Staging Render service: not provisioned. Do not connect staging to production Supabase, even temporarily.

## Readiness gates
- [ ] Authorized restoration of development database, if appropriate; verify ACTIVE_HEALTHY and confirm it contains no customer/production data.
- [ ] Inspect development schema and migration history read-only; reconcile differences with production and migrations 0026/0027.
- [ ] Confirm zero-cost staging hosting capacity before creating any service; use staging branch only and development database publishable credentials.
- [ ] Run CI typecheck, unit tests, build, disposable PostgreSQL migration and RPC ACL tests.
- [ ] Validate JWT claims, RLS, server-only credentials and staff country/role authorization.
- [ ] Test staff sign-in, catalogue intake, price calculation, cart, and non-payment order-request flow with synthetic data only.
- [ ] Review all failures; require human approval before merging or publishing products, charging customers or modifying production.

No staging deployment or database migration is implied by this document.
