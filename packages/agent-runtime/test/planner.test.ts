import { describe, expect, it } from "vitest";
import { createAgentPlan } from "../src/planner.js";

describe("ZEEMARK deterministic agent planner", () => {
  it("routes supplier research to sourcing and then quality review", () => {
    const plan = createAgentPlan("LB", "Find Alibaba suppliers that ship to Lebanon and compare MOQ");
    expect(plan.primaryRoleId).toBe("supplier-sourcing-analyst");
    expect(plan.reviewRoleId).toBe("trust-quality-reviewer");
    expect(plan.sequence).toEqual([
      "operations-orchestrator",
      "supplier-sourcing-analyst",
      "trust-quality-reviewer",
    ]);
  });

  it("routes catalogue, finance, marketing, orders, and customer work", () => {
    expect(createAgentPlan("LB", "Build the product catalogue and SKU structure").primaryRoleId).toBe("product-catalog-manager");
    expect(createAgentPlan("LB", "Calculate profit margin and payment risk").primaryRoleId).toBe("finance-risk-controller");
    expect(createAgentPlan("LB", "Prepare a marketing campaign and SEO plan").primaryRoleId).toBe("growth-merchandising-strategist");
    expect(createAgentPlan("LB", "Review delivery tracking and returns").primaryRoleId).toBe("orders-fulfillment-coordinator");
    expect(createAgentPlan("LB", "Draft customer support FAQ responses").primaryRoleId).toBe("customer-support-specialist");
  });

  it("keeps country context and never marks a plan as execution", () => {
    const plan = createAgentPlan("EG", "General launch plan");
    expect(plan.countryCode).toBe("EG");
    expect(plan.primaryRoleId).toBe("operations-orchestrator");
    expect("execute" in plan).toBe(false);
  });

  it("rejects unsupported countries and invalid objectives", () => {
    expect(() => createAgentPlan("US" as "LB", "Plan")).toThrow("Unsupported ZEEMARK country");
    expect(() => createAgentPlan("LB", " ")).toThrow("Task objective");
    expect(() => createAgentPlan("LB", "x".repeat(2001))).toThrow("Task objective");
  });
});
