export type McpTransport = "streamable-http";

export interface McpServerDefinition {
  id: string;
  purpose: string;
  transport: McpTransport;
  allowedReadOnlyTools: readonly string[];
  credentialsRequired: boolean;
}

/**
 * Static server catalogue. Endpoints and credentials are supplied only by
 * trusted server-side deployment configuration; clients cannot register tools.
 */
export const MCP_SERVER_CATALOG: readonly McpServerDefinition[] = [
  {
    id: "supplier-research",
    purpose: "Public supplier and catalogue research; no ordering or purchasing",
    transport: "streamable-http",
    allowedReadOnlyTools: ["search_catalog", "get_product_details", "compare_supplier_profiles"],
    credentialsRequired: false,
  },
  {
    id: "public-research",
    purpose: "Public web search and page retrieval",
    transport: "streamable-http",
    allowedReadOnlyTools: ["search_web", "fetch_page"],
    credentialsRequired: false,
  },
  {
    id: "zeemark-repo-readonly",
    purpose: "Read-only inspection of the ZEEMARK source repository",
    transport: "streamable-http",
    allowedReadOnlyTools: ["search_code", "get_file_contents", "list_repository_tree"],
    credentialsRequired: true,
  },
  {
    id: "zeemark-docs-readonly",
    purpose: "Read-only access to explicitly approved ZEEMARK documentation",
    transport: "streamable-http",
    allowedReadOnlyTools: ["search_documents", "read_document"],
    credentialsRequired: true,
  },
] as const;

export interface McpToolDescriptor {
  serverId: string;
  name: string;
  description: string;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
  };
}

export type McpPolicyDecision =
  | { decision: "allow"; reason: "read_only" }
  | {
      decision: "approval_required";
      reason: "write_operation" | "unclassified_operation" | "server_not_allowlisted";
    }
  | {
      decision: "deny";
      reason: "destructive_operation" | "high_impact_operation" | "invalid_tool";
    };

const highImpactToolName =
  /(^|[_-])(publish|post|send|schedule|launch|spend|budget|purchase|order|checkout|charge|refund|transfer|pay|payment|payout|withdraw|delete|remove|execute|subscribe|cancel|invite|message|email)([_-]|$)/i;

export function getMcpServerDefinition(serverId: string): McpServerDefinition | undefined {
  return MCP_SERVER_CATALOG.find((server) => server.id === serverId);
}

function normalizeToolName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/**
 * Tool metadata is untrusted. Only exact tool names in the static catalogue,
 * with a read-only annotation and no destructive annotation, are auto-allowed.
 * Unknown tools fail closed and require a human decision.
 */
export function classifyMcpTool(tool: McpToolDescriptor): McpPolicyDecision {
  if (
    typeof tool.serverId !== "string" ||
    tool.serverId.trim() === "" ||
    typeof tool.name !== "string" ||
    !/^[a-z][a-z0-9_-]{1,79}$/i.test(tool.name)
  ) {
    return { decision: "deny", reason: "invalid_tool" };
  }

  if (tool.annotations?.destructiveHint === true) {
    return { decision: "deny", reason: "destructive_operation" };
  }

  if (highImpactToolName.test(normalizeToolName(tool.name))) {
    return { decision: "deny", reason: "high_impact_operation" };
  }

  const server = getMcpServerDefinition(tool.serverId);
  if (!server) {
    return { decision: "approval_required", reason: "server_not_allowlisted" };
  }

  const exactReadOnlyTool = server.allowedReadOnlyTools.includes(tool.name);
  if (exactReadOnlyTool && tool.annotations?.readOnlyHint === true) {
    return { decision: "allow", reason: "read_only" };
  }

  if (tool.annotations?.readOnlyHint === false) {
    return { decision: "approval_required", reason: "write_operation" };
  }

  return { decision: "approval_required", reason: "unclassified_operation" };
}

/**
 * Validates a remote Streamable HTTP endpoint against an explicit host
 * allowlist. This is a configuration guard, not a replacement for network
 * egress controls or DNS/IP validation at connection time.
 */
export function validateMcpServerEndpoint(
  endpoint: string,
  allowedHosts: readonly string[],
): string {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error("MCP server endpoint must be a valid absolute URL");
  }

  if (url.protocol !== "https:") {
    throw new Error("MCP server endpoints must use HTTPS");
  }

  if (url.username || url.password) {
    throw new Error("MCP server endpoint must not contain credentials");
  }

  if (url.search || url.hash) {
    throw new Error("MCP server endpoint must not contain query strings or fragments");
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const isIpLiteral = hostname.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
  const isLocalHostname =
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".lan") ||
    hostname === "home.arpa";

  if (!hostname || isIpLiteral || isLocalHostname) {
    throw new Error("MCP server endpoint must use a public DNS hostname");
  }

  if (url.port && url.port !== "443") {
    throw new Error("MCP server endpoint must use the standard HTTPS port");
  }

  const normalizedAllowlist = allowedHosts.map((host) => host.toLowerCase().replace(/\.$/, ""));
  if (!normalizedAllowlist.includes(hostname)) {
    throw new Error("MCP server host is not allowlisted");
  }

  return url.toString();
}
