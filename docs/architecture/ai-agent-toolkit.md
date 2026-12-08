# ZEEMARK AI Agent Toolkit — Integration Decision

Last reviewed: 9 December 2026

## Decision

Use a small TypeScript-first agent stack that fits the existing ZEEMARK pnpm/Turborepo and Next.js codebase. Do not install or run all 20 projects from the inspiration article.

**Selected architecture**

1. **OpenAI Agents SDK for TypeScript** — primary in-process agent runtime for the existing ZEEMARK application. Use specialist agents, typed function tools, handoffs, guardrails, MCP tool connections, sessions, tracing, and explicit human approval.
2. **Model Context Protocol (MCP)** — standard connector boundary for approved external tools. Expose narrow, purpose-built tools rather than giving agents broad database or account access.
3. **n8n Community Edition (self-hosted, optional phase)** — deterministic business-workflow automation such as scheduled supplier checks, internal notifications, campaign task routing, and reconciliation reminders. It is not the agent brain and must not own payment state.
4. **Existing Supabase/Postgres** — system of record for country-scoped business data, audit events, approved agent tasks, and workflow outcomes. Do not add a separate memory database in the first release.
5. **Existing 9Router plan** — keep the model gateway behind a provider adapter. Verify compatibility, model support, structured outputs, tool calling, latency, and cost before connecting it to the Agents SDK. Do not put API keys in source control.

Official references:
- OpenAI Agents SDK TypeScript: https://github.com/openai/openai-agents-js
- OpenAI Agents SDK guide: https://developers.openai.com/api/docs/guides/agents/sdk
- MCP reference servers: https://github.com/modelcontextprotocol/servers
- n8n: https://github.com/n8n-io/n8n
- n8n self-hosting and licensing: https://support.n8n.io/article/can-i-use-your-license-for-my-use-case

## Why this stack

- It matches ZEEMARK's TypeScript-first application instead of introducing a separate Python runtime.
- The Agents SDK provides the agent loop and specialist handoffs; MCP provides tool interoperability.
- n8n is useful for predictable triggers and integrations, but sensitive decisions remain in ZEEMARK application services.
- Supabase already stores marketplace records. Adding Mem0, Graphiti, Cognee, or a second vector database now would add cost, privacy obligations, and operational complexity before a demonstrated need.
- LangGraph is a credible alternative for durable graph workflows, but it overlaps with the orchestration role selected for the first implementation. Re-evaluate only if durable resumable workflows become a proven requirement that the chosen runtime cannot meet cleanly.

## 9Router and hosting compatibility

The 9Router documentation describes an OpenAI-compatible Chat Completions endpoint at `/v1/chat/completions`. The TypeScript Agents SDK supports both Responses and Chat Completions transports; Chat Completions can be selected explicitly for compatible gateways.

This establishes a plausible protocol path, **not a verified ZEEMARK integration**. Tool/function calling and structured output vary by upstream provider and model. The pilot evaluation must test the exact configured 9Router version and model with:
- one non-streaming text request;
- one function-tool call with a valid JSON argument payload;
- one complete tool-call/result/final-answer cycle;
- malformed tool arguments, provider timeout, quota exhaustion and fallback behavior;
- actual cost/quota reporting and confirmation that no unexpected paid fallback is selected.

Use a pinned model ID during evaluation. Do not use automatic combos or model fallback until every member has passed the same tests. Start with non-streaming calls to reduce transport complexity. Disable Agents SDK trace export unless a separately approved tracing destination is configured.

**Network topology is a separate release gate.** The documented local 9Router URL (`http://localhost:20128/v1`) is reachable only from the machine running 9Router. A Supabase Edge Function or Render service cannot use that URL to reach an operator's PC. Do not expose the local router through an unauthenticated port forward. The hosted pilot needs either a private, authenticated HTTPS route to a managed gateway or a local agent worker that runs beside 9Router and uses a narrowly scoped authenticated Supabase session. No new Render service, paid gateway, tunnel, or public exposure is approved by this decision.

The storefront currently uses Next.js static export (`output: "export"`), so the agent API must not be added as a Next.js route handler in that app. Use a separately reviewed server-side adapter (the existing Supabase Edge Function pattern is a candidate) or a local worker. Keep Render as the storefront host.

References:
- 9Router OpenAI-compatible integration: https://github.com/decolua/9router/blob/master/gitbook/content/en/integration/other-tools.md
- Agents SDK model/provider configuration: https://openai.github.io/openai-agents-js/guides/models/
- Example of model-specific tool-call compatibility issues in 9Router: https://github.com/decolua/9router/issues/4031

## ZEEMARK specialist agents

Reuse the existing role instructions in `agents/zeemark/`; do not create a second competing set of personas.

Initial agent roster:
- Operations Orchestrator — routes tasks and checks country context.
- Supplier Sourcing Analyst — research and evidence collection only.
- Product & Catalog Manager — normalize product facts and prepare draft listings.
- Trust & Quality Reviewer — verify evidence, policy, image rights, and listing quality.
- Growth & Media Strategist — prepare campaign briefs, captions, and creative prompts.
- Finance & Risk Controller — read-only calculations, reconciliation support, and exception flags.
- Orders & Fulfillment Coordinator — draft status updates and flag exceptions; no supplier ordering or payout authority.

The existing ZEEMARK Media Agency domain package remains the source for campaign brief and creative-draft validation. The agent runtime should call its typed domain functions rather than duplicate those rules in prompts.

## Tool permissions and hard safety boundaries

**Phase 1 tools are read-only or draft-only.** Examples:
- Search approved supplier research sources and record source URLs, timestamps, and evidence status.
- Read public catalogue facts and country-specific operating configuration.
- Calculate draft landed costs and retail-price scenarios using the existing catalogue domain package.
- Create draft supplier records, product listings, campaign briefs, and internal tasks for staff review.
- Read operational metrics and produce exception reports.

**Human approval is mandatory** before:
- approving a supplier or publishing a product;
- sending supplier/customer outreach or making a binding commitment;
- placing an order, purchasing inventory, or changing supplier terms;
- collecting customer funds, charging a payment method, issuing a refund, or changing settlement/payout details;
- publishing content, launching an advertisement, or spending advertising budget;
- accessing sensitive customer data beyond the minimum required task scope.

Agents must never receive Supabase service-role credentials, payment-provider secrets, unrestricted SQL, raw card data, or direct bank access. Enforce authorization in server-side tools and database policies; a prompt instruction is not a security boundary.

## Country isolation

Every task, tool call, record, log, and output must include an explicit `country_code` (`LB` or `EG`). The tool server must bind the country to the authenticated staff session and reject a model-supplied country that conflicts with that session. Use separate country deployments, databases, credentials, and provider configurations as already specified in the architecture overview. Never let an agent select another country's credentials.

## Proposed implementation sequence

1. **Contract and tests:** define typed agent task/result schemas, country context, actor identity, allowed tool scopes, and audit-event schema. Add unit tests for denied cross-country calls and blocked financial/publishing actions.
2. **One low-risk pilot:** implement a read-only Supplier Research Assistant that returns source-backed candidate comparisons and creates no supplier approvals or database writes beyond an explicitly reviewed research draft.
3. **Staff review:** show proposed findings in the existing operations console with source links, evidence status, reviewer identity, and approve/reject actions.
4. **Media Agency pilot:** connect the existing campaign-brief domain functions to an agent that creates drafts only; keep public publishing and paid ads behind staff approval.
5. **MCP connectors:** add only the specific connectors required by the pilot. Start read-only; log every invocation and result metadata.
6. **n8n evaluation:** add self-hosted Community Edition only when at least two stable deterministic workflows justify it. Keep workflow definitions and credentials private to ZEEMARK operators.
7. **Provider evaluation:** test the 9Router adapter and at least one supported model with a fixed evaluation set before enabling any live agent runs.

## n8n license boundary

The n8n Community Edition may be suitable for internal ZEEMARK staff-operated workflows under its Sustainable Use License. Do not expose its workflow editor or workflow-building/configuration capabilities to external ZEEMARK customers or agency clients without reviewing the applicable commercial licensing requirements. Re-check current terms before deployment.

## Repositories from the article — disposition

| Project | ZEEMARK decision |
|---|---|
| OpenAI Agents SDK | **Adopt as the initial TypeScript agent runtime** |
| MCP reference servers | **Adopt the protocol; select individual servers only when needed** |
| n8n | **Evaluate for internal deterministic automation; optional phase** |
| LangGraph | Defer; alternative orchestration runtime, not a second runtime |
| CrewAI, Microsoft Agent Framework, Google ADK, PydanticAI, Agno, smolagents | Defer; overlapping frameworks or a different stack |
| Flowise, Dify | Defer; visual builders duplicate capabilities better kept in the current application |
| LlamaIndex | Defer; first use existing Postgres/Supabase data access and search |
| Mem0, Graphiti, Cognee | Defer; no separate persistent-memory/knowledge-graph layer until a tested need exists |
| OpenHands | Optional isolated development tool; never production runtime or holder of production secrets |
| Browser Use | Defer; prefer official APIs and narrow MCP tools; browser automation only for approved tasks with a sandbox |
| Microsoft AI Agents for Beginners, Awesome LLM Apps | Learning/reference material, not runtime dependencies |

## Release gates

- No package installation, hosted agent service, new Render service, or paid usage is authorized by this architecture decision alone.
- No live agent is enabled until its tools, country enforcement, audit trail, rate limits, failure handling, and tests pass.
- No production data migration is required for this documentation decision.
- The first executable pilot must run in a non-production/test context and must not move money, publish content, approve suppliers, or place orders.
