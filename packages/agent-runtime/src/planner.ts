import type { AgentCountryCode } from "./index.js";
import { ZEEMARK_AGENT_ROLE_IDS, type ZeemarkAgentRoleId } from "./worker-protocol.js";

export interface AgentPlan {
  readonly countryCode: AgentCountryCode;
  readonly objective: string;
  readonly primaryRoleId: ZeemarkAgentRoleId;
  readonly reviewRoleId: "trust-quality-reviewer";
  readonly sequence: readonly ZeemarkAgentRoleId[];
  readonly rationale: string;
}

const ROUTES: ReadonlyArray<{
  roleId: ZeemarkAgentRoleId;
  terms: readonly string[];
  rationale: string;
}> = [
  {
    roleId: "supplier-sourcing-analyst",
    terms: ["supplier", "sourcing", "alibaba", "shein", "manufacturer", "wholesale", "shipping", "moq", "dropship"],
    rationale: "Supplier discovery, qualification, and shipping evidence.",
  },
  {
    roleId: "product-catalog-manager",
    terms: ["product", "catalog", "catalogue", "listing", "sku", "category", "pricing", "margin"],
    rationale: "Product data, catalogue structure, and draft merchandising.",
  },
  {
    roleId: "finance-risk-controller",
    terms: ["finance", "cost", "profit", "margin", "cashflow", "payment", "risk", "reconciliation"],
    rationale: "Read-only financial analysis and risk checks.",
  },
  {
    roleId: "growth-merchandising-strategist",
    terms: ["marketing", "growth", "campaign", "seo", "advertising", "creative", "social", "conversion"],
    rationale: "Growth strategy and marketing/creative briefs.",
  },
  {
    roleId: "orders-fulfillment-coordinator",
    terms: ["order", "fulfillment", "fulfilment", "delivery", "shipment", "tracking", "returns"],
    rationale: "Order-flow and fulfillment process analysis.",
  },
  {
    roleId: "customer-support-specialist",
    terms: ["customer", "support", "complaint", "faq", "response", "refund request"],
    rationale: "Customer-service analysis and response drafts.",
  },
];

const ROLE_SET = new Set<string>(ZEEMARK_AGENT_ROLE_IDS);

/**
 * Deterministic, no-model-cost task routing. It selects one specialist and
 * always adds the Trust & Quality Reviewer. It creates a plan only; it does
 * not execute tasks, contact anyone, or enable disabled agents.
 */
export function createAgentPlan(
  countryCode: AgentCountryCode,
  objective: string,
): AgentPlan {
  if (countryCode !== "LB" && countryCode !== "EG") {
    throw new Error("Unsupported ZEEMARK country");
  }
  if (typeof objective !== "string" || !objective.trim() || objective.length > 2000) {
    throw new Error("Task objective must contain 1 to 2000 characters");
  }

  const normalized = objective.toLocaleLowerCase();
  const match = ROUTES
    .map((route) => ({
      ...route,
      score: route.terms.reduce((score, term) => score + (normalized.includes(term) ? 1 : 0), 0),
    }))
    .filter((route) => ROLE_SET.has(route.roleId))
    .sort((a, b) => b.score - a.score)[0];

  const primaryRoleId = match && match.score > 0
    ? match.roleId
    : "operations-orchestrator";

  const rationale = match && match.score > 0
    ? match.rationale
    : "General project planning and cross-functional coordination.";

  return Object.freeze({
    countryCode,
    objective: objective.trim(),
    primaryRoleId,
    reviewRoleId: "trust-quality-reviewer",
    sequence: Object.freeze(
      primaryRoleId === "trust-quality-reviewer"
        ? ["operations-orchestrator", "trust-quality-reviewer"] as ZeemarkAgentRoleId[]
        : ["operations-orchestrator", primaryRoleId, "trust-quality-reviewer"] as ZeemarkAgentRoleId[],
    ),
    rationale,
  });
}
