# ZEEMARK engineering verification — 15 December 2026

## Scope and evidence

This is a repository/CI read-back only. No production Supabase project, database rows, Auth identities, Render environment variables, payment configuration, or deployment controls were accessed or changed during this verification.

- Repository: `forexedgelablb/zeemark`, default branch `main`.
- Latest main commit inspected: `1f564d58a23bfbfda450f2a8577cf60c3396c39c` (cloud-first control-plane documentation, PR #81).
- GitHub Actions main CI run **#633** for that commit completed successfully.
- `AGENTS.md` was read before this work. It requires test-first behavior changes, narrow scope, explicit country isolation, and evidence-based release claims.
- The repository has no root `PROJECT_STATUS.md`; the maintained operational history is `docs/operations/status.md`. Its latest production read-back is dated 13 December 2026. The README's latest supplier counts are likewise dated 13 December.

## Launch blockers confirmed from current repository records

1. **Supplier and catalogue readiness:** README records 116 Lebanon supplier leads, all pending review, and zero approved suppliers, products, price rules, and customer orders. Public directory or marketplace evidence is not proof of one-piece dropshipping, SKU stock, direct fulfilment, image rights, returns, or post-order settlement.
2. **Real order journey:** the non-payment guest order-request and staff review/status endpoints exist, but no approved SKU exists for a real customer-to-supplier end-to-end exercise. Do not enable payment or treat a request as a confirmed supplier order.
3. **Administrator verification:** README records one trusted Lebanon Auth identity with `catalog_admin` and `LB` claims, but browser sign-in and staff-console smoke testing remain unverified. Repository evidence does not establish that the current operator has owner-level Supabase access; do not provision or promote an identity without that access.
4. **Payment:** no paid checkout, card capture, refunds, supplier purchases, or settlements are active. ZEEMARK PAY remains dependent on licensed-provider eligibility and a documented, approved funds flow.

## Security PR #89 — do not release yet

[PR #89](https://github.com/forexedgelablb/zeemark/pull/89) adds a NULL-safe staff-role guard to `public.staff_review_promotion(uuid,text)`, keeps the trusted country check, and pins the SECURITY DEFINER function to an empty search path. Its regression suite distinguishes missing/invalid role and wrong-country rejection (`42501`) from valid LB staff reaching the missing-resource check (`P0002`).

The PR description reports successful repository CI and disposable PostgreSQL 16 authorization tests. It explicitly leaves complete migration-stream and staging validation outstanding. The change is still draft and unmerged. Do not merge, apply to production, or describe the production RPC as fixed until the full migration stream and function behavior are validated in an authorized staging project.

## Cloud agent pilots

- [PR #90](https://github.com/forexedgelablb/zeemark/pull/90) is a draft foundation for a guarded Responses API/MCP runtime. No live API request or MCP tool is configured; credentials, identity, persistence, approval continuation, rate limits, and spend controls remain activation gates.
- [PR #91](https://github.com/forexedgelablb/zeemark/pull/91) is a draft isolated Render agent-service/queue pilot. Its PR description reports the pilot health endpoint with execution, queue, and worker flags disabled. Its queue SQL is a design artifact, not an applied migration. The review stage is planned but not automatically queued. The local worker has not been paired.
- Neither pilot constitutes autonomous daily supplier research today. The current worker is text-only and has no web/repository/MCP tools; it must not claim to have performed live research without source evidence.

## Safe next sequence

1. Complete the isolated staging migration-stream validation for PR #89; only then reconsider merge.
2. Verify trusted staff browser sign-in and staff authorization using owner-authorized project access, without disclosing or transferring credentials.
3. Finish the order lifecycle and exercise it with a genuinely approved exact SKU; keep supplier confirmation distinct from customer request.
4. Build a source-attributed, read-only supplier/competitor research ingestion and proposal flow with human review. Do not contact suppliers, approve leads, publish listings, or purchase.
5. Keep the agent queue, Responses API, MCP, and worker disabled until authentication, audit persistence, approval continuation, country-scoped credentials, bounded retries, and no-cost/spend controls are independently verified.

## Release and safety statement

This verification changed documentation only. It did not apply migrations, create or promote Auth users, change secrets or environment variables, deploy services, contact suppliers, approve suppliers/products, publish listings, initiate purchases, or move money.
