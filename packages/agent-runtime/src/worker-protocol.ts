import type { AgentCountryCode } from "./index.js";

export const ZEEMARK_AGENT_ROLE_IDS = [
  "operations-orchestrator",
  "product-catalog-manager",
  "supplier-sourcing-analyst",
  "orders-fulfillment-coordinator",
  "customer-support-specialist",
  "finance-risk-controller",
  "growth-merchandising-strategist",
  "trust-quality-reviewer",
] as const;

export type ZeemarkAgentRoleId = typeof ZEEMARK_AGENT_ROLE_IDS[number];

export interface WorkerTaskEnvelope {
  taskId: string;
  countryCode: AgentCountryCode;
  roleId: ZeemarkAgentRoleId;
  objective: string;
  deadline: string;
  evidenceRequirements: readonly string[];
  allowedTools: readonly [];
}

const ROLE_IDS = new Set<string>(ZEEMARK_AGENT_ROLE_IDS);

/**
 * Validate an untrusted cloud-to-worker task before local model execution.
 * The current 9Router worker protocol is text-only: no tools or side effects.
 */
export function validateWorkerTaskEnvelope(input: unknown): WorkerTaskEnvelope {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Worker task envelope must be an object");
  }

  const value = input as Record<string, unknown>;
  const taskId = value.taskId;
  const countryCode = value.countryCode;
  const roleId = value.roleId;
  const objective = value.objective;
  const deadline = value.deadline;
  const evidenceRequirements = value.evidenceRequirements;
  const allowedTools = value.allowedTools;

  if (typeof taskId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId)) {
    throw new Error("Worker task ID must be a UUIDv4");
  }
  if (countryCode !== "LB" && countryCode !== "EG") {
    throw new Error("Unsupported ZEEMARK country");
  }
  if (typeof roleId !== "string" || !ROLE_IDS.has(roleId)) {
    throw new Error("Unknown ZEEMARK agent role");
  }
  if (typeof objective !== "string" || !objective.trim() || objective.length > 2000) {
    throw new Error("Invalid worker task objective");
  }
  if (typeof deadline !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(deadline)
    || !Number.isFinite(Date.parse(deadline))) {
    throw new Error("Worker task deadline must be an ISO timestamp");
  }
  if (!Array.isArray(evidenceRequirements) || evidenceRequirements.length > 10
    || !evidenceRequirements.every((item) => typeof item === "string" && item.trim().length > 0 && item.length <= 500)) {
    throw new Error("Invalid worker evidence requirements");
  }
  if (!Array.isArray(allowedTools) || allowedTools.length !== 0) {
    throw new Error("9Router worker tasks must not request tools");
  }

  return Object.freeze({
    taskId,
    countryCode: countryCode as AgentCountryCode,
    roleId: roleId as ZeemarkAgentRoleId,
    objective: objective.trim(),
    deadline,
    evidenceRequirements: Object.freeze([...evidenceRequirements]) as readonly string[],
    allowedTools: Object.freeze([]) as readonly [],
  });
}
