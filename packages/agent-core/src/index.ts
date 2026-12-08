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


export type AgentRole =
  | "operations-orchestrator"
  | "supplier-sourcing-analyst"
  | "product-catalog-manager"
  | "orders-fulfillment-coordinator"
  | "customer-support-specialist"
  | "finance-risk-controller"
  | "growth-merchandising-strategist"
  | "trust-quality-reviewer";

export type AgentTaskStatus = "queued" | "running" | "completed" | "failed" | "rejected";

export interface AgentTask {
  taskId: string;
  countryCode: AgentCountryCode;
  requestedBy: string;
  role: AgentRole;
  objective: string;
  requestedScopes: AgentToolScope[];
  status: AgentTaskStatus;
  createdAt: string;
}

export type AgentEvidenceStatus = "verified" | "unverified" | "conflicting";

export interface AgentSource {
  sourceId: string;
  title: string;
  url: string;
  observedAt: string;
}

export interface AgentFinding {
  findingId: string;
  title: string;
  detail: string;
  evidenceStatus: AgentEvidenceStatus;
  sourceIds: string[];
}

export interface AgentTaskResult {
  taskId: string;
  countryCode: AgentCountryCode;
  status: "completed" | "failed";
  summary: string;
  findings: AgentFinding[];
  sources: AgentSource[];
  assumptions: string[];
  warnings: string[];
  generatedAt: string;
}

export type AgentAuditEventType =
  | "task.created"
  | "tool.invoked"
  | "tool.denied"
  | "result.recorded"
  | "review.accepted"
  | "review.rejected";

export interface AgentAuditEvent {
  eventId: string;
  taskId: string;
  actorId: string;
  countryCode: AgentCountryCode;
  eventType: AgentAuditEventType;
  occurredAt: string;
  scope?: AgentToolScope;
}

const SUPPORTED_ROLES: readonly AgentRole[] = [
  "operations-orchestrator",
  "supplier-sourcing-analyst",
  "product-catalog-manager",
  "orders-fulfillment-coordinator",
  "customer-support-specialist",
  "finance-risk-controller",
  "growth-merchandising-strategist",
  "trust-quality-reviewer",
];

const TASK_STATUSES: readonly AgentTaskStatus[] = [
  "queued",
  "running",
  "completed",
  "failed",
  "rejected",
];

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasTimestamp(value: unknown): value is string {
  return hasText(value) && !Number.isNaN(Date.parse(value));
}

/** Returns stable validation codes; an empty array means the task is valid. */
export function validateAgentTask(task: AgentTask): string[] {
  const errors: string[] = [];

  if (!task || typeof task !== "object") return ["invalid_task"];
  if (!hasText(task.taskId)) errors.push("missing_task_id");
  if (task.countryCode !== "LB" && task.countryCode !== "EG") {
    errors.push("unsupported_country");
  }
  if (!hasText(task.requestedBy)) errors.push("missing_requester");
  if (!SUPPORTED_ROLES.includes(task.role)) errors.push("unsupported_role");
  if (!hasText(task.objective) || task.objective.length > 2000) {
    errors.push("invalid_objective");
  }
  if (
    !Array.isArray(task.requestedScopes) ||
    task.requestedScopes.length === 0
  ) {
    errors.push("missing_scopes");
  } else if (
    task.requestedScopes.some(
      (scope) => !SUPPORTED_SCOPES.includes(scope),
    )
  ) {
    errors.push("unsupported_scope");
  }
  if (!TASK_STATUSES.includes(task.status)) errors.push("invalid_task_status");
  if (!hasTimestamp(task.createdAt)) errors.push("invalid_created_at");

  return errors;
}

/** Validates provenance and prevents a result being attached to another country/task. */
export function validateAgentTaskResult(
  result: AgentTaskResult,
  task: AgentTask,
): string[] {
  const errors: string[] = [];

  if (!result || typeof result !== "object") return ["invalid_result"];
  if (!task || typeof task !== "object") return ["invalid_task_context"];
  if (result.taskId !== task.taskId) errors.push("task_mismatch");
  if (result.countryCode !== task.countryCode) errors.push("country_mismatch");
  if (result.countryCode !== "LB" && result.countryCode !== "EG") {
    errors.push("unsupported_country");
  }
  if (result.status !== "completed" && result.status !== "failed") {
    errors.push("invalid_result_status");
  }
  if (!hasText(result.summary)) errors.push("missing_summary");
  if (!Array.isArray(result.findings)) errors.push("invalid_findings");
  if (!Array.isArray(result.sources)) errors.push("invalid_sources");
  if (!Array.isArray(result.assumptions) || result.assumptions.some((item) => !hasText(item))) {
    errors.push("invalid_assumptions");
  }
  if (!Array.isArray(result.warnings) || result.warnings.some((item) => !hasText(item))) {
    errors.push("invalid_warnings");
  }
  if (!hasTimestamp(result.generatedAt)) errors.push("invalid_generated_at");

  const sourceIds = new Set<string>();
  if (Array.isArray(result.sources)) {
    for (const source of result.sources) {
      if (!source || !hasText(source.sourceId) || !hasText(source.title) || !hasTimestamp(source.observedAt)) {
        errors.push("invalid_source");
        continue;
      }
      if (sourceIds.has(source.sourceId)) errors.push("duplicate_source_id");
      sourceIds.add(source.sourceId);
      try {
        const parsed = new URL(source.url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          errors.push("invalid_source_url");
        }
      } catch {
        errors.push("invalid_source_url");
      }
    }
  }

  if (Array.isArray(result.findings)) {
    for (const finding of result.findings) {
      if (
        !finding ||
        !hasText(finding.findingId) ||
        !hasText(finding.title) ||
        !hasText(finding.detail) ||
        !["verified", "unverified", "conflicting"].includes(finding.evidenceStatus) ||
        !Array.isArray(finding.sourceIds)
      ) {
        errors.push("invalid_finding");
        continue;
      }
      if (finding.evidenceStatus === "verified" && finding.sourceIds.length === 0) {
        errors.push("verified_finding_missing_source");
      }
      if (finding.sourceIds.some((sourceId) => !sourceIds.has(sourceId))) {
        errors.push("finding_source_missing");
      }
    }
  }

  return [...new Set(errors)];
}

/** Validates a minimal audit event without accepting arbitrary payloads or secrets. */
export function validateAgentAuditEvent(event: AgentAuditEvent): string[] {
  const errors: string[] = [];

  if (!event || typeof event !== "object") return ["invalid_audit_event"];
  if (!hasText(event.eventId)) errors.push("missing_event_id");
  if (!hasText(event.taskId)) errors.push("missing_task_id");
  if (!hasText(event.actorId)) errors.push("missing_actor_id");
  if (event.countryCode !== "LB" && event.countryCode !== "EG") {
    errors.push("unsupported_country");
  }
  if (
    ![
      "task.created",
      "tool.invoked",
      "tool.denied",
      "result.recorded",
      "review.accepted",
      "review.rejected",
    ].includes(event.eventType)
  ) {
    errors.push("unsupported_event_type");
  }
  if (event.scope !== undefined && !SUPPORTED_SCOPES.includes(event.scope)) {
    errors.push("unsupported_scope");
  }
  if (
    (event.eventType === "tool.invoked" || event.eventType === "tool.denied") &&
    event.scope === undefined
  ) {
    errors.push("missing_tool_scope");
  }
  if (!hasTimestamp(event.occurredAt)) errors.push("invalid_occurred_at");

  return errors;
}
