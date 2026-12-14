# ZEEMARK Agent Runtime Status

Last checked: 14 December 2026

## Existing foundation

- The specialist role instructions in `agents/zeemark/` remain the source of truth for agent responsibilities.
- `@zeemarkt/agent-core` provides country-bound read-only scopes and validated task/result/source/finding/audit-event contracts.
- `@zeemarkt/mcp-core` provides an allowlisted MCP catalogue, endpoint checks, and fail-closed tool classification.
- Existing supplier intelligence, product qualification, profitability, and media-agency domain packages remain the source of truth; the agent runtime must reuse them rather than duplicate their business rules.
- The storefront is a Next.js static export on the existing Render Free service. Do not add a Next.js route handler to that static-export app.

## Current implementation branch

Draft PR: `feat/agent-runtime-responses-mcp-pilot`

- Adds `@zeemarkt/agent-runtime` with a country-bound Responses API request builder and a single-request HTTP client.
- Enables public web search and disables response storage (`store: false`).
- Adds Secure MCP Tunnel only when a tunnel ID, server label, and explicit tool allowlist are supplied.
- Requires human approval for every MCP tool call.
- Caps output at 1,200 tokens, performs no automatic retries, and avoids copying provider error bodies into thrown errors.
- Rejects MCP tool names associated with high-impact operations.
- Adds tests for country validation, required task objective, explicit tunnel allowlist, approval policy, high-impact tool rejection, fixed API destination, server-side key handling, and provider error handling.
- Adds the pilot architecture and activation runbook.

This branch provides the request builder and one-request client only. It does not authenticate staff, persist tasks, continue approval requests, connect ZeroIDE, create a tunnel, add secrets, deploy an Edge Function or Render service, or change production. CI uses a fake HTTP transport and must not call the provider.

## Not yet running

- No ZEEMARK agent is running independently.
- No model provider or API key is connected.
- No OpenAI Secure MCP Tunnel is created or connected.
- The actual ZeroIDE tool catalogue has not yet been inspected by a live MCP client; no ZeroIDE tools are allowlisted.
- No task persistence, approval continuation, or runtime audit store has been implemented.
- No API usage budget has been approved.

## Next safe implementation sequence

1. Verify the new package through GitHub Actions and resolve any CI failures.
2. Inspect the live ZeroIDE MCP tool catalogue and identify a minimum read-only tool allowlist; keep shell execution, file writes, Git writes, publishing, outreach, purchasing, and financial tools excluded from automatic execution.
3. Build the server-side task adapter with staff authentication, server-derived actor/country, read-only task persistence, approval continuation, audit metadata, rate limits, and per-task budgets.
4. Configure OpenAI Platform Secure MCP Tunnel and its local tunnel client without exposing ZeroIDE ports 39011/39012.
5. Test the end-to-end workflow in a non-production context using a numeric API spend cap.
6. Stage and review before any production enablement.

## Hard boundaries

- Lebanon is first; Egypt remains isolated and later.
- Never expose a local 9Router port or ZeroIDE MCP port to the public internet.
- No paid provider, live API request, hosted gateway, tunnel, new Render service, or subscription without explicit approval of the actual cost and spend cap.
- Do not give agents Supabase service-role credentials, unrestricted SQL, customer payment data, bank access, or authority to approve suppliers, publish, contact suppliers, order, charge, refund, settle, or spend ad budget.
- No production migration, production Edge Function deployment, Render deployment, or permissions change is authorized by this branch.
