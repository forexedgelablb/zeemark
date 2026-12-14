import { test } from "node:test";
import assert from "node:assert/strict";
import { SupabaseRpcAgentTaskStore } from "../src/supabase-task-store.mjs";

const row = {
  task_id: "123e4567-e89b-42d3-a456-426614174000",
  country_code: "LB",
  role_id: "supplier-sourcing-analyst",
  objective: "Research suppliers",
  deadline: "2026-12-15T12:00:00.000Z",
  evidence_requirements: ["Include URLs"],
  allowed_tools: [],
  status: "pending",
  claimed_by: null,
  lease_expires_at: null,
  attempt_count: 0,
  result: null,
  error_code: null,
  created_at: "2026-12-14T12:00:00.000Z",
  updated_at: "2026-12-14T12:00:00.000Z",
};

test("Supabase RPC task store sends only server credentials and country-scoped task fields", async () => {
  let captured;
  const store = new SupabaseRpcAgentTaskStore({
    url: "https://dkjjxhpxrpomehizbskj.supabase.co",
    serviceRoleKey: "server-secret",
    fetcher: async (url, init) => {
      captured = { url: String(url), init };
      return new Response(JSON.stringify(row), { status: 200 });
    },
  });
  const result = await store.enqueue({
    taskId: row.task_id,
    countryCode: "LB",
    roleId: row.role_id,
    objective: row.objective,
    deadline: row.deadline,
    evidenceRequirements: row.evidence_requirements,
    allowedTools: [],
  });
  assert.equal(captured.url, "https://dkjjxhpxrpomehizbskj.supabase.co/rest/v1/rpc/zeemark_agent_task_enqueue");
  assert.equal(new Headers(captured.init.headers).get("authorization"), "Bearer server-secret");
  assert.equal(result.task.countryCode, "LB");
  assert.deepEqual(result.task.allowedTools, []);
});

test("Supabase RPC task store rejects non-Supabase endpoints", () => {
  assert.throws(() => new SupabaseRpcAgentTaskStore({
    url: "https://attacker.example",
    serviceRoleKey: "server-secret",
  }), /trusted HTTPS project URL/);
});

test("Supabase RPC errors do not expose provider response bodies", async () => {
  const store = new SupabaseRpcAgentTaskStore({
    url: "https://dkjjxhpxrpomehizbskj.supabase.co",
    serviceRoleKey: "server-secret",
    fetcher: async () => new Response("secret database detail", { status: 500 }),
  });
  await assert.rejects(store.claimNext("LB", "worker-lb", 60_000), /RPC failed/);
});
