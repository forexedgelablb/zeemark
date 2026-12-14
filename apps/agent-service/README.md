# ZEEMARK Agent Service

A separate, minimal HTTP adapter for the ZEEMARK agent runtime. Designed to run as an isolated Render web service without changing the storefront.

## Routes

- `GET /healthz` — public health check; reports whether execution is enabled, never returns configuration values.
- `POST /v1/research/tasks` — bearer-token protected research request. The country is taken from server configuration, never from the request body.

## Required environment to enable execution

- `ZEEMARK_AGENT_ENABLED=true`
- `ZEEMARK_AGENT_ACCESS_TOKEN` — a random service token of at least 32 characters
- `ZEEMARK_AGENT_COUNTRY=LB` (default LB; EG can be configured separately later)
- `OPENAI_API_KEY`
- `OPENAI_MODEL`

Without all required values, the service starts for health checks but research execution remains disabled (503). Do not place secrets in Git or send them in chat. Configure them only in Render's private Environment settings after a spend cap has been approved.

## Safety limits

- Maximum request body: 16 KiB
- Maximum objective: 2,000 characters
- Maximum 20 requests per minute per process/IP
- Maximum two concurrent tasks per process
- Responses API output cap: 1,200 tokens (enforced by the shared runtime)
- No automatic retries; provider errors are not returned to callers
- No task persistence or raw request logging in this pilot

The endpoint is an authenticated pilot, not a production-grade multi-user identity system. Before broader use, add ZEEMARK staff JWT verification, durable task/audit records, approval continuation, distributed rate limits, and budget enforcement. Do not expose local ZeroIDE or privileged tools through this service yet.

## Queue and local worker (draft)

- `POST /v1/agent/tasks` — authenticated task intake; requires the durable Supabase RPC store to be configured.
- `GET /v1/worker/tasks/next` — authenticated outbound worker claim, restricted to the service's configured country.
- `POST /v1/worker/tasks/:id/complete` — lease-owner-only result submission.
- `apps/agent-worker` — local text-only 9Router worker; no inbound port is opened.
- Queue/worker flags remain disabled until the private Supabase queue schema is applied and verified.
- The draft schema is documented at `docs/architecture/agent-task-queue-schema.sql`; it is not a production migration.
- Windows setup scripts: `scripts/Install-ZEEMARK9RouterWorker.ps1` and `scripts/Start-ZEEMARK9RouterWorker.ps1`.

The Supabase adapter requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Render private environment. Never place the service-role key in a browser, worker config, or repository. The local worker needs only its country-scoped worker token and local 9Router model ID.
