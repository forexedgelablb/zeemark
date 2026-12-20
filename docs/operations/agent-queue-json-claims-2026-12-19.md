# Queue JSON JWT claims — 19 December 2026

The authoritative queue migration under `supabase/migrations/20261217020000_0026_agent_task_queue.sql` had five legacy per-claim role checks. Disposable PostgreSQL CI #771 reproduced rejection of the service-role JSON JWT context during enqueue (SQLSTATE 42501). See [run](https://github.com/forexedgelablb/zeemark/actions/runs/50531729879) and [PostgREST transaction settings](https://docs.postgrest.org/en/v14/references/transactions.html).

The forward migration replaces just the five RPC definitions' role guards with a strict modern JSON claim check (`role = service_role`), preserves the original restricted EXECUTE grants and empty search paths, and does not alter historical migration 0026 or data. JSON claims take precedence; an old per-claim GUC cannot override a non-service-role claim. Missing/empty role is rejected. The disposable test invokes enqueue, country-scoped claim, lease conflict, complete, get and fail; no real customer, credentials or provider are involved.

The earlier `database/migrations/0026_agent_task_queue.sql` is a distinct historical queue design with legacy RPC names, not the authoritative Supabase migration used by this CI. Do not apply both designs together.

Release gates: required PR CI; disposable test success; separate staging Supabase/PostgREST end-to-end validation, migration stream/version review, and explicit human authorization for production. Do not merge while main auto-deploys. No production setting or provider execution is enabled.
