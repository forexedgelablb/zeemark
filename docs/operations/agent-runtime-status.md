# ZEEMARK Agent Runtime Status

Last checked: 14 December 2026

## Existing foundation

- `@zeemarkt/agent-core` and `@zeemarkt/mcp-core` remain the source of truth for country scopes, task contracts, evidence and MCP policy.
- Existing supplier intelligence, product qualification, profitability and media-agency packages must be reused, not duplicated.
- The storefront remains on its existing Render service. The agent is a separate service and must not add routes to the static-export storefront.

## Render agent service pilot

Branch: `feat/render-agent-service-pilot` (draft PR follows)

- Adds `apps/agent-service`, a separate Node HTTP service.
- `GET /healthz` is public and reveals only health and enabled/disabled status.
- `POST /v1/research/tasks` requires a server-side bearer token, validates objective size, derives country from server environment, and applies per-process rate/concurrency limits.
- The service reuses `@zeemarkt/agent-runtime`, which calls the fixed Responses API endpoint, disables response storage, caps output at 1,200 tokens, and does not retry.
- Execution is fail-closed unless `ZEEMARK_AGENT_ENABLED=true`, access token, API key, model and valid country are all configured.
- Includes Node built-in contract tests for health, disabled execution, authentication and server-derived country.
- Does not persist tasks or log request bodies. Provider errors are not exposed.

## Activation gates and boundaries

- No API key, model, access token, numeric spend cap, or live API usage has been configured or approved.
- No ZeroIDE tunnel is connected; do not expose local ports 39011/39012.
- No staff JWT integration, durable task/audit store, approval continuation, distributed rate limits, or spend ledger exists yet.
- No supplier approvals, publishing, outreach, purchases, payment operations, refunds, settlements or ad spend are permitted.
- The existing storefront and production Supabase are unchanged.
- Keep the Render service execution disabled until the user approves the actual API budget and credentials are entered directly into Render's private Environment settings.

## Next sequence

1. Pass GitHub Actions CI for the service and runtime packages.
2. Deploy the service separately on Render Free with execution disabled.
3. Verify health endpoint and confirm research endpoint returns 503 while disabled.
4. Add staff identity, durable audit/task records, budget enforcement and approval continuation before enabling real research.
5. Inspect ZeroIDE's actual read-only tool catalogue before considering a tunnel or allowlist.
