import { test } from "node:test";
import assert from "node:assert/strict";
import { SupabaseAgentTaskStore } from "@zeemarkt/agent-runtime";

// Mock only the RPC signatures declared by migration 0026. No network calls.
test("Supabase task store uses the private queue migration's public RPC contract", async () => {
  const task = {
    taskId: "123e4567-e89b-42d3-a456-426614174002",
    countryCode: "LB",
    roleId: "supplier-sourcing-analyst",
    objective: "Synthetic draft preparation",
    deadline: "2027-01-01T00:00:00.000Z",
    evidenceRequirements: ["Label assumptions"],
    allowedTools: [],
  };
  const workerId = "worker-lb-test";
  const row = {
    task_id: task.taskId, country_code: task.countryCode, role_id: task.roleId,
    objective: task.objective, deadline: task.deadline,
    evidence_requirements: task.evidenceRequirements, allowed_tools: [],
    status: "pending", created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-18T00:00:00Z", attempt_count: 0,
    claimed_by: null, lease_expires_at: null, result: null,
  };
  const calls = [];
  const fetcher = async (url, init) => {
    const path = new URL(url).pathname;
    const payload = JSON.parse(init.body);
    assert.equal(init.method, "POST");
    calls.push(path);
    switch (path) {
      case "/rest/v1/rpc/zeemark_agent_task_enqueue":
        assert.deepEqual(payload, {
          p_task_id: task.taskId, p_country_code: task.countryCode,
          p_role_id: task.roleId, p_objective: task.objective, p_deadline: task.deadline,
          p_evidence_requirements: task.evidenceRequirements, p_allowed_tools: [],
        });
        break;
      case "/rest/v1/rpc/zeemark_agent_task_claim":
        assert.deepEqual(payload, { p_country_code: "LB", p_worker_id: workerId, p_lease_seconds: 60 });
        Object.assign(row, { status: "claimed", attempt_count: 1, claimed_by: workerId, lease_expires_at: "2026-12-18T00:01:00Z" });
        break;
      case "/rest/v1/rpc/zeemark_agent_task_get":
        if (payload.p_task_id !== task.taskId) return Response.json(null);
        assert.deepEqual(payload, { p_task_id: task.taskId });
        break;
      case "/rest/v1/rpc/zeemark_agent_task_complete":
        assert.deepEqual(payload, { p_task_id: task.taskId, p_worker_id: workerId, p_result: { text: "Draft only" } });
        Object.assign(row, { status: "completed", claimed_by: null, lease_expires_at: null, result: payload.p_result, updated_at: "2026-12-18T00:00:30Z" });
        break;
      default:
        throw new Error(`Unexpected RPC path: ${path}`);
    }
    return Response.json(row);
  };
  const store = new SupabaseAgentTaskStore({ url: "https://example.supabase.co", serviceRoleKey: "synthetic-test-key-long-enough", fetcher });
  assert.equal((await store.enqueue(task)).status, "pending");
  assert.equal((await store.claimNext("LB", workerId, 60_000)).status, "claimed");
  assert.equal((await store.get(task.taskId)).countryCode, "LB");
  const completed = await store.complete(task.taskId, workerId, { text: "Draft only" });
  assert.equal(completed.status, "completed");
  assert.equal(completed.completedAt, "2026-12-18T00:00:30Z");
  assert.equal(await store.get("00000000-0000-0000-0000-000000000000"), null);
  await assert.rejects(store.claimNext("LB", workerId, 1_000), /Invalid worker lease/);
  assert.equal(calls.length, 5);
});

const leaseTestId = "10000000-0000-4000-8000-000000000001";
const leaseConflict = { code: "40001", message: "task lease conflict", details: null, hint: null };
function create(error, status = 500) {
  return new SupabaseAgentTaskStore({ url: "http://127.0.0.1:3100", serviceRoleKey: "synthetic-test-key-long-enough",
    fetcher: async () => new Response(JSON.stringify(error), { status }),
  });
}
test("identifies only the explicit RPC lease conflict", async () => {
  await assert.rejects(create(leaseConflict).complete(leaseTestId, "wrong-worker", { text: "synthetic" }), /lease owner/);
});
test("does not misclassify unrelated errors or expose their raw messages", async () => {
  const store = create({ code: "40001", message: "unrelated synthetic database detail" });
  await assert.rejects(store.complete(leaseTestId, "wrong-worker", { text: "synthetic" }), { message: "Supabase agent queue request failed with HTTP 500" });
});

test("maps the non-retryable PT409 response to the same lease conflict", async () => {
  await assert.rejects(create({ code: "PT409", message: "task lease conflict" }, 409).complete(leaseTestId, "wrong-worker", { text: "synthetic" }), /lease owner/);
});
test("does not accept a PT409 code with the wrong HTTP status", async () => {
  await assert.rejects(create({ code: "PT409", message: "task lease conflict" }).complete(leaseTestId, "wrong-worker", { text: "synthetic" }), { message: "Supabase agent queue request failed with HTTP 500" });
});
