# ZEEMARK Media Agency — Runtime Integration Plan

## Current implementation status

The integrated campaign foundation currently provides:
- validated country-aware campaign briefs;
- deterministic campaign state transitions;
- a deterministic specialist production task graph in `@zeemarkt/media-core`;
- role instructions for the specialist team, including copywriting/localization;
- a staff-facing campaign workspace and database migrations on the open foundation PR.

The production task graph is not an autonomous agent runtime. It defines who should do what, in what order, and which deliverable is expected. It does not call a model, generate a file, or publish anything.

## Important hosting constraint

The current storefront's `next.config.ts` sets `output: "export"`, and the Render service serves the generated static export. Static export does not run Next.js route handlers or server-side API code.

Therefore the 9Router API key must never be placed in the browser or in a `NEXT_PUBLIC_*` variable. The production runtime needs a trusted server-side execution boundary.

Two viable deployment paths remain:

1. **Same Next.js service, server-rendered mode:** remove static export, run Next.js as a Node service and verify that the existing Render deployment and routes still work. This is a larger deployment change and must be tested in a preview before replacing the live storefront.
2. **Same repository, internal API service:** add a small private API workspace in this monorepo, deploy it as a separate internal Render service, and have the existing storefront call it over an authenticated server-to-server boundary. This keeps the public storefront static but adds another service to operate.

No option is selected or deployed by this document. Preserve the current live storefront until the route and deployment decision is tested.

## 9Router adapter contract

The server-side model gateway adapter must:
- read `NINE_ROUTER_BASE_URL` and `NINE_ROUTER_API_KEY` only from server environment variables;
- use an allowlisted model identifier and a bounded timeout/token budget;
- send only the minimum approved campaign/product facts needed for the requested task;
- treat model output as untrusted and validate it against a strict structured schema;
- record provider/model, usage metadata, task ID, campaign version and failure state without logging secrets;
- implement bounded retries and idempotency at the task boundary;
- support a disabled state when credentials are absent.

The exact request/response compatibility with the user's installed 9Router version must be verified before implementing a real adapter. Do not assume that the local Windows dashboard at `localhost:20128` is reachable from Render. A localhost endpoint on the founder's PC is not a production endpoint.

## Agnes video engine adapter

A provider adapter has been added in `@zeemarkt/media-integrations`. It maps ZEEMARK's prompt, duration and aspect ratio to Agnes's documented `POST /api/tasks/simple` contract, polls `GET /api/tasks/{task_id}`, and resolves the MP4 endpoint. It validates the upstream duration set and supports the first 10-second 9:16 and 16:9 tests.

Upstream source: https://github.com/lcy362/agnes-video-generator  
Reviewed revision: `043b6d1e54085fd610ec5a946ee879d2e6028470`  
License: MIT; retain upstream copyright and license notices if source code is copied or redistributed.

**Critical security finding:** the upstream application exposes configuration and task-management routes and its documented API does not provide an application-user authentication layer. It must run only on a private network, with its `AGNES_API_KEY` stored as a server-side secret. Never expose the Agnes service directly to the public internet or call it from browser code. The current adapter is a server-side integration library, not a deployed generation runtime.

See [Agnes Video Engine integration and rollout controls](./agnes-video-engine.md). Real rendering remains disabled until the private runtime, staff-authenticated gateway, country-scoped asset storage and provider terms review are complete.


## 9Router text adapter (implemented, not yet activated)

A server-side OpenAI-compatible chat-completion adapter now exists in `@zeemarkt/media-integrations`. It calls `POST /v1/chat/completions`, uses a configured model ID, sends a bounded non-streaming request, applies a timeout, validates the response shape, and returns optional token-usage metadata. It does not retry completion POSTs, because a timeout or upstream error may still have incurred provider cost.

Configuration is supplied explicitly to the adapter (`baseUrl`, `apiKey`, `model`); the caller must read these from private server environment variables such as `NINE_ROUTER_BASE_URL`, `NINE_ROUTER_API_KEY` and `NINE_ROUTER_MODEL`. Never place the key in browser code, a `NEXT_PUBLIC_*` variable, campaign records, logs or generated output. The adapter allows HTTPS remote endpoints and HTTP localhost for local development only.

9Router documents an OpenAI-compatible `/v1/chat/completions` endpoint. The user's existing Windows 9Router at `localhost:20128` is suitable for local development, but it is not reachable from a hosted Render service. A private hosted 9Router endpoint or private network tunnel is still required before cloud execution can work.

**Not yet activated:** the adapter is not called by the campaign task runner or admin UI. The authenticated server-side execution gateway, structured output schemas for each specialist role, per-country task persistence, quotas/cost ledger, and Render secrets are still required. The current static-export storefront cannot host that gateway.

## Agent execution sequence

1. Media Orchestrator validates the country-scoped brief and creates the task graph.
2. Growth Strategist creates the audience/channel strategy.
3. Creative Director creates the concept and visual narrative.
4. Copywriter & Localization Specialist creates channel copy variants.
5. Visual Art Director creates visual directions and image prompts.
6. Video Producer creates scripts/storyboards for video-capable channels.
7. Brand Guardian checks product truth, local suitability, claims and rights.
8. The system assembles a versioned review package for a named human reviewer.

Tasks may run in parallel only when their dependencies are complete. Any revision to approved copy or assets creates a new version and requires fresh human review.

## Creative provider stages

Image and video generation are separate adapters from text orchestration. Each provider must be evaluated for commercial usage rights, pricing, quality, regional access, file limits, and data handling before activation. Until then, the system may create prompts, scripts, storyboards and design specifications but must label them as briefs—not rendered media.

## Hard boundaries

- No customer support agent is part of this media team.
- No AI agent may approve its own work.
- No social publishing, ad spend, outreach, supplier action, payment or refund occurs automatically.
- External publication requires a human approval record tied to the exact creative version and connected account.
- Country separation applies to tasks, prompts, assets, credentials, approvals and analytics.
