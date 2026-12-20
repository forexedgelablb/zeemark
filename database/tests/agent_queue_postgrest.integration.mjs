import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "../../queue-code/apps/agent-service/src/server.mjs";
import { runWorkerCycle } from "../../queue-code/apps/agent-worker/src/worker.mjs";
import { SupabaseAgentTaskStore } from "../../queue-code/packages/agent-runtime/src/supabase-task-store.js";

// Standalone disposable test ONLY. Neither a production endpoint nor a model
// provider is used. The pinned queue-code checkout is PR #101's candidate.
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
