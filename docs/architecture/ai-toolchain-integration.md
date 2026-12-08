# ZEEMARK AI Development and Creative Toolchain Integration

Status: approved integration design; local Claude Code installation, optional community mods, and production creative-generation providers are not confirmed as installed or active.

Last reviewed: 2026-12-08.

## Objective

Use the three founder-supplied resources as complementary parts of one ZEEMARK workflow:

1. Anthropic Claude Code: developer-side engineering assistant for the existing ZEEMARK repository.
2. Awesome Claude Code Mods: discovery catalogue for carefully reviewed developer-workflow extensions.
3. EGYMOD3 Trend AI Images: visual-trend and prompt-inspiration reference for ZEEMARK Media Agency.

These are not three production services to bundle into the storefront. Each has a different role and trust boundary.

## 1. Claude Code — engineering workspace

Source: https://github.com/anthropics/claude-code

Use Claude Code locally in the ZEEMARK repository to help with:
- Repository understanding and implementation planning.
- TypeScript/Next.js development, tests, debugging, and refactoring.
- Reviewing database migrations, RLS policies, API boundaries, and country isolation.
- Working with Git branches and preparing reviewable changes.
- Supporting the existing specialist role instructions in `agents/zeemark/`.

Project guidance is provided in the repository-root `CLAUDE.md`. Claude Code is a developer tool, not a runtime dependency of the public marketplace. Do not add it to the storefront bundle, Render service, customer sessions, or production server. Do not assume it is installed or authenticated on the owner's computer.

Recommended working loop:
1. Open the existing `forexedgelablb/zeemark` repository.
2. Read `CLAUDE.md` and the relevant status/architecture documents.
3. Ask Claude Code to inspect and plan before editing.
4. Implement in a focused branch or reviewable commit.
5. Run typecheck, tests, lint, and build as applicable.
6. Review the diff and verify the target country/project before merge or deployment.

Official references:
- https://code.claude.com/docs/en/overview
- https://github.com/anthropics/claude-code

## 2. Awesome Claude Code Mods — reviewed extension discovery

Source: https://github.com/karanb192/awesome-claude-code-mods

The catalogue is an independent community-maintained scan of Claude Code mods. Its reported access information is useful for triage, but it is not an Anthropic security certification and does not guarantee safe behavior or runtime compatibility.

Use it to discover possible improvements such as:
- Read-only code navigation and repository visibility.
- Context/usage observability.
- Safer command and permission review.
- Test and code-review workflow support.
- Carefully scoped developer productivity tools.

Before any mod is installed:
1. Confirm the installed Claude Code version meets the mod's stated minimum.
2. Read the mod's source and exact installation instructions.
3. Inspect validator output and its declared file, process, model, and network access.
4. Prefer the least-privilege option; avoid network access or process execution unless essential.
5. Check maintenance, license, dependencies, platform compatibility, and reported warnings.
6. Test in an isolated session or disposable checkout before using it on the main ZEEMARK workspace.
7. Record the mod name, version/commit, purpose, access, review date, and removal instructions.

Do not bulk-install the catalogue, run arbitrary install scripts, or grant broad filesystem/network permissions. No community mod is required for ZEEMARK to build or run.

The catalogue documents a `mod-finder` plugin that can search the catalogue from Claude Code. Treat that as optional: inspect its source and local MCP behavior before installation. Do not add its MCP server to ZEEMARK production configuration.

Catalogue: https://mods.aidojo.si/
Repository: https://github.com/karanb192/awesome-claude-code-mods

## 3. EGYMOD3 Trend AI Images — Media Agency inspiration

Source: https://egymod3.com/trend-ai-images/

The supplied page is an article containing example AI image prompts, including cinematic/editorial portrait directions. It is not a documented image-generation API, model endpoint, SDK, or licensed asset feed. Therefore:
- Use it as a human-reviewed inspiration/reference source.
- Do not scrape it as a production dependency or represent it as an integrated generation provider.
- Do not copy its example prompts wholesale into paid/commercial campaigns without reviewing rights and suitability.
- Translate useful visual principles (lighting, composition, mood, setting, camera framing, background, and aspect ratio) into original ZEEMARK-specific creative briefs.
- Do not use portrait-oriented prompts as product photography prompts without adapting them to the actual product category.
- Never imply that AI-generated images show the exact item, material, size, color, packaging, or included accessories unless checked against approved product evidence.
- Do not generate or publish a real person's likeness without appropriate permission.

### ZEEMARK visual workflow

1. Select a product/category/campaign from approved ZEEMARK catalogue data.
2. Pull only verified product facts and approved source images.
3. Select a visual direction inspired by current trends (e.g. clean studio, premium editorial, warm lifestyle, cinematic dark, seasonal, or minimal product-led).
4. Create an original prompt with product-specific composition, background, lighting, camera framing, format, and negative constraints.
5. Generate a draft using an approved provider or an authorized manual tool.
6. Check product fidelity, rights, brand consistency, text accuracy, dimensions, and country-specific campaign claims.
7. Store the source image reference, original prompt, provider/model, generated output, dimensions, country, campaign, rights status, reviewer, and approval state.
8. Publish only after a recorded human approval through an authorized channel.

### Initial prompt structure

Use this as an original ZEEMARK prompt template, not as a claim that an image provider is connected:

```text
Create an original commercial visual for ZEEMARK featuring [approved product].
Product facts that must remain accurate: [verified facts only].
Composition: [product framing and placement].
Setting/background: [category-appropriate environment].
Lighting: [studio / soft daylight / editorial / cinematic].
Visual direction: [selected campaign mood].
Brand treatment: [approved ZEEMARK logo and brand rules, if supplied].
Format: [1:1 / 4:5 / 9:16 / 16:9], with safe space for copy.
Fidelity constraints: do not alter product shape, material, color, finish,
packaging, included parts, or proportions. Do not add logos or claims.
Do not invent text, labels, certifications, discounts, stock, or testimonials.
Return a clean visual draft; all text and pricing will be added separately
using approved ZEEMARK templates.
```

## 4. Where the integrations fit in ZEEMARK

| Layer | Tool/reference | Purpose | Production status |
|---|---|---|---|
| Developer workflow | Claude Code + `CLAUDE.md` | Build, test, review existing code | Instructions added; local installation not verified |
| Extension discovery | Awesome Claude Code Mods | Find optional developer extensions | Reference only; no mods approved/installed |
| Creative direction | EGYMOD3 Trend AI Images | Inspiration and prompt patterns | Reference only; no API integration |
| Production AI workflows | Existing ZEEMARK agent specifications + planned 9Router adapter | Future supplier, catalog, support, finance, and media workflows | Not active as autonomous agents |
| Media Agency | `docs/architecture/media-agency.md` | Briefs, creative assets, review, approvals, publishing | Product specification; implementation not complete |

## 5. Required safeguards

- Keep ZEEMARK-LB and ZEEMARK-EGY data, credentials, customers, suppliers, orders, payments, storage, and reports separate.
- Do not connect Claude Code or community mods to production secrets by default.
- Never expose service-role keys, supplier credentials, payment credentials, or private customer data to prompts or mod logs.
- Require human approval for supplier purchases, customer charges, refunds, transfers, ad spend, public publishing, and legally binding commitments.
- Keep third-party mod access minimal and documented.
- Keep AI-generated creative assets traceable to their prompts and source material.
- Do not introduce paid model/image services, subscriptions, or usage charges without explicit owner approval.

## 6. Implementation sequence

- [x] Inspect the existing ZEEMARK repository, technology stack, specialist role specifications, and Media Agency specification.
- [x] Add root-level Claude Code project instructions in `CLAUDE.md`.
- [x] Document the three-resource integration and their boundaries.
- [x] Run repository CI after the initial toolchain documentation commit; typecheck, tests and application build passed.
- [x] Add the EGYMOD3 free-tools article and AI marketing workflow as research references; evaluate Pippit AI as a manual free-tier candidate only.
- [ ] Install/configure Claude Code on the owner's development machine, only after confirming the target machine and account.
- [ ] Evaluate individual community mods against a ZEEMARK-specific need; install none by default.
- [x] Deliver the first staff-only Media Agency brief/prompt builder with product-fidelity and no-unapproved-publish/spend guardrails.
- [ ] Add database-backed campaign records, asset provenance, rights review, and a shared human approval workflow.
- [ ] Select and approve a real image-generation provider before implementing a server-side adapter.
- [ ] Keep 9Router-backed production agent orchestration as a separate implementation track from the developer-side Claude Code tool.

## Acceptance criteria

- A developer opening this repository receives ZEEMARK-specific instructions automatically through `CLAUDE.md`.
- Claude Code is clearly separated from the customer-facing production runtime.
- Every optional mod has a recorded least-privilege review before installation.
- Creative prompts use approved product facts and preserve product fidelity.
- Generated assets have provenance, rights status, and approval records.
- No cross-country data leakage, secret exposure, unapproved purchase/payment/refund, or unapproved public publishing is introduced.
