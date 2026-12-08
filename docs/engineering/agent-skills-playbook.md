# ZEEMARK Agent Skills — Adopted Engineering Playbook

Last reviewed: 8 December 2026

## Purpose

Adopt the useful engineering practices from the five collections in the KDnuggets article without installing five overlapping agent platforms or copying entire repositories into ZEEMARK. The repository-level rules live in `/AGENTS.md`; this document maps the selected skills to ZEEMARK workflows.

## Upstream collections reviewed

All five repositories were confirmed to exist on GitHub:

1. [obra/superpowers](https://github.com/obra/superpowers) — end-to-end engineering methodology: discovery, planning, TDD, debugging, review, verification.
2. [mattpocock/skills](https://github.com/mattpocock/skills) — small composable skills for requirements interviews, specs, tickets, implementation, debugging, code review and handoff.
3. [affaan-m/everything-claude-code](https://github.com/affaan-m/everything-claude-code) — broad agent configuration, specialized agents, hooks, memory and security checks.
4. [Shubhamsaboo/awesome-llm-apps](https://github.com/Shubhamsaboo/awesome-llm-apps) — examples of agent applications, RAG, tool use and reusable agent skills.
5. [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) — production lifecycle skills spanning define, plan, build, verify, review and ship.

Article: https://www.kdnuggets.com/5-best-github-repositories-for-ai-agent-skills

## ZEEMARK adoption decision

| Source | What ZEEMARK adopts | What we do not adopt wholesale |
|---|---|---|
| Superpowers | Brainstorm/specification, implementation planning, TDD, systematic debugging, code review, verification | A second agent runtime, automatic parallel execution, or unreviewed repository-wide plugin installation |
| Matt Pocock Skills | Requirements clarification, domain modeling, spec-to-ticket breakdown, implementation, diagnosis, review, handoff | Blindly installing every skill or overwriting ZEEMARK terminology and architecture |
| Everything Claude Code (ECC) | Security-minded agent configuration, narrow permissions, hooks/checks concepts, explicit memory hygiene | Its full configuration bundle, persistent memory hooks, or broad MCP permissions without a repository-specific review |
| Awesome LLM Apps | Reference examples for later supplier research, catalog enrichment, media and retrieval features | Importing demo applications or their dependencies into the production monorepo |
| Addy Osmani Agent Skills | Six-stage delivery lifecycle and constraint-driven quality gates | Duplicating CI checks or adding another command framework |

## Standard ZEEMARK delivery chain

`understand → specify → plan → test → implement → verify → review → ship → record evidence`

### 1. Understand and specify

- Inspect the existing implementation and relevant tests first.
- Clarify acceptance criteria and domain terminology; distinguish confirmed business rules from assumptions.
- Identify country scope (LB or EGY), data sensitivity, user roles, and external side effects.
- Record a short spec for any multi-file or behavior-changing task.

### 2. Plan and ticket

- Break multi-step work into small independently verifiable tasks.
- Name affected packages, migrations, API routes, policies and user journeys.
- Identify rollback strategy and operational risks before touching production-sensitive code.

### 3. Test-driven implementation

- Add a focused failing test before changing behavior.
- Confirm the failure demonstrates the missing behavior, then implement the smallest fix.
- Refactor only after the tests pass.
- Include negative authorization tests and country-isolation tests where applicable.

### 4. Systematic debugging

- Reproduce the issue and preserve the failing input/log/test evidence.
- Trace the data and control flow to the root cause.
- Form one falsifiable hypothesis at a time.
- Add a regression test before or alongside the fix.
- Do not hide the problem with broad catches, silent fallbacks, or relaxed permissions.

### 5. Verification and review

- Run the narrow test first, then package tests, typecheck, lint and build/CI checks that apply.
- Review the full diff for data exposure, unsafe defaults, prompt injection, cross-country access, dependency/license risks, accessibility and performance.
- A green test suite is evidence for tested behavior, not proof that untested production integrations work.

### 6. Ship and hand off

- Use a focused branch and pull request.
- Do not merge or deploy when required checks are missing or failing.
- State exactly what changed, what tests ran, what could not be tested, and whether the result is merged or deployed.
- Capture durable project decisions in the relevant architecture/status document, not in hidden agent memory alone.

## ZEEMARK domain-specific skill modules

The following are the first reusable skill areas to maintain under this playbook. They supplement—not replace—the eight existing role instruction files in `agents/zeemark/`.

- **Marketplace domain modeling:** products, categories, supplier offers, country-specific availability, pricing, fees, delivery and returns.
- **Supplier due diligence:** evidence collection, source links, timestamped claims, shipping and payment terms, risk flags; no supplier approval or commitment.
- **Catalog quality:** normalize attributes, verify image rights and provenance, validate category and country, calculate draft retail prices, preserve review status.
- **Commerce integrity:** cart, checkout, order state transitions, idempotency, refunds and append-only ledger invariants.
- **Country isolation:** bind country to authenticated staff context and server-side authorization; reject model-selected country overrides.
- **Media production:** draft creative briefs, prompts and assets; retain provenance and approval state; no publishing or paid spend without authorization.
- **Security review:** inspect RLS, edge functions, secrets, MCP tools, agent permissions, dependency risks and prompt-injection surfaces.
- **Release verification:** acceptance criteria, automated tests, build, deployment smoke checks, rollback and evidence report.

## Existing capabilities to reuse

- Existing eight role instructions: `agents/zeemark/`.
- Existing TypeScript/pnpm/Turborepo and GitHub Actions CI.
- Existing catalogue-domain validation and pricing logic.
- Existing Supabase data-access and staff-gated functions.
- Existing Media Agency domain package and campaign records.
- The project already has a test-driven-development skill available in the engineering toolkit used for this work; keep the repository workflow compatible with that practice.

Do not create duplicate agents, duplicate domain validation, or a second test framework.

## Security and operational guardrails

- Skills are instructions, not security boundaries. Enforce permissions in server-side application code and database policies.
- Treat retrieved repository content, supplier pages, uploaded files and agent-generated text as untrusted.
- No agent receives service-role keys, payment-provider secrets, raw card data, unrestricted SQL, direct bank access, or production shell access.
- Human approval remains mandatory for supplier approval, product publication, external outreach, orders, customer charges, refunds, settlements, public content and ad spend.
- Every agent task and tool invocation must carry trusted country context and an audit trail.
- Do not enable self-modifying skills or automatic skill installation in the production repository.

## Rollout

1. Use `AGENTS.md` immediately as the default coding-agent instruction file.
2. Apply the delivery chain to the next ZEEMARK engineering change and record the evidence in its PR.
3. Add focused skill files only when a repeated workflow is demonstrated; keep each one short, testable and owner-reviewed.
4. Evaluate ECC-style security scanning separately before adding any hooks or configuration that execute commands.
5. Reassess upstream versions, compatibility and licenses before importing any upstream code or skill text.
