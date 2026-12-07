# ZEEMARK Media Agency — Runtime Integration

## Implemented in this branch

The media foundation now has an authenticated server-side text execution path:

- supabase/functions/media-agent-runner/index.ts is a Supabase Edge Function with gateway JWT verification and signed-in user auth.
- It authorizes only trusted app_metadata claims for catalog_admin or supplier_manager, and requires the claim country to match the function deployment country.
- It loads a campaign and rechecks that every selected product is still approved, published and in stock in that country.
- It initializes a dependency-aware specialist task graph and atomically claims one pending task at a time.
- It calls the shared 9Router adapter using server-only secrets, saves the generated output/model/token usage to media_campaign_tasks, and returns task state to the staff workspace.
- The staff workspace can run the next task, inspect saved outputs and manually retry a failed task. Each task is limited to three attempts.
- Migration 0019_media_campaign_tasks.sql creates country-scoped task persistence, read-only staff access and a database guard that prevents a campaign entering human review until every specialist task is complete.

The 9Router adapter is shared between @zeemarkt/media-integrations and the Edge Function. The current implementation runs one specialist task per request to keep execution bounded and avoid long-running chained calls.

## Specialist sequence

1. Media Orchestrator — production plan and missing information.
2. Growth Strategist — audience positioning, channel strategy, hooks and measurable hypotheses.
3. Creative Director — campaign concept and narrative.
4. Copywriter & Localization — channel-ready copy and locale variants.
5. Visual Art Director — detailed image-generation prompts and visual specifications.
6. Video Producer — scripts, storyboards, shot lists and edit notes for video-capable channels.
7. Brand Guardian — factual, brand, localization and rights review before a human reviewer.

Copywriting and visual/video production can become ready after the Creative Director completes; the Brand Guardian waits for every applicable creative task. Static-only channels omit the Video Producer task.

## Required deployment configuration

Target development project: zeemarkt-lb-dev (oyplifwgdduxzlqzharj).

Set these as **Supabase Edge Function secrets**, not browser or NEXT_PUBLIC_* variables:

- ZEEMARKT_COUNTRY=LB — must match the dedicated Lebanon database.
- NINE_ROUTER_BASE_URL=https://<private-router-host>/v1 — hosted Edge Functions require a reachable HTTPS endpoint.
- NINE_ROUTER_API_KEY=<server-secret>.
- NINE_ROUTER_MODEL=<model-id-enabled-in-your-9router>.

The user's local Windows 9Router at http://localhost:20128 is not reachable from Supabase's hosted runtime. Use a private hosted endpoint or secure network tunnel; do not expose a router dashboard or unauthenticated router port publicly.

The function is configured with verify_jwt = true. Its handler additionally checks the signed-in user's trusted app_metadata role and country. The admin database client is used only after those checks; the function never accepts country, product facts, provider URLs or prompts from the browser.

## Activation sequence — not performed from this code change

1. Review migration database/migrations/0019_media_campaign_tasks.sql against the existing development database.
2. Apply migration 0019 to zeemarkt-lb-dev after reviewing the resulting schema and trigger behavior.
3. Set the four server-side Edge Function secrets above, using the actual private 9Router endpoint and enabled model.
4. Deploy media-agent-runner to the development project.
5. Test with an authenticated Lebanon staff account on a draft campaign whose products remain approved, published and in stock.
6. Verify that each invocation completes one task, the output is visible in /admin/media, country isolation holds, failed tasks can be manually retried (maximum three attempts), and review submission is blocked until all tasks complete.
7. Only after those checks should the change be considered for the live Lebanon service. Egypt requires its own project, country secret, database and provider configuration.

No database migration has been applied and no Edge Function has been deployed by this code change. The branch is not live.

## What this runtime does not do yet

- It creates text deliverables, creative concepts, image prompts and video scripts/storyboards. It does **not** render image or video files.
- The Agnes video adapter remains a provider library, not a connected rendering workflow.
- It does not connect Instagram, Facebook, TikTok, YouTube or Pinterest accounts.
- It does not schedule or publish posts, run ads, spend budget, contact customers/suppliers, place orders, make payments or issue refunds.
- It does not yet provide a per-campaign monetary cost ledger or enforce a platform-wide provider quota. The request is bounded by token and time limits, and failed completions are not automatically retried.

## Security boundaries

- Provider credentials stay in Supabase Edge Function secrets.
- The browser sends only a campaign ID and optional explicit retry flag; the function obtains campaign and product facts from the country database.
- Only approved, published and in-stock products are sent to the model; supplier costs and private supplier records are excluded.
- The model output is untrusted draft content and must be reviewed by a human.
- No AI role can approve its own work or execute external actions.
- Tasks are country-scoped and browser staff have read-only access; only the server-side function writes execution state.

## Hosting rationale

The current storefront uses Next.js static export and Render serves the generated files. Static export cannot host a secure Next.js route handler. Supabase Edge Functions therefore provide the server-side execution boundary without changing the existing storefront hosting mode or adding another public API server.

## Agnes video engine adapter

The Agnes adapter in @zeemarkt/media-integrations maps prompts, duration and aspect ratio to the upstream task API and polls for generated MP4 output. It is not called by the current task runner.

Upstream source: https://github.com/lcy362/agnes-video-generator  
Reviewed revision: 043b6d1e54085fd610ec5a946ee879d2e6028470  
License: MIT; retain upstream copyright and license notices if source code is copied or redistributed.

The upstream application exposes configuration and task-management routes and does not provide an application-user authentication layer. It must run only on a private network, with its API key stored as a server-side secret. Real rendering requires a separate provider security review, private deployment, country-scoped asset storage, file validation and explicit human approval.

## Hard boundaries

- No customer support agent is part of this media team.
- No AI agent may approve its own work.
- No social publishing, ad spend, outreach, supplier action, payment or refund occurs automatically.
- External publication requires a human approval record tied to the exact creative version and connected account.
- Country separation applies to tasks, prompts, assets, credentials, approvals and analytics.

## 9Router model discovery

The shared server-side adapter also supports authenticated `GET /v1/models` discovery. It returns only validated, deduplicated model IDs visible to the configured ZEEMARK API key. The response is bounded to 256 KB, model count is capped at 500, and the request uses the same server-only Bearer credential and timeout policy as chat completions. This lets an operator select an exact model ID from the router's active catalogue instead of guessing one.

To inspect available IDs from a trusted machine, use the 9Router dashboard/API with the rotated key. Do not paste the key into GitHub, source files, browser configuration or ChatGPT. ZEEMARK's server-side deployment must still be configured with the selected model ID as `NINE_ROUTER_MODEL`.

9Router's OpenAI-compatible API also documents the `/v1/models` endpoint and standard chat-completions route. ZEEMARK currently consumes chat completions and model discovery; image/video rendering, speech, embeddings, web-search endpoints and social publishing are separate adapters that must be enabled and tested individually, not assumed available just because a model router can route them.

## Expanded 9Router capability adapters (code foundation)

The reusable `@zeemarkt/media-integrations` package now includes typed server-side adapters for the 9Router capability routes documented by the upstream project:

- Chat completions — existing Media Agency task runner.
- Model discovery — chat catalogue plus image, TTS, embedding, web, STT and image-to-text catalogues.
- Image generation — prompt-to-image requests with validated URL/base64 response shapes.
- Video generation — asynchronous job creation and polling while carrying the returned `x-9router-connection-id` into the poll request. Creation is never automatically retried.
- Text-to-speech — bounded binary audio response.
- Speech-to-text — multipart upload with a 25 MB input cap and validated transcription response.
- Embeddings — bounded batch size and vector validation.
- Web search — bounded result count and a fixed request shape; arbitrary provider options and custom fetch URLs are not accepted.

These are adapter capabilities, not proof that every upstream provider is configured or that the capabilities are active in the ZEEMARK UI. Each route still requires an enabled provider/model in 9Router. Generated images/audio/video are not yet persisted into ZEEMARK campaign assets, and the Media Agency task runner still produces its existing text deliverables until asset storage, task orchestration and approval UI are connected.

The adapter rejects redirects, applies timeouts while reading response bodies, bounds media and JSON sizes, and keeps the 9Router key server-side. Do not pass untrusted user-supplied router URLs, API keys or provider-specific endpoint overrides. Web fetch is intentionally not exposed through this generic adapter yet; it needs a stricter SSRF-reviewed workflow and source provenance before agents can fetch arbitrary URLs.

### Capability activation checklist

1. Rotate any key exposed in chat and store the replacement only in Supabase Edge Function secrets.
2. Set a reachable private HTTPS router URL; local `localhost:20128` is not reachable from hosted Supabase.
3. Select models from the relevant `/v1/models/{kind}` catalogue and verify the connected provider account/quota.
4. Add campaign asset storage and a server-side task workflow for image/audio/video generation.
5. Record provider, model, request ID, connection ID, usage/cost where available, and asset provenance.
6. Require staff review before campaign assets can be approved or published.
