# ZEEMARK Integrated Media Agency Architecture

**Status:** Foundation in progress  
**Repository:** `forexedgelablb/zeemark`  
**Scope:** A first-party ZEEMARK capability inside the existing marketplace codebase. This is not a separate SaaS, repository, or disconnected agency website.

## 1. Product decision

ZEEMARK includes an in-house AI-assisted media agency that creates, reviews, organizes and measures the creative campaigns used to grow ZEEMARK's marketplace. The media agency is an internal operating capability, available from the existing authorized operations console.

The marketplace remains the system of record for countries, products, supplier data, prices and orders. The media agency consumes approved marketplace product data; it does not become a second catalogue or payment system.

## 2. Repository placement

The implementation follows the existing pnpm workspace:

```text
apps/
  storefront/                 # Existing Next.js app and authorized /admin console
    app/admin/media/          # Integrated Media Studio route (next UI milestone)
packages/
  media-core/                 # Country-aware campaign and creative domain rules
  media-data/                 # Planned persistence and repository adapters
  media-integrations/         # Planned image/video/social provider adapters
  media-orchestrator/         # Planned task routing, queues and agent execution
agents/
  zeemark/
    media/                    # Media-agency role instructions
docs/
  media-agency/
    architecture.md
```

Do not create an independent `apps/media-agency` deployment for the launch. The first UI belongs at `/admin/media` in the existing storefront application, protected by the same staff authentication boundary. Shared packages are added under `packages/*`, already included by the workspace.

## 3. Specialist team (no generic customer-support role)

| Agent role | Core responsibility | Output |
|---|---|---|
| Media Orchestrator | Breaks down briefs, routes tasks and tracks dependencies | Production plan and task state |
| Creative Director | Defines campaign concept, creative direction and hooks | Creative brief and campaign concepts |
| Growth Strategist | Selects audience, objective, offer angle and channel mix | Channel strategy and experiment plan |
| Visual Art Director | Produces visual concepts, layouts and image-generation briefs | Image prompts, formats and visual QA notes |
| Video Producer | Builds short-form video concepts, scripts, shot lists and edit instructions | Reels/Shorts/TikTok production packs |
| Brand Guardian | Checks brand consistency, product truth, claims and country fit | Review findings and approval recommendation |
| Performance Analyst | Reads campaign results and recommends tested improvements | Performance report and next experiments |

These role instructions are not yet autonomous agents. They become executable only when the orchestration runtime, model gateway, persistence, permissions and provider adapters are implemented and tested.

## 4. End-to-end operating flow

1. **Select products:** Staff chooses one or more existing approved ZEEMARK products and a country market.
2. **Create brief:** Objective, audience, offer, key message, language, tone, channels and dates are captured.
3. **Plan:** Growth Strategist and Creative Director propose the angle, campaign structure and creative variants.
4. **Produce:** Visual Art Director and Video Producer generate prompts, copy, layouts and media assets through approved provider adapters.
5. **Quality review:** Brand Guardian checks product accuracy, price/offer accuracy, local language, prohibited claims, visual consistency and channel requirements.
6. **Human approval:** A named authorized staff member approves the exact assets, copy, country, channels and schedule.
7. **Schedule/publish:** Only approved campaign versions may be sent to connected social platforms. Publishing adapters must be idempotent and record provider responses.
8. **Measure:** Performance Analyst reads available metrics and proposes optimizations. Material changes return to review.

A new creative version invalidates approval for the previous version. A published campaign is never silently overwritten.

## 5. Campaign lifecycle and control gate

The initial domain lifecycle is:

`draft → in_production → ready_for_review → approved → scheduled → published`

Review may also result in `rejected`; rejected work can return to production through an explicit revision action.

The `@zeemarkt/media-core` package owns deterministic validation and transition rules. Publishing and scheduling are impossible from draft, production or review states. Approval is a recorded human decision, not an AI confidence score.

## 6. Country isolation

Every campaign, asset, generation request, approval, social connection, analytics record and audit event carries a country code (`LB` or `EG`). Country code is validated against the active deployment context server-side; a browser-supplied country code is not an authorization boundary.

Lebanon and Egypt must have separate:
- campaign and asset records;
- storage buckets or equivalent isolated storage namespaces;
- provider credentials and social-account connections;
- approval permissions and audit records;
- analytics and retention settings.

Do not share customer-level data, credentials, campaign records or assets across country deployments. Reusable templates and generic creative playbooks may be shared.

## 7. Data model (planned)

- `media_campaigns`: country, owner, brief, objective, status, timestamps.
- `media_campaign_versions`: immutable brief/copy/creative manifest snapshots.
- `media_tasks`: agent role, task input/output references, status, retry metadata.
- `media_assets`: country, campaign/version, storage key, media type, dimensions, provider, checksum and review state.
- `media_approvals`: exact version, reviewer, decision, notes and timestamp.
- `media_publications`: approved version, channel, scheduled time, provider post ID and delivery state.
- `media_metrics_snapshots`: channel, post, collection time and normalized metrics.
- `media_audit_events`: actor, country, action, target, outcome and correlation ID.

Schema changes must be introduced as reviewed migrations with row-level security and tests. Never expose provider secrets or private asset keys to the public storefront.

## 8. Integrations and cost policy

Provider adapters are replaceable interfaces. Image generation, video generation, asset storage and social publishing must be selected based on current availability, output quality, commercial rights, country support and cost. Do not hardwire a paid provider into domain logic.

Start with mock/fake adapters for deterministic tests. Enable real providers only after credentials, pricing, terms, usage limits and storage are reviewed. Never claim that a creative was generated or a post was published unless the provider confirms it.

Keep secrets server-side. Do not place API keys in Next.js public environment variables, prompts, browser code or logs. Use bounded retries, rate limits, idempotency keys and explicit failure states.

## 9. Permissions and non-negotiable controls

- Only authenticated staff with an explicit media permission may access the studio.
- AI roles may draft, analyze, generate and recommend; they cannot approve their own work.
- A human approves exact copy and assets before external publication.
- No autonomous ad spend, paid promotion, supplier purchase, payment, refund or financial commitment.
- No unsupported product claims, fake scarcity, fabricated testimonials, misleading before/after visuals or guaranteed outcomes.
- Record who approved each version and what was actually published.
- Respect platform rules, copyright, commercial-use terms, privacy and applicable local advertising requirements.

## 10. Delivery sequence

### Foundation (current branch)
- Country-aware brief validation and campaign state machine.
- Tests for validation, unique channels and human approval gates.
- Architecture and agent role instructions.

### Studio interface
- Add a responsive `/admin/media` area inside the existing Next.js app.
- Reuse staff authentication; add media-specific authorization before exposing campaign data.
- Brief builder, campaign board, creative review and approval history.

### Persistence and orchestration
- Add isolated database migrations, RLS policies, audit events and repository adapters.
- Connect 9Router/model gateway through server-side interfaces.
- Implement task routing, queue state, retry policy and human approval checkpoints.

### Creative production
- Add provider-neutral image and video generation adapters.
- Add asset versioning, previews, export formats and quality checks.
- Add reusable ZEEMARK creative templates and brand kits per country.

### Publishing and analytics
- Connect social platforms only after credential and permission review.
- Add scheduling, provider-confirmed publishing and analytics ingestion.
- Add controlled experiments and recommendations; keep spend/promotion approval manual.

## 11. Reuse and licensing note

The previously reviewed agency and client-portal repositories may inform design patterns only. Do not copy or deploy their code until each repository's current license, dependencies and intended commercial use have been reviewed. The ZEEMARK media domain and role instructions in this repository are original implementation work.

## 12. Definition of done for the foundation

- Campaign brief validation is deterministic and country-aware.
- Invalid briefs are rejected before persistence.
- Workflow transitions enforce approval before scheduling or publishing.
- Unit tests cover the rules.
- No live storefront, payment, supplier or order behavior is changed by this foundation.
- No real provider is represented as connected or active until configured and verified.


## Migration sequencing and status integrity

The Media Agency migrations are numbered `0017` and `0018` so they do not collide with the already-applied Hot Deals migrations `0015` and `0016`. Campaign status changes are guarded by a database trigger and must pass through the audited staff transition RPC. Authenticated clients do not receive unrestricted table-level UPDATE privileges on campaign records.
