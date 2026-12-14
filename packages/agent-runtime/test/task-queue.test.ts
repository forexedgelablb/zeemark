import { describe, expect, it } from "vitest";
import { InMemoryAgentTaskStore } from "../src/task-queue.js";

const task = {
  taskId: "123e4567-e89b-42d3-a456-426614174000",
  countryCode: "LB" as const,
  roleId: "supplier-sourcing-analyst" as const,
  objective: "Research supplier shipping evidence",
  deadline: "2026-12-15T12:00:00.000Z",
  evidenceRequirements: ["Include source URLs"],
  allowedTools: [] as const,
};

describe("in-memory agent task queue contract", () => {
  it("enqueues an immutable pending task and deduplicates by task ID", async () => {
    const store = new InMemoryAgentTaskStore();
    const first = await store.enqueue(task);
    const second = await store.enqueue(task);
    expect(first.status).toBe("pending");
    expect(second.task.taskId).toBe(first.task.taskId);
    expect(await store.count()).toBe(1);
  });

  it("claims tasks only for the matching country and records a lease", async () => {
    const store = new InMemoryAgentTaskStore();
    await store.enqueue(task);
    expect(await store.claimNext("EG", "worker-eg", 60_000)).toBeNull();
    const claimed = await store.claimNext("LB", "worker-lb", 60_000);
    expect(claimed?.status).toBe("claimed");
    expect(claimed?.claimedBy).toBe("worker-lb");
    expect(claimed?.attemptCount).toBe(1);
  });

  it("requires the current lease owner to complete a task", async () => {
    const store = new InMemoryAgentTaskStore();
    await store.enqueue(task);
    await store.claimNext("LB", "worker-lb", 60_000);
    await expect(store.complete(task.taskId, "worker-eg", { summary: "wrong worker" })).rejects.toThrow("lease owner");
    const completed = await store.complete(task.taskId, "worker-lb", { summary: "Evidence collected" });
    expect(completed.status).toBe("completed");
    expect(completed.result).toEqual({ summary: "Evidence collected" });
  });

  it("requeues expired leases and bounds attempts", async () => {
    let now = 1_000;
    const store = new InMemoryAgentTaskStore({ now: () => now, maxAttempts: 2 });
    await store.enqueue(task);
    await store.claimNext("LB", "worker-a", 5_000);
    now = 6_001;
    const reclaimed = await store.claimNext("LB", "worker-b", 5_000);
    expect(reclaimed?.claimedBy).toBe("worker-b");
    expect(reclaimed?.attemptCount).toBe(2);
    now = 11_002;
    expect(await store.claimNext("LB", "worker-c", 5_000)).toBeNull();
    expect((await store.get(task.taskId))?.status).toBe("failed");
  });

  it("rejects unsafe task payloads and cross-country completion", async () => {
    const store = new InMemoryAgentTaskStore();
    await expect(store.enqueue({ ...task, allowedTools: ["shell"] as never })).rejects.toThrow("tools");
    await store.enqueue(task);
    await store.claimNext("LB", "worker-lb", 60_000);
    await expect(store.claimNext("EG", "worker-eg", 60_000)).resolves.toBeNull();
  });
});

it("fails tasks whose deadline has passed without handing them to a worker", async () => {
  let now = Date.parse("2026-12-15T12:00:00.000Z");
  const store = new InMemoryAgentTaskStore({ now: () => now });
  const expiredTask = {
    taskId: "223e4567-e89b-42d3-a456-426614174000",
    countryCode: "LB" as const,
    roleId: "supplier-sourcing-analyst" as const,
    objective: "Research suppliers",
    deadline: "2026-12-15T12:01:00.000Z",
    evidenceRequirements: [],
    allowedTools: [] as const,
  };
  await store.enqueue(expiredTask);
  now += 61_000;
  expect(await store.claimNext("LB", "worker-lb", 60_000)).toBeNull();
  expect((await store.get(expiredTask.taskId))?.status).toBe("failed");
});

it("rejects completion when the task deadline has elapsed", async () => {
  let now = Date.parse("2026-12-15T12:00:00.000Z");
  const store = new InMemoryAgentTaskStore({ now: () => now });
  const activeTask = {
    taskId: "323e4567-e89b-42d3-a456-426614174000",
    countryCode: "LB" as const,
    roleId: "supplier-sourcing-analyst" as const,
    objective: "Research suppliers",
    deadline: "2026-12-15T12:02:00.000Z",
    evidenceRequirements: [],
    allowedTools: [] as const,
  };
  await store.enqueue(activeTask);
  await store.claimNext("LB", "worker-lb", 300_000);
  now += 121_000;
  await expect(store.complete(activeTask.taskId, "worker-lb", { summary: "late" })).rejects.toThrow("deadline");
});
