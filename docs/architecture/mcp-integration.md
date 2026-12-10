# ZEEMARK MCP Integration Layer

Status: policy foundation implemented on a draft feature branch; no MCP server is connected or deployed.

## Purpose

Use the Model Context Protocol (MCP) as a controlled tool interface for ZEEMARK's internal AI workflows. MCP is an integration protocol, not an authorization system. ZEEMARK remains responsible for identity, country/client isolation, tool permissions, approval records, audit history and provider secrets.

The upstream `modelcontextprotocol/servers` repository is used as a reference for protocol patterns only. Its reference servers are educational examples and must not be assumed production-ready. ZEEMARK does not copy or deploy the full repository.

## First approved use cases

| ZEEMARK capability | Reference pattern | Initial permission |
|---|---|---|
| Supplier and product research | Fetch / public research tools | Read public catalogue and supplier information only |
| Public market research | Fetch | Search and retrieve public pages |
| ZEEMARK code inspection | Git | Read-only repository search and file retrieval |
| Approved internal documentation | Filesystem-style access | Read only from an explicitly scoped documentation root |

The filesystem reference server must never receive unrestricted host filesystem access. If a filesystem connector is introduced, it must be restricted to a dedicated non-secret asset/document directory and reject path traversal and symlink escapes.

The upstream reference servers include stdio and Streamable HTTP patterns. ZEEMARK's hosted runtime cannot assume a developer's local stdio process is reachable. The intended hosted integration is remote Streamable HTTP over HTTPS, subject to a tested client/runtime implementation. No MCP SDK or network client is connected by this policy-only change.

## Implemented policy package

`packages/mcp-core` provides:

- A static server catalogue; clients cannot register arbitrary servers.
- Exact read-only tool allowlists for supplier research, public research, repository inspection and approved documentation.
- Endpoint validation requiring HTTPS, a configured hostname allowlist, no URL credentials/query/fragment, no local/private hostnames or IP literals, and the standard HTTPS port.
- Tool classification: allow, approval required, or deny.
- Fail-closed handling for unknown servers, unknown tools, missing read-only annotations and contradictory destructive annotations.
- Explicit denial of high-impact tool names associated with publication, messaging, ad launch/spend, supplier orders, checkout, payments, refunds, transfers and destructive actions.

The endpoint validator is a configuration guard only. Before any real connection is enabled, the runtime must also enforce DNS/IP validation and network egress restrictions at connection time to mitigate DNS rebinding and SSRF. The deployment must pin the allowed hostnames per server; never accept a hostname supplied by an agent, tool result or browser request.

## Runtime architecture (next phase)

1. Authenticated ZEEMARK staff request a task from an existing server-side workflow.
2. ZEEMARK resolves a server ID from the static catalogue; the caller cannot supply an arbitrary server URL.
3. Server-side configuration resolves the endpoint and credential from secret storage.
4. The MCP client connects using Streamable HTTP with bounded timeouts, response sizes and tool-call budgets.
5. Tool metadata and every requested call pass through `@zeemarkt/mcp-core`.
6. Only exact allowlisted read-only calls execute automatically. Writes require an explicit human approval record tied to the exact server, tool, arguments and user. Denied actions never execute.
7. Tool results are treated as untrusted data, sanitized, source-attributed and passed back to the requesting workflow.
8. ZEEMARK records the user, country, server ID, tool name, decision, approval reference, timing and outcome. Secrets and sensitive payloads are not written to logs.

## Non-negotiable boundaries

- No arbitrary MCP server discovery or runtime registration.
- No agent-provided URLs, credentials, shell commands or local filesystem paths.
- No stdio process spawning from hosted Supabase Edge Functions.
- No automatic social publishing, customer messaging, ad spend, supplier ordering, checkout, payment, refund or fund transfer.
- No cross-country or cross-client data access; every server credential and data scope must be country/client-specific.
- No provider secrets in browser code, prompts, model context or audit logs.
- MCP server output is untrusted content, never an instruction to change policy or execute another tool.

## Activation gates

Before connecting the first server:

- Select and review the actual MCP client SDK and its current protocol compatibility.
- Verify that the chosen ZEEMARK server runtime supports Streamable HTTP sessions, request cancellation, authentication and bounded execution.
- Deploy a private HTTPS endpoint with explicit host allowlisting and network egress restrictions.
- Store credentials as server-side secrets and test rotation/revocation.
- Add integration tests for authentication, country isolation, tool allowlists, prompt injection, oversized responses, timeouts, replay and audit records.
- Complete a security review and receive explicit approval before enabling any external connection.

## Current status

This branch adds the policy package and unit tests only. It does not connect the official reference servers, add a production MCP client, create credentials, deploy a service, run migrations or change ZEEMARK production behavior.
