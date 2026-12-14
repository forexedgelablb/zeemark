# ZEEMARK Agent Runtime

A small, provider-request policy and client layer for the ZEEMARK Responses API pilot.

## Scope

- Builds a country-bound OpenAI Responses API request.
- Enables public web search.
- Optionally attaches an OpenAI Secure MCP Tunnel only when a tunnel ID, label, and explicit tool allowlist are supplied.
- Requires human approval for every MCP tool call.
- Disables response storage with `store: false`.
- Caps generated output at 1,200 tokens and performs no automatic retries.
- Rejects unsafe/high-impact MCP tool names.
- Exposes `runAgentResponsesTask` to make exactly one request when explicitly called with a server-side API key; it returns the provider response, including any MCP approval request, to the caller.

## Important

This package does not authenticate staff, persist tasks, manage approval continuation, or connect a tunnel. The service adapter must implement those controls before live use. Never put an API key, tunnel ID, endpoint, or secret in this package or browser code. Tests use a fake fetcher; CI does not call the OpenAI API.
