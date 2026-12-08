# ZEEMARK Media Agency — Product and Automation Specification

Status: approved product direction; implementation not yet started.

## Purpose

Build ZEEMARK Media Agency as a first-party module inside the existing ZEEMARK operations dashboard. It serves ZEEMARK first and may later serve external business clients as a separate revenue line with isolated client workspaces, permissions, assets and billing.

This is a product module, not a collection of autonomous chatbots. A central workflow coordinates specialist agents and records every brief, generated asset, review, approval, publication and result.

## Core workflow

1. Select an approved catalogue product, category, Hot Deal, seasonal event or external-client brief.
2. Research the audience, market positioning, product facts, offer validity and campaign objective.
3. Generate a campaign brief and creative direction.
4. Produce channel-specific copy and visual assets.
5. Run factual, brand, rights, dimensions and policy checks.
6. Present a preview and approval request in the Media Agency dashboard.
7. Publish or schedule only through an authorized connected channel after approval.
8. Collect available reach, engagement, click and conversion metrics.
9. Recommend and prepare iterations; never increase advertising spend without explicit approval.

## Specialist agent roles

- Marketing Director / Orchestrator: plans, delegates, tracks dependencies and summarizes results.
- Market Research: audience, competitor, category and trend research with source records.
- Campaign Strategist: objective, offer, audience, channel mix, creative brief and KPIs.
- Art Director / Brand Guardian: visual direction, brand rules, composition and review.
- Image Creative: product scenes, backgrounds, campaign graphics, banners, stories and ad variants.
- Video Creative: scripts, storyboards, shot lists, captions, aspect ratios and short-form video packages.
- Copywriter / Localization: headlines, captions, CTAs, product copy and English/Arabic variants.
- Social Publisher: platform-specific formatting, calendars, drafts and authorized publishing.
- Ads Specialist: campaign proposals, audience hypotheses, creative tests and budget recommendations.
- Influencer & Partnerships: creator discovery, outreach drafts and collaboration tracking.
- SEO & Content: metadata, landing-page copy and evergreen content.
- Analytics: channel performance, attribution where available, experiments and recommendations.
- Compliance & Rights Reviewer: checks claims, product restrictions, permissions, image rights and disclosures.

## Visual production

The system must support:
- Product-led creatives using approved catalogue photos and product facts.
- Homepage hero and Hot Deals banners.
- Social feed posts, stories, carousels and ad variants.
- Reels/TikTok creative packs: script, storyboard, scene prompts, captions, overlays and export specifications.
- Reusable templates with editable text, logo placement, typography, safe areas and brand colors.
- Variant generation for A/B testing with asset lineage and version history.

Do not invent product features, discounts, stock, delivery promises, testimonials, certifications or before/after claims. Product images must not materially misrepresent the actual item. Preserve source image, rights/permission status, generated prompt, model/provider, output, dimensions and reviewer decision.

A template renderer can provide predictable layouts and text overlays at low/no incremental model cost. High-quality generative image/video APIs may incur usage charges and require provider credentials. Keep providers pluggable; default to free/local or already-available tools where practical. Do not enable paid generation until the owner approves a provider and budget.

## Dashboard areas

- Overview and campaign pipeline
- AI Agent Control Room (roles, tasks, status, permissions, run history)
- Campaign briefs and approvals
- Creative Studio and asset library
- Brand kits and reusable templates
- Social calendar and publishing queue
- Advertising plans and budget approvals
- Influencer/partner CRM
- Analytics and experiment reports
- External client workspaces (later phase)

## Data and security boundaries

- Country-scoped data: LB and EGY remain isolated.
- ZEEMARK internal workspace is separate from future external client workspaces.
- Store asset metadata and storage references; use private storage and signed access for unpublished/client assets.
- Never expose provider API keys in browser code; use server-side secrets.
- Apply least-privilege roles, audit events and row-level security.
- External client users must never see another client's briefs, assets, analytics or credentials.
- Do not upload supplier-restricted imagery or third-party content without usage permission.

## Approval gates

Human approval is required before:
- Publishing any public post, campaign or asset.
- Sending influencer or client outreach.
- Launching or changing paid advertising.
- Committing any spend or subscription.
- Making product claims, price/discount claims or delivery promises.
- Using third-party or customer imagery where rights/consent are uncertain.

Agents may research, draft, generate previews, schedule proposals and analyze results autonomously within configured limits. They may not publish or spend autonomously by default.

## Phased implementation

### Phase 1 — Internal ZEEMARK creative operations
- Media Agency navigation and dashboard shell.
- Brand kit and campaign/creative brief records.
- Asset library and approval queue.
- Template-based banners, Hot Deals graphics and social formats.
- AI agent task orchestration with audit trail and manual execution fallback.
- Product-to-campaign workflow using approved catalogue products only.

### Phase 2 — Generative visual and video providers
- Pluggable image generation provider and secure server-side adapter.
- Image editing/variation workflow and product-image safeguards.
- Video generation/export provider integration where quality, licensing and cost are acceptable.
- Usage metering, quotas and budget approval.

### Phase 3 — Social channels and measurement
- OAuth-based channel connections.
- Draft/publish/schedule integrations supported by each platform.
- Analytics ingestion, link tracking and conversion attribution.
- Human-approved campaign experiments.

### Phase 4 — External agency clients
- Separate client workspaces, onboarding, brand kits, permissions and asset ownership.
- Service packages, approvals, usage limits and billing records.
- Client reporting and agency operations.

## Acceptance criteria

- Staff can create a campaign from an approved product without re-entering its factual product data.
- The system produces a campaign brief, copy variants and correctly sized visual previews.
- Every asset has source, version, rights status and approval state.
- No public publication or advertising spend occurs without a recorded authorized approval.
- Country and client workspace isolation is enforced by database policies and tested.
- Provider failure does not lose briefs or approved assets; manual/template fallback remains available.
- Typecheck, unit tests, security checks and live route verification pass before release.

## Current implementation snapshot — 8 December 2026

The first internal creative workflow is now available at `/admin/media.html` on the static storefront:

- Staff-only access uses the existing ZEEMARK Supabase authentication flow.
- Staff can enter a product name, category, verified product facts, objective, channel, format, tone, language, approved price/offer and call to action.
- A tested domain helper produces a channel-sized campaign draft, caption and product-faithful AI visual prompt.
- The prompt prohibits invented product claims, unsupported prices/discounts, altered product attributes and unapproved publishing/spend.
- Drafts can be copied and saved in the current staff member's browser, scoped by country and authenticated user.

This is a first vertical slice, not the full Media Agency. Drafts are browser-local and are not synchronized to Supabase; catalogue product auto-selection, image upload/storage, generated asset tracking, approval records, AI provider adapters, social publishing and analytics are not yet implemented. See `docs/architecture/media-agency-toolbox.md` for the external creative-tool assessment.

## Explicit non-claims

This specification does not mean AI agents, image/video generation APIs, social integrations, or automatic publishing are currently active. No paid provider, API key, advertising budget or external client commitment is authorized by this document.
