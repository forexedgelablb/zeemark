import { describe, expect, it } from "vitest";
import { validateWorkerTaskEnvelope } from "../src/worker-protocol.js";

const validTask = {
  taskId: "123e4567-e89b-42d3-a456-426614174000",
  countryCode: "LB",
  roleId: "supplier-sourcing-analyst",
  objective: "Research public supplier shipping terms",
  deadline: "2026-12-15T12:00:00.000Z",
  evidenceRequirements: ["Include source URLs and observed dates"],
  allowedTools: [],
};

describe("9Router worker task envelope", () => {
  it("accepts and normalizes a valid country-scoped text-only task", () => {
    const task = validateWorkerTaskEnvelope({ ...validTask, objective: "  Research suppliers  " });
    expect(task.objective).toBe("Research suppliers");
    expect(task.countryCode).toBe("LB");
    expect(task.roleId).toBe("supplier-sourcing-analyst");
    expect(task.allowedTools).toEqual([]);
    expect(Object.isFrozen(task)).toBe(true);
    expect(Object.isFrozen(task.evidenceRequirements)).toBe(true);
  });

  it("supports Egypt as a separate country context", () => {
    expect(validateWorkerTaskEnvelope({ ...validTask, countryCode: "EG" }).countryCode).toBe("EG");
  });

  it("rejects unsupported countries and unregistered roles", () => {
    expect(() => validateWorkerTaskEnvelope({ ...validTask, countryCode: "US" })).toThrow("Unsupported ZEEMARK country");
    expect(() => validateWorkerTaskEnvelope({ ...validTask, roleId: "shell-operator" })).toThrow("Unknown ZEEMARK agent role");
  });

  it("rejects malformed task IDs, empty objectives, and invalid deadlines", () => {
    expect(() => validateWorkerTaskEnvelope({ ...validTask, taskId: "task-1" })).toThrow("UUIDv4");
    expect(() => validateWorkerTaskEnvelope({ ...validTask, objective: " " })).toThrow("Invalid worker task objective");
    expect(() => validateWorkerTaskEnvelope({ ...validTask, deadline: "tomorrow" })).toThrow("ISO timestamp");
  });

  it("rejects oversized evidence requirements and any requested tools", () => {
    expect(() => validateWorkerTaskEnvelope({ ...validTask, evidenceRequirements: ["x".repeat(501)] })).toThrow("evidence requirements");
    expect(() => validateWorkerTaskEnvelope({ ...validTask, allowedTools: ["web_search"] })).toThrow("must not request tools");
  });

  it("rejects unknown payload types", () => {
    expect(() => validateWorkerTaskEnvelope(null)).toThrow("must be an object");
  });
});
