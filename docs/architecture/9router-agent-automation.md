# ZEEMARK 9Router and Agent Automation Plan

Status: required implementation scope; not yet connected or activated.
Owner target: ZEEMARK-LB first, with the same software supporting an isolated ZEEMARK-EGY environment.

## Objective

Automate the setup, verification, configuration, and ongoing health checks for 9Router and the ZEEMARK specialist-agent team. The founder should not have to manually configure each agent or repeat installation steps. Keep the local model router and the cloud orchestrator as separate, explicitly connected components.

## Existing verified facts

- The repository already contains eight ZEEMARK specialist role definitions under `agents/zeemark/`.
- The existing agent toolkit decision selects a TypeScript-first agent stack and a provider adapter boundary.
- The documented 9Router endpoint is OpenAI-compatible Chat Completions at `http://localhost:20128/v1`.
- That localhost endpoint is reachable only by processes on the machine running 9Router. Render cannot reach the founder's PC through localhost.
- The separate Render agent service is live, but its AI execution is disabled. It currently uses a Responses API-only runtime; 9Router Chat Completions compatibility is not implemented or verified.
- No 9Router credentials, provider keys, paid fallback, or local remote-access tunnel are configured by this plan.

## Target architecture

1. **Render cloud control plane**
   - Owns task intake, country context, orchestration, schedules, status, and audit records.
   - Hosts the separate ZEEMARK agent API, not the public static-export storefront.
   - Never assumes that a local PC is online.

2. **Local 9Router worker**
   - Runs beside the 9Router process on the authorized Windows computer.
   - Uses the local OpenAI-compatible endpoint through loopback only.
   - Receives narrowly scoped, authenticated work from the cloud through an outbound connection; no inbound public port forwarding.
   - Reports router health, configured model identifiers, capability-test results, and worker heartbeat. Never reports or uploads provider secrets.
   - Queues or declines tasks when the PC/router is offline. Cloud workflows must not silently fall back to paid models.

3. **Provider adapter**
   - Add an explicit Chat Completions adapter with configurable base URL and model ID.
   - Keep the existing Responses API adapter as a separate provider path.
   - Do not assume Responses API, web search, MCP tools, structured output, or tool calling are supported by 9Router merely because Chat Completions is OpenAI-compatible.
   - Run capability probes against the actual configured 9Router version and selected model before enabling an agent.
   - Pin the model; disable automatic combos and paid fallback until explicitly tested and approved.

4. **Agent registry and orchestrator**
   - Discover and register the existing role files; do not create duplicate personas.
   - Assign each task to one specialist role with explicit country, objective, evidence requirements, allowed tools, and time/resource limits.
   - Use the Operations Orchestrator for routing and the Trust & Quality Reviewer for evidence/policy review where applicable.
   - Store versioned role/config references and execution outcomes in the existing country-scoped ZEEMARK records once persistence and audit controls are implemented.

## Required automated 9Router setup workflow

The local setup helper should be idempotent and should:

1. Detect Windows, Node version, 9Router installation/process, and local endpoint availability.
2. If absent, present a reviewed installation plan and use the official 9Router release/install method only after owner confirmation. Do not run arbitrary third-party install scripts.
3. Start or verify 9Router using the owner's existing configuration; never overwrite provider keys or model settings.
4. Read only non-secret configuration metadata needed to enumerate model IDs and endpoint health. Never print, copy, upload, or commit API keys.
5. Run a harmless non-streaming text probe, then a function-tool call and full tool-call/result cycle if supported.
6. Record provider/model identity, 9Router version, latency, capability results, quota/error response, and test timestamp without recording prompts containing private business data.
7. Keep the router local by default. Do not expose port 20128 to the internet or create a tunnel until the authenticated outbound worker protocol and access policy are reviewed.
8. Produce a concise pass/fail report and remediation steps. Re-running setup must not duplicate services, change keys, or reset working settings.

## Required automated agent setup workflow

1. Validate each existing role file and register its role ID, version/hash, country support, and declared permissions.
2. Check model capability compatibility for each role before assigning it.
3. Create a standard task envelope with task ID, country code, role ID, objective, deadline, evidence requirements, and allowed tools.
4. Route tasks to the configured model through the provider adapter.
5. Validate structured results, evidence URLs/dates, country consistency, and policy constraints.
6. Run review/quality checks and persist task outcome/audit metadata.
7. Retry only safe transient failures under a bounded retry policy; never duplicate paid requests or side effects.
8. Surface offline-router, quota, model-capability, and provider errors without silently switching providers.
9. Support scheduled tasks only after durable task storage, rate controls, and owner-configured schedules exist.

## Initial agent activation order

1. Operations Orchestrator — routing and task validation.
2. Supplier Sourcing Analyst — public-source research and evidence capture only.
3. Product & Catalog Manager — normalize research into draft product records.
4. Trust & Quality Reviewer — evidence and policy review.
5. Finance & Risk Controller — read-only cost and margin calculations.
6. Growth & Merchandising Strategist — campaign briefs and creative drafts.
7. Orders & Fulfillment Coordinator — draft status summaries and exception flags.
8. Customer Support Specialist — response drafts only; no messages sent automatically.

All roles remain disabled until authentication, task persistence, audit trails, country enforcement, model/provider capability checks, and budget controls are implemented.

## Safety and spend boundaries

- Prefer the existing local 9Router configuration and no-cost/local models where suitable.
- ChatGPT plan does not pay for external API provider usage; provider costs and quotas remain separate.
- Never silently use a paid fallback or automatic model combo.
- No provider key in source control, prompts, task payloads, logs, or Render environment until the owner explicitly chooses the provider and approves a spend cap.
- Never give an agent unrestricted shell, file-system, SQL, payment, or production-deployment access.
- Require human approval for purchases, supplier commitments, customer messages, publishing, ads, charges, refunds, transfers, payouts, and destructive operations.
- Keep LB and EGY credentials, data, tasks, and provider configuration isolated.

## Acceptance criteria

- One idempotent setup command can detect and verify the local 9Router installation without exposing secrets.
- A documented authenticated outbound worker connection can report status to Render without opening inbound local ports.
- Render can detect when the local worker/router is offline and safely pause or queue local-model tasks.
- The provider adapter passes text and tool-call capability tests against the actual selected 9Router model.
- Existing ZEEMARK agent roles are registered automatically without duplication.
- Each agent task has a country-bound identity, scoped permissions, evidence checks, and an auditable result.
- No paid fallback or sensitive side effect can occur without explicit approval.
