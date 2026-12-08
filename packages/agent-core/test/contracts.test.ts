import { describe, expect, it } from "vitest";
import {
  validateAgentAuditEvent,
  validateAgentTask,
  validateAgentTaskResult,
  type AgentAuditEvent,
  type AgentTask,
  type AgentTaskResult,
} from "../src/index";

const task: AgentTask = {
  taskId: "task-001",
  countryCode: "LB",
  requestedBy: "staff-operator-1",
  role: "supplier-sourcing-analyst",
  objective: "Compare the supplier evidence already collected for stainless-steel accessories.",
  requestedScopes: ["supplier.research.read"],
  status: "queued",
  createdAt: "2026-12-09T08:00:00.000Z",
};

const result: AgentTaskResult = {
  taskId: "task-001",
  countryCode: "LB",
  status: "completed",
  summary: "One candidate has incomplete shipping evidence and remains unverified.",
  findings: [
    {
      findingId: "finding-001",
      title: "Lebanon shipping is not confirmed",
      detail: "The available supplier record does not contain a verified Lebanon shipping commitment.",
      evidenceStatus: "unverified",
      sourceIds: [],
    },
  ],
  sources: [],
  assumptions: [],
  warnings: ["Do not treat marketplace shipping estimates as a confirmed delivery quote."],
  generatedAt: "2026-12-09T08:05:00.000Z",
};

describe("agent task contracts", () => {
  it("accepts a valid queued task with a supported country, role, and read-only scope", () => {
    expect(validateAgentTask(task)).toEqual([]);
  });

  it("rejects unsupported countries and unsupported or mutation scopes", () => {
    expect(
      validateAgentTask({
        ...task,
        countryCode: "AE",
      } as unknown as AgentTask),
    ).toContain("unsupported_country");

    expect(
      validateAgentTask({
        ...task,
        requestedScopes: ["supplier.approve"],
      } as unknown as AgentTask),
    ).toContain("unsupported_scope");
  });
});

describe("agent result contracts", () => {
  it("accepts an evidence-labelled result linked to its originating task", () => {
    expect(validateAgentTaskResult(result, task)).toEqual([]);
  });

  it("rejects results that attempt to cross task or country boundaries", () => {
    expect(
      validateAgentTaskResult({ ...result, taskId: "another-task" }, task),
    ).toContain("task_mismatch");

    expect(
      validateAgentTaskResult({ ...result, countryCode: "EG" }, task),
    ).toContain("country_mismatch");
  });

  it("requires every verified finding to cite at least one supplied source", () => {
    expect(
      validateAgentTaskResult(
        {
          ...result,
          findings: [
            {
              findingId: "finding-verified",
              title: "Supplier supports dropshipping",
              detail: "Dropshipping is confirmed.",
              evidenceStatus: "verified",
              sourceIds: [],
            },
          ],
        },
        task,
      ),
    ).toContain("verified_finding_missing_source");
  });

  it("rejects insecure or invalid source URLs", () => {
    expect(
      validateAgentTaskResult(
        {
          ...result,
          sources: [
            {
              sourceId: "source-001",
              title: "Supplier listing",
              url: "javascript:alert(1)",
              observedAt: "2026-12-09T08:00:00.000Z",
            },
          ],
        },
        task,
      ),
    ).toContain("invalid_source_url");
  });
});

describe("agent audit events", () => {
  it("accepts a country-bound tool invocation event", () => {
    const event: AgentAuditEvent = {
      eventId: "event-001",
      taskId: "task-001",
      actorId: "staff-operator-1",
      countryCode: "LB",
      eventType: "tool.invoked",
      scope: "supplier.research.read",
      occurredAt: "2026-12-09T08:01:00.000Z",
    };

    expect(validateAgentAuditEvent(event)).toEqual([]);
  });

  it("rejects unsupported country and mutation scope audit events", () => {
    expect(
      validateAgentAuditEvent({
        eventId: "event-002",
        taskId: "task-001",
        actorId: "staff-operator-1",
        countryCode: "EGY",
        eventType: "tool.invoked",
        scope: "supplier.approve",
        occurredAt: "2026-12-09T08:01:00.000Z",
      } as unknown as AgentAuditEvent),
    ).toContain("unsupported_country");

    expect(
      validateAgentAuditEvent({
        eventId: "event-003",
        taskId: "task-001",
        actorId: "staff-operator-1",
        countryCode: "LB",
        eventType: "tool.invoked",
        scope: "payment.refund",
        occurredAt: "2026-12-09T08:01:00.000Z",
      } as unknown as AgentAuditEvent),
    ).toContain("unsupported_scope");
  });
});
