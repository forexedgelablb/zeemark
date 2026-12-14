# ZEEMARK Agent Runtime

A small, provider-request policy layer for the ZEEMARK Responses API pilot.

## Scope

- Builds a country-bound OpenAI Responses API request.
- Enables public web search.
- Optionally attaches an OpenAI Secure MCP Tunnel only when a tunnel ID, label, and explicit tool allowlist are supplied.
- Requires human approval for every MCP tool call.
- Disables response storage with `store: false`.
- Rejects unsafe/high-impact MCP tool names.

## Important

This package does not authenticate staff, call the API, persist tasks, manage approvals, or connect a tunnel. The service adapter must implement those controls before live use. No API key, tunnel ID, endpoint, or secret belongs in this package or in browser code.
