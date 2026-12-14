import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkerCycle } from "../src/worker.mjs";

const task = {
  taskId: "123e4567-e89b-42d3-a456-426614174000",
  countryCode: "LB",
  roleId: "supplier-sourcing-analyst",
  objective: "Research Lebanon supplier delivery evidence",
  deadline: "2026-12-15T12:00:00.000Z",
  evidenceRequirements: ["Include URLs"],
  allowedTools: [],
};

test("worker executes a claimed task locally and submits its result", async () => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/next")) return new Response(JSON.stringify({ status: "claimed", task }), { status: 200 });
    return new Response(JSON.stringify({ status: "completed", taskId: task.taskId }), { status: 200 });
  };
  const result = await runWorkerCycle({
    cloudUrl: "https://zeemark-agent-lb-pilot.onrender.com",
    workerToken: "worker-secret-12345678901234567890",
    workerId: "worker-lb-01",
    countryCode: "LB",
    model: "local-model",
    probeLocalRouter: async () => {},
    fetcher,
    runLocalTask: async (claimed) => {
      assert.equal(claimed.countryCode, "LB");
      return "Supplier evidence report";
    },
  });
  assert.equal(result.status, "completed");
  assert.equal(calls.length, 2);
  assert.equal(new Headers(calls[0].init.headers).get("authorization"), "Bearer worker-secret-12345678901234567890");
  assert.deepEqual(JSON.parse(calls[1].init.body), { result: { text: "Supplier evidence report" } });
});

test("worker ignores idle queue without invoking local model", async () => {
  let modelCalls = 0;
  const result = await runWorkerCycle({
    cloudUrl: "https://zeemark-agent-lb-pilot.onrender.com",
    workerToken: "worker-secret-12345678901234567890",
    workerId: "worker-lb-01",
    countryCode: "LB",
    model: "local-model",
    probeLocalRouter: async () => {},
    fetcher: async () => new Response(JSON.stringify({ status: "idle" }), { status: 200 }),
    runLocalTask: async () => { modelCalls += 1; return "unexpected"; },
  });
  assert.equal(result.status, "idle");
  assert.equal(modelCalls, 0);
});

test("worker refuses a task from another country and never posts its result", async () => {
  let calls = 0;
  await assert.rejects(runWorkerCycle({
    cloudUrl: "https://zeemark-agent-lb-pilot.onrender.com",
    workerToken: "worker-secret-12345678901234567890",
    workerId: "worker-lb-01",
    countryCode: "LB",
    model: "local-model",
    probeLocalRouter: async () => {},
    fetcher: async () => {
      calls += 1;
      return new Response(JSON.stringify({ status: "claimed", task: { ...task, countryCode: "EG" } }), { status: 200 });
    },
    runLocalTask: async () => "must not run",
  }), /country mismatch/);
  assert.equal(calls, 1);
});

test("worker leaves failed local execution unacknowledged for lease expiry recovery", async () => {
  let calls = 0;
  await assert.rejects(runWorkerCycle({
    cloudUrl: "https://zeemark-agent-lb-pilot.onrender.com",
    workerToken: "worker-secret-12345678901234567890",
    workerId: "worker-lb-01",
    countryCode: "LB",
    model: "local-model",
    probeLocalRouter: async () => {},
    fetcher: async () => {
      calls += 1;
      return new Response(JSON.stringify({ status: "claimed", task }), { status: 200 });
    },
    runLocalTask: async () => { throw new Error("provider secret detail"); },
  }), /local task execution failed/);
  assert.equal(calls, 1);
});

test("worker does not claim cloud tasks when the selected local model is unavailable", async () => {
  let cloudCalls = 0;
  await assert.rejects(runWorkerCycle({
    cloudUrl: "https://zeemark-agent-lb-pilot.onrender.com",
    workerToken: "worker-secret-12345678901234567890",
    workerId: "worker-lb-01",
    countryCode: "LB",
    model: "missing-model",
    probeLocalRouter: async () => { throw new Error("model unavailable"); },
    fetcher: async () => { cloudCalls += 1; return new Response(JSON.stringify({ status: "idle" }), { status: 200 }); },
  }), /local model unavailable/);
  assert.equal(cloudCalls, 0);
});
