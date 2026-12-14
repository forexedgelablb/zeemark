import { describe, expect, it } from "vitest";
import { getZeemarkAgentRegistry } from "../src/registry.js";

describe("ZEEMARK agent registry", () => {
  it("registers the eight existing specialist roles without enabling execution", () => {
    const registry = getZeemarkAgentRegistry("LB");
    expect(registry).toHaveLength(8);
    expect(new Set(registry.map((agent) => agent.id)).size).toBe(8);
    expect(registry.every((agent) => agent.enabled === false)).toBe(true);
    expect(registry.every((agent) => agent.countryCode === "LB")).toBe(true);
  });

  it("keeps Egypt context separate from Lebanon", () => {
    const registry = getZeemarkAgentRegistry("EG");
    expect(registry.every((agent) => agent.countryCode === "EG")).toBe(true);
    expect(getZeemarkAgentRegistry("LB").every((agent) => agent.countryCode === "LB")).toBe(true);
  });

  it("rejects unsupported country contexts", () => {
    expect(() => getZeemarkAgentRegistry("US" as "LB")).toThrow("Unsupported ZEEMARK country");
  });

  it("points only to the existing role instruction files", () => {
    const paths = getZeemarkAgentRegistry("LB").map((agent) => agent.instructionFile);
    expect(paths.every((path) => path.startsWith("agents/zeemark/"))).toBe(true);
    expect(new Set(paths).size).toBe(8);
  });
});
