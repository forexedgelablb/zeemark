# ZEEMARK durable agent task queue — migration draft

This file is a review artifact, **not an applied migration**. Production Supabase remains unchanged.

## Design
- Task data lives in the non-exposed `private` schema.
- The table has RLS enabled and no direct grants to client roles or service_role.
- Only four narrowly scoped RPC functions are executable by `service_role`.
- Every task is bound to LB or EG and one registered ZEEMARK role.
- Tool allowlists must remain empty for the initial 9Router worker.
- Claims use a bounded lease and Postgres `FOR UPDATE SKIP LOCKED` to avoid double-claiming.
- Expired leases are requeued up to three attempts, then failed.
- Completion/failure requires the current lease owner and a live lease.
- The worker cannot change country, role, objective, or task identity.

## Before production use
1. Generate a proper migration with the repository's pinned Supabase CLI.
2. Apply to a disposable/staging database first.
3. Verify RPC execute grants, RLS, concurrent claims, lease expiry, duplicate enqueue, and country isolation.
4. Run Supabase security and performance advisors.
5. Obtain explicit approval before applying to ZEEMARK-LB-PRODUCTION.
6. Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only in Render's private environment, never in Git or client code.
7. Set `ZEEMARK_AGENT_QUEUE_ENABLED=true` only after the migration is deployed and tested.

The current Render pilot must keep queue and worker execution disabled until these gates pass.
