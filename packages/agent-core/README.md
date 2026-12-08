# ZEEMARK Agent Core

This package contains the first executable safety primitive for the ZEEMARK agent pilot.

## Phase-one boundary

The authorization helper supports only these read-only scopes:

- `supplier.research.read`
- `catalog.public.read`
- `country.config.read`

Every tool request must match the actor and country from an authenticated server-side session. The request's country and actor are consistency checks only; they are not trusted identity sources.

All unsupported scopes—including supplier approval, product publication, supplier outreach, ordering, payments, refunds, settlement changes, advertising spend, and campaign publication—are rejected.

## Important limitation

This package is a pure domain guard. It does **not** authenticate staff, create an agent runtime, connect a model provider, call external tools, write to Supabase, or enforce database row-level security. The server/tool adapter must derive `AgentSessionContext` from the authenticated staff session and enforce the same country boundary at every data-access layer.

Do not pass model-generated session objects into `authorizeAgentToolCall`. Do not treat this helper as a replacement for server-side authorization or RLS.

## Next implementation gate

Before enabling a live Supplier Research Assistant, add a server-side adapter that:
1. obtains actor and country from the authenticated staff session;
2. exposes only the three read-only scopes above;
3. uses approved research sources and records source URLs/timestamps;
4. applies timeouts, rate limits, and safe error handling;
5. logs invocation metadata without secrets or unnecessary personal data; and
6. runs in a non-production/test context until reviewed.

Provider/runtime selection remains blocked on a verified free 9Router compatibility test or explicit approval for any metered provider. No paid usage is enabled by this package.
