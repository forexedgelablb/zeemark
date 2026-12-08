export type AgentCountryCode = "LB" | "EG";

export type AgentToolScope =
  | "supplier.research.read"
  | "catalog.public.read"
  | "country.config.read";

/**
 * Identity and permissions must be derived by the server from the authenticated
 * staff session. Never construct this object from model-generated arguments.
 */
export interface AgentSessionContext {
  actorId: string;
  countryCode: AgentCountryCode;
  allowedScopes: AgentToolScope[];
}

export interface AgentToolRequest {
  actorId: string;
  countryCode: string;
  scope: string;
}

export type AgentAuthorizationFailure =
  | "invalid_session"
  | "invalid_request"
  | "country_mismatch"
  | "actor_mismatch"
  | "scope_not_supported"
  | "scope_not_granted";

export type AgentAuthorizationResult =
  | { allowed: true }
  | { allowed: false; reason: AgentAuthorizationFailure };

const SUPPORTED_SCOPES: readonly AgentToolScope[] = [
  "supplier.research.read",
  "catalog.public.read",
  "country.config.read",
];

/**
 * Phase-one agent authorization: read-only, country-bound scopes only.
 * This is a domain guard, not a replacement for server authentication,
 * database row-level security, or tool-server authorization.
 */
export function authorizeAgentToolCall(
  session: AgentSessionContext,
  request: AgentToolRequest,
): AgentAuthorizationResult {
  if (
    !session ||
    (session.countryCode !== "LB" && session.countryCode !== "EG") ||
    typeof session.actorId !== "string" ||
    session.actorId.trim() === "" ||
    !Array.isArray(session.allowedScopes) ||
    session.allowedScopes.some((scope) => !SUPPORTED_SCOPES.includes(scope))
  ) {
    return { allowed: false, reason: "invalid_session" };
  }

  if (
    !request ||
    typeof request.actorId !== "string" ||
    request.actorId.trim() === "" ||
    typeof request.countryCode !== "string" ||
    typeof request.scope !== "string" ||
    request.scope.trim() === ""
  ) {
    return { allowed: false, reason: "invalid_request" };
  }

  if (request.countryCode !== session.countryCode) {
    return { allowed: false, reason: "country_mismatch" };
  }

  if (request.actorId !== session.actorId) {
    return { allowed: false, reason: "actor_mismatch" };
  }

  if (!SUPPORTED_SCOPES.includes(request.scope as AgentToolScope)) {
    return { allowed: false, reason: "scope_not_supported" };
  }

  if (!session.allowedScopes.includes(request.scope as AgentToolScope)) {
    return { allowed: false, reason: "scope_not_granted" };
  }

  return { allowed: true };
}
