import { describe, expect, it, vi } from "vitest";
import { SupabaseAgentTaskStore } from "../src/supabase-task-store.js";

const task = {
  taskId: "123e4567-e89b-42d3-a456-426614174000",
  countryCode: "LB",
  roleId: "supplier-sourcing-analyst",
  objective: "Prepare a supplier qualification checklist",
  deadline: "2027-01-01T00:00:00.000Z",
  evidenceRequirements: ["Label assumptions"],
  allowedTools: [],
};

function row(overrides = {}) {
  return {
    task_id: task.taskId,
    country_code: "LB",
    role_id: task.roleId,
    objective: task.objective,
    deadline: task.deadline,
    evidence_requirements: task.evidenceRequirements,
    allowed_tools: [],
    status: "pending",
    created_at: "2026-12-16T00:00:00.000Z",
    attempt_count: 0,
    claimed_by: null,
    lease_expires_at: null,
    result: null,
    ...overrides,
  };
}

describe("SupabaseAgentTaskStore", () => {
  it("enqueues a country-bound task through the restricted RPC", async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://project.supabase.co/rest/v1/rpc/zeemark_agent_task_enqueue");
      expect(init.method).toBe("POST");
      expect((init.headers as Record<string, string>).apikey).toBe("service-role-secret-that-is-long-enough");
      expect(JSON.parse(String(init.body))).toEqual({
        p_task_id: task.taskId,
        p_country_code: task.countryCode,
        p_role_id: task.roleId,
        p_objective: task.objective,
        p_deadline: task.deadline,
        p_evidence_requirements: task.evidenceRequirements,
        p_allowed_tools: task.allowedTools,
      });
      return new Response(JSON.stringify(row()), { status: 200 });
    });
    const store = new SupabaseAgentTaskStore({
      url: "https://project.supabase.co",
      serviceRoleKey: "service-role-secret-that-is-long-enough",
      fetcher,
    });
    const result = await store.enqueue(task);
    expect(result.taskId).toBe(task.taskId);
    expect(result.countryCode).toBe("LB");
    expect(result.status).toBe("pending");
  });

  it("claims only the requested country and maps the lease response", async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://project.supabase.co/rest/v1/rpc/zeemark_agent_task_claim");
      expect(JSON.parse(String(init.body))).toEqual({
        p_country_code: "EG",
        p_worker_id: "worker-eg-01",
        p_lease_seconds: 60,
      });
      return new Response(JSON.stringify([row({ country_code: "EG", status: "claimed", claimed_by: "worker-eg-01", attempt_count: 1 })]), { status: 200 });
    });
    const store = new SupabaseAgentTaskStore({ url: "https://project.supabase.co", serviceRoleKey: "service-role-secret-that-is-long-enough", fetcher });
    const result = await store.claimNext("EG", "worker-eg-01", 60_000);
    expect(result?.countryCode).toBe("EG");
    expect(result?.claimedBy).toBe("worker-eg-01");
    expect(result?.attemptCount).toBe(1);
  });

  it("completes a task with the lease owner and result", async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://project.supabase.co/rest/v1/rpc/zeemark_agent_task_complete");
      expect(JSON.parse(String(init.body))).toEqual({
        p_task_id: task.taskId,
        p_worker_id: "worker-lb-01",
        p_result: { text: "Draft prepared" },
      });
      return new Response(JSON.stringify(row({ status: "completed", result: { text: "Draft prepared" } })), { status: 200 });
    });
    const store = new SupabaseAgentTaskStore({ url: "https://project.supabase.co", serviceRoleKey: "service-role-secret-that-is-long-enough", fetcher });
    const result = await store.complete(task.taskId, "worker-lb-01", { text: "Draft prepared" });
    expect(result.status).toBe("completed");
    expect(result.result).toEqual({ text: "Draft prepared" });
  });

  it("returns null for an unknown task", async () => {
    const store = new SupabaseAgentTaskStore({
      url: "https://project.supabase.co",
      serviceRoleKey: "service-role-secret-that-is-long-enough",
      fetcher: async (url: string, init: RequestInit) => {
        expect(url).toBe("https://project.supabase.co/rest/v1/rpc/zeemark_agent_task_get");
        expect(init.method).toBe("POST");
        expect(JSON.parse(String(init.body))).toEqual({ p_task_id: task.taskId });
        return new Response("null", { status: 200 });
      },
    });
    await expect(store.get(task.taskId)).resolves.toBeNull();
  });

  it("rejects non-HTTPS remote database URLs", () => {
    expect(() => new SupabaseAgentTaskStore({
      url: "http://example.com",
      serviceRoleKey: "service-role-secret-that-is-long-enough",
    })).toThrow("HTTPS");
  });
});
