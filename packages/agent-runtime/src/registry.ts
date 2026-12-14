import type { AgentCountryCode } from "./index.js";

export interface ZeemarkAgentRegistration {
  readonly id: string;
  readonly name: string;
  readonly instructionFile: string;
  readonly countryCode: AgentCountryCode;
  readonly enabled: false;
}

const EXISTING_ROLES = [
  {
    id: "operations-orchestrator",
    name: "Operations Orchestrator",
    instructionFile: "agents/zeemark/operations-orchestrator.md",
  },
  {
    id: "product-catalog-manager",
    name: "Product & Catalog Manager",
    instructionFile: "agents/zeemark/product-catalog-manager.md",
  },
  {
    id: "supplier-sourcing-analyst",
    name: "Supplier Sourcing Analyst",
    instructionFile: "agents/zeemark/supplier-sourcing-analyst.md",
  },
  {
    id: "orders-fulfillment-coordinator",
    name: "Orders & Fulfillment Coordinator",
    instructionFile: "agents/zeemark/orders-fulfillment-coordinator.md",
  },
  {
    id: "customer-support-specialist",
    name: "Customer Support Specialist",
    instructionFile: "agents/zeemark/customer-support-specialist.md",
  },
  {
    id: "finance-risk-controller",
    name: "Finance & Risk Controller",
    instructionFile: "agents/zeemark/finance-risk-controller.md",
  },
  {
    id: "growth-merchandising-strategist",
    name: "Growth & Merchandising Strategist",
    instructionFile: "agents/zeemark/growth-merchandising-strategist.md",
  },
  {
    id: "trust-quality-reviewer",
    name: "Trust & Quality Reviewer",
    instructionFile: "agents/zeemark/trust-quality-reviewer.md",
  },
] as const;

/**
 * Returns the existing ZEEMARK role definitions as a country-scoped registry.
 * This is discovery metadata only: every role remains disabled until the
 * authenticated task queue, audit persistence, policy gates, and budget
 * controls are implemented and explicitly enabled.
 */
export function getZeemarkAgentRegistry(
  countryCode: AgentCountryCode,
): readonly ZeemarkAgentRegistration[] {
  if (countryCode !== "LB" && countryCode !== "EG") {
    throw new Error("Unsupported ZEEMARK country");
  }

  return EXISTING_ROLES.map((role) => ({
    ...role,
    countryCode,
    enabled: false as const,
  }));
}
