import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "../../apps/agent-service/src/server.mjs";
import { runWorkerCycle } from "../../apps/agent-worker/src/worker.mjs";
import { SupabaseAgentTaskStore } from "../../packages/agent-runtime/src/supabase-task-store.js";

// Standalone disposable test ONLY. Neither a production endpoint nor a model
// provider is used. The checked-out combined candidate provides the service and worker code.
const origin = "http://127.0.0.1:3100";
const secret = process.env.POSTGREST_TEST_JWT_SECRET;
assert.ok(secret?.startsWith("zeemark-disposable-test-") && secret.length >= 32);
function jwt(role) {
  const head = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ role, exp: Math.floor(Date.now() / 1000) + 300 })).toString("base64url");
  return head + "." + body + "." + createHmac("sha256", secret).update(head + "." + body).digest("base64url");
}
const store = new SupabaseAgentTaskStore({
  url: origin,
  serviceRoleKey: jwt("service_role"),
  // Supabase's gateway adds /rest/v1; bare PostgREST serves /rpc.
  // Rewrite only that prefix, then make a real loopback HTTP request.
  fetcher: (url, init) => {
    const target = new URL(url);
    assert.equal(target.origin, origin);
    assert.ok(target.pathname.startsWith("/rest/v1/rpc/"));
    return fetch(origin + target.pathname.slice("/rest/v1".length), { ...init, signal: AbortSignal.timeout(10_000) });
  },
});
const servers = {};
const intakeToken = "synthetic-intake-token-for-disposable-ci";
const workerToken = "synthetic-worker-token-for-disposable-ci";
const workerId = "synthetic-worker-shared";
const objective = "Prepare synthetic catalogue draft without external actions";
before(async () => {
  for (const country of ["LB", "EG"]) {
    const server = createServer({
      env: { ZEEMARK_AGENT_COUNTRY: country,
        ZEEMARK_AGENT_QUEUE_ENABLED: "true", ZEEMARK_AGENT_WORKER_ENABLED: "true",
        ZEEMARK_AGENT_ACCESS_TOKEN: intakeToken, ZEEMARK_AGENT_WORKER_TOKEN: workerToken },
      taskStore: store,
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    servers[country] = { server, origin: "http://127.0.0.1:" + server.address().port };
  }
});
after(async () => {
  for (const { server } of Object.values(servers)) {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
});
async function request(country, path, { body, worker, id = workerId } = {}) {
  return fetch(servers[country].origin + path, {
    signal: AbortSignal.timeout(10_000),
    method: body ? "POST" : "GET",
    headers: { authorization: "Bearer " + (worker ? workerToken : intakeToken),
      ...(worker ? { "x-zeemark-worker-id": id } : {}),
      ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
async function enqueue(country) {
  const response = await request(country, "/v1/agent/tasks", { body: { objective, countryCode: country === "LB" ? "EG" : "LB" } });
  assert.equal(response.status, 202);
  const task = await response.json();
  assert.equal(task.countryCode, country);
  assert.equal(task.status, "pending");
  return task.taskId;
}
async function cycle(country) {
  return runWorkerCycle({
    cloudUrl: servers[country].origin, allowLocal: true, workerToken, workerId, countryCode: country,
    fetcher: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) }),
    runLocalTask: async task => {
      assert.equal(task.countryCode, country);
      assert.deepEqual(task.allowedTools, []);
      assert.equal(task.objective, objective);
      return "Synthetic " + country + " draft; no external facts verified.";
    },
  });
}

test("real PostgREST, durable adapter, service, and worker complete and persist isolated LB and EG tasks", async () => {
  const lb = await enqueue("LB");
  const eg = await enqueue("EG");
  assert.equal((await request("LB", "/v1/agent/tasks/" + eg)).status, 404);
  assert.deepEqual(await cycle("LB"), { status: "completed", taskId: lb });
  assert.deepEqual(await cycle("LB"), { status: "idle" });
  assert.deepEqual(await cycle("EG"), { status: "completed", taskId: eg });
  for (const [country, id] of [["LB", lb], ["EG", eg]]) {
    const response = await request(country, "/v1/agent/tasks/" + id);
    assert.equal(response.status, 200);
    const task = await response.json();
    assert.equal(task.status, "completed");
    assert.equal(task.countryCode, country);
    assert.deepEqual(task.result, { text: "Synthetic " + country + " draft; no external facts verified." });
    assert.equal((await store.get(id)).attemptCount, 1);
  }
  assert.equal(await store.get(randomUUID()), null);
});
test("wrong-country completion and wrong lease owner do not change a claimed task", async () => {
  const id = await enqueue("EG");
  const claim = await request("EG", "/v1/worker/tasks/next", { worker: true });
  assert.equal(claim.status, 200);
  assert.equal((await claim.json()).task.taskId, id);
  const path = "/v1/worker/tasks/" + id + "/complete";
  const body = { result: { text: "Synthetic authorized completion" } };
  assert.equal((await request("LB", path, { worker: true, body })).status, 404);
  assert.equal((await request("EG", path, { worker: true, id: "wrong-worker", body })).status, 409);
  assert.equal((await store.get(id)).status, "claimed");
  assert.equal((await request("EG", path, { worker: true, body })).status, 200);
  assert.equal((await store.get(id)).status, "completed");
});
test("non-service JWTs cannot call the protected queue RPC", async () => {
  for (const role of ["anon", "authenticated"]) {
    const response = await fetch(origin + "/rpc/zeemark_agent_task_get", {
      signal: AbortSignal.timeout(10_000),
      method: "POST", headers: { authorization: "Bearer " + jwt(role), "content-type": "application/json" },
      body: JSON.stringify({ p_task_id: randomUUID() }),
    });
    assert.ok([401, 403, 404].includes(response.status), "RPC must deny " + role + "; status " + response.status);
  }
});

async function orderRpc(name, body, role = "service_role") {
  const response = await fetch(origin + "/rpc/" + name, {
    signal: AbortSignal.timeout(10_000),
    method: "POST",
    headers: { authorization: "Bearer " + jwt(role), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, value: await response.json() };
}

test("same combined database: real HTTP one-piece guest order, staff authorization, audited fulfilment and idempotent replay", async () => {
  const guest = {
    p_country_code: "LB",
    p_customer_name: "Synthetic HTTP customer",
    p_customer_email: "http-fixture@example.com",
    p_customer_phone: "+961000000",
    p_shipping_address: { line1: "Fixture Street", city: "Beirut" },
    p_idempotency_key: "http-order-" + randomUUID(),
    p_lines: [{ productId: "30000000-0000-4000-8000-000000000002", quantity: 1 }],
  };
  for (const role of ["anon", "authenticated"]) {
    const denied = await orderRpc("create_guest_order_request", guest, role);
    assert.ok([401, 403, 404].includes(denied.status), "Guest RPC must be server-only");
  }
  const wrongCountry = await orderRpc("create_guest_order_request", { ...guest, p_country_code: "EG" });
  assert.equal(wrongCountry.status, 400);
  assert.match(wrongCountry.value.message, /Marketplace country does not match this database/);
  const created = await orderRpc("create_guest_order_request", guest);
  assert.equal(created.status, 200);
  assert.equal(created.value.status, "awaiting_supplier_confirmation");
  assert.equal(created.value.total_minor, 150);
  assert.ok(created.value.id);
  const actor = "20000000-0000-4000-8000-000000000001";
  const manager = "20000000-0000-4000-8000-000000000002";
  const update = {
    p_country_code: "LB", p_order_id: created.value.id, p_actor_id: actor,
    p_new_status: "accepted", p_note: "Synthetic HTTP review",
  };
  for (const role of ["anon", "authenticated"]) {
    const denied = await orderRpc("record_staff_order_status", update, role);
    assert.ok([401, 403, 404].includes(denied.status), "Staff RPC must be server-only");
  }
  for (const unauthorized of ["20000000-0000-4000-8000-000000000003", "20000000-0000-4000-8000-000000000004"]) {
    const denied = await orderRpc("record_staff_order_status", { ...update, p_actor_id: unauthorized });
    assert.equal(denied.status, 403);
    assert.equal(denied.value.code, "42501");
  }
  const invalidTransition = await orderRpc("record_staff_order_status", { ...update, p_new_status: "fulfilled" });
  assert.equal(invalidTransition.status, 400);
  assert.equal(invalidTransition.value.message, "Order status transition is not allowed");
  for (const [next, id] of [["partially_accepted", manager], ["accepted", actor], ["fulfilling", manager], ["fulfilled", manager]]) {
    const moved = await orderRpc("record_staff_order_status", { ...update, p_new_status: next, p_actor_id: id });
    assert.equal(moved.status, 200);
    assert.equal(moved.value.new_status, next);
    assert.equal(moved.value.order_id, created.value.id);
  }
  const replay = await orderRpc("create_guest_order_request", guest);
  assert.equal(replay.status, 200);
  assert.equal(replay.value.id, created.value.id);
  assert.equal(replay.value.order_reference, created.value.order_reference);
  assert.equal(replay.value.status, "fulfilled");
  assert.equal(replay.value.total_minor, 150);
  const conflict = await orderRpc("create_guest_order_request", { ...guest, p_customer_email: "different@example.com" });
  assert.equal(conflict.status, 400);
  assert.equal(conflict.value.code, "22023");
  assert.equal(conflict.value.message, "Request key already used for a different order request");
});
