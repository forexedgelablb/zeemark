# ZEEMARK Agent Runtime Status

Last checked: 14 December 2026

## Implemented in draft PR #91

- Existing eight ZEEMARK roles are registered without duplicating role definitions.
- Deterministic task planner routes work to a specialist and includes the Trust & Quality Reviewer as the review stage.
- Task envelope validation enforces LB/EG country context, known role IDs, bounded objectives/evidence, and an empty tool allowlist.
- Test/development in-memory task store supports idempotent enqueue, country-scoped claims, expiring leases, bounded attempts, and lease-owner-only completion.
- Agent service has authenticated task intake, outbound worker claim, and task completion endpoints.
- Supabase RPC task-store adapter is implemented. It uses only server-side Supabase service-role credentials and narrowly scoped RPC calls.
- Draft SQL design creates a private-schema task table and service-role-only RPC functions. It is a design artifact, not an applied migration.
- Local Windows worker package polls the cloud over outbound HTTPS and calls only 9Router on loopback `127.0.0.1:20128`. No inbound PC port is opened.
- Windows setup/launcher scripts check cloud readiness, discover model IDs, require explicit no-cost model confirmation, run a harmless local text probe, keep the 32+ character worker token DPAPI-encrypted per Windows user, install the worker package, and register logon startup.
- Worker tests cover local-model preflight, claim/execute/complete, idle queue, country mismatch, and safe lease expiry after local execution errors.
- The intake API identifies a planned quality-review stage, but does not yet enqueue that review stage automatically.

## Cloud and production state

- Existing storefront Render service remains unchanged.
- Separate Render agent pilot remains on Free plan; agent execution and queue flags are still disabled.
- No OpenAI API key, paid model, paid fallback, or provider spend has been configured or approved.
- No Supabase queue migration has been applied. Production database schema is unchanged.
- The Supabase adapter requires the reviewed RPC schema to exist plus `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and an explicit queue-enable flag in Render private environment.
- No worker token has been configured or issued. Local worker is not connected to Render.
- No ZeroIDE tunnel is connected; ports 39011/39012 remain private.
- No automated external actions are enabled: supplier approvals, publishing, outreach, purchases, customer messages, advertising spend, payments, refunds, transfers, or settlements remain human-controlled.

## Remaining gates before the agent can run end-to-end

1. Validate the queue SQL through a generated Supabase CLI migration on a disposable/staging database.
2. Review security/performance advisors and concurrency/lease tests.
3. Obtain explicit approval before applying the migration to ZEEMARK-LB-PRODUCTION.
4. Configure the Supabase server secret and queue feature flag in Render private environment.
5. Issue a worker token and complete the one-time Windows worker pairing/install. This cannot be performed from ChatGPT because no authorized PC remote-control device is connected.
6. Verify actual 9Router model capability and a live task round trip using the local worker.
7. Add durable execution audit records, staff identity integration, bounded budgets, result review workflow, and scheduled-task policy before broad autonomous operation.

## Verification

- GitHub Actions run 742 passed: typecheck, Supabase Edge Function typecheck, all tests, and application builds.
- The deployed Render health endpoint reports execution, queue, and worker disabled.

## Current truth

The system is materially closer: task planning, queue contract, API routes, durable-store adapter, and local worker are now implemented in code. It is **not yet an operational autonomous workforce** because the database migration and local worker pairing are not complete. Keep execution fail-closed until every gate passes.
