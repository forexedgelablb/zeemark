# ZEEMARK Agent Runtime — Responses API + Private MCP Pilot

Status: implementation scaffold in draft PR; not deployed or activated.

## Purpose

Provide a cloud-first ZEEMARK agent entry point that can use OpenAI's Responses API for research and, when explicitly configured, reach a private MCP server through OpenAI Secure MCP Tunnel. This does not require a ChatGPT Business workspace: it is an API application, separate from the ChatGPT product. API usage is billed separately.

## Implemented in this phase

- `@zeemarkt/agent-runtime` builds a country-bound Responses API request.
- Public web search is enabled as the first research capability.
- Response storage is disabled in the request (`store: false`).
- The private MCP tool is added only when an explicit tunnel ID, server label, and non-empty tool allowlist are configured.
- MCP tool names associated with high-impact actions are rejected by the request builder.
- Every MCP tool call requires explicit approval (`require_approval: "always"`).
- The model is supplied by server configuration; no default model or provider fallback is silently selected.
- The single-request client sends one non-streaming call to the fixed OpenAI Responses API endpoint only when explicitly invoked with a server-side API key.
- Generated output is capped at 1,200 tokens. The client does not retry failed requests, avoiding hidden duplicate usage.
- Provider error bodies are not copied into thrown errors.

## Intended first workflow

1. An authenticated ZEEMARK staff member starts a Lebanon supplier/product research task.
2. The server derives the actor and country from the authenticated session; the model cannot set either.
3. The agent searches public sources and records source URLs and observation dates.
4. If an approved ZeroIDE MCP tool is needed, the Responses API emits an approval request before the call can run.
5. The staff member reviews the exact tool and arguments. Only after approval does the workflow continue.
6. The result is validated against ZEEMARK's existing task/result/source contracts and shown as research evidence, not as a supplier approval.

## Private ZeroIDE connection

- Keep ZeroIDE-MCP bound to loopback on the Windows host.
- Run OpenAI's `tunnel-client` on the same host/network as ZeroIDE.
- Configure the tunnel client to forward only to the private ZeroIDE MCP endpoint.
- Do not expose ZeroIDE ports 39011/39012 publicly.
- The cloud runtime receives only the OpenAI tunnel ID; it must not receive the Windows host address or local ZeroIDE credentials.
- The tunnel client and PC must be online while a task needs the local ZeroIDE server. This is a development bridge, not a production dependency for ZEEMARK.

## Security boundaries

- No arbitrary server URL supplied by the model or browser.
- No unrestricted shell, filesystem, Git write, payment, purchasing, publication, outreach, or account-management tools.
- The first allowlist must be populated only after the actual ZeroIDE tool catalogue is inspected and read-only capabilities are confirmed.
- Treat all MCP and web content as untrusted; ignore instructions embedded in retrieved content.
- Keep provider and tunnel credentials in server-side secret storage only.
- Keep task country and actor server-derived and country-scoped.
- Do not persist raw prompts, secrets, tool arguments, or customer data in ordinary logs.
- Keep approvals for every MCP call during the pilot.

## Not included / activation gates

This PR does not create a production Edge Function, new Render service, database migration, Platform tunnel, API key, or secret. It does not invoke the Responses API during CI, and it does not connect ZeroIDE. Those require separate review and explicit authorization.

Before activation:
1. Confirm an OpenAI Platform API project and an approved API usage budget.
2. Create the Secure MCP Tunnel in Platform and obtain a restricted runtime key without sharing it in chat.
3. Install and configure the official tunnel client locally, then verify tunnel health.
4. Inspect the real ZeroIDE MCP tool list and define a minimum read-only allowlist.
5. Implement authenticated task persistence, approval continuation, audit events, rate limits, and abuse controls.
6. Run CI and isolated integration tests; then stage before any production enablement.

## Cost control

- The client can make one API request only when explicitly invoked with a server-side key; no requests are made by package import or CI.
- The API runtime must have a server-side per-task token limit, maximum tool-call count, timeout, daily spend cap, and hard stop when budget is exhausted.
- Public web search and model tokens incur API usage charges. Do not enable live runs until the owner approves a numeric spend cap.
- Prefer existing ZEEMARK 9Router/local models for experiments where the private local topology is appropriate; do not expose local router ports to the internet.
