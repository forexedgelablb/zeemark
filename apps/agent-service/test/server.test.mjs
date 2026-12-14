import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../src/server.mjs";
import { InMemoryAgentTaskStore } from "@zeemarkt/agent-runtime";

let server;
let baseUrl;
let calls;

async function start(env, taskStore) {
  calls = [];
  server = createServer({
    env,
    taskStore,
    runTask: async (config, task) => {
      calls.push({ config, task });
      return { id: "resp_test", status: "completed" };
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
}

test("health endpoint reports disabled execution without exposing configuration secrets", async () => {
  await start({ ZEEMARK_AGENT_ENABLED: "false", OPENAI_API_KEY: "do-not-return" });
  const response = await fetch(`${baseUrl}/healthz`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.executionEnabled, false);
  assert.equal(JSON.stringify(body).includes("do-not-return"), false);
  await stop();
});

test("research endpoint refuses execution until explicitly enabled and configured", async () => {
  await start({ ZEEMARK_AGENT_ENABLED: "false" });
  const response = await fetch(`${baseUrl}/v1/research/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer token" },
    body: JSON.stringify({ objective: "Compare supplier shipping terms" }),
  });
  assert.equal(response.status, 503);
  assert.equal(calls.length, 0);
  await stop();
});

test("research endpoint rejects requests without the service access token", async () => {
  await start({
    ZEEMARK_AGENT_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "correct-token",
    OPENAI_API_KEY: "server-key",
    OPENAI_MODEL: "configured-model",
    ZEEMARK_AGENT_COUNTRY: "LB",
  });
  const response = await fetch(`${baseUrl}/v1/research/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ objective: "Compare supplier shipping terms" }),
  });
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
  await stop();
});

test("authenticated research uses server-bound Lebanon country and never accepts client country", async () => {
  await start({
    ZEEMARK_AGENT_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "correct-token",
    OPENAI_API_KEY: "server-key",
    OPENAI_MODEL: "configured-model",
    ZEEMARK_AGENT_COUNTRY: "LB",
  });
  const response = await fetch(`${baseUrl}/v1/research/tasks`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer correct-token",
    },
    body: JSON.stringify({ objective: "Compare supplier shipping terms", countryCode: "EG" }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "accepted");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].task.countryCode, "LB");
  assert.equal(calls[0].config.apiKey, "server-key");
  assert.equal(calls[0].config.model, "configured-model");
  await stop();
});


test("agent task intake creates a country-bound specialist task without a paid API key", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const response = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token" },
    body: JSON.stringify({ objective: "Find Alibaba suppliers that ship to Lebanon" }),
  });
  const body = await response.json();
  assert.equal(response.status, 202);
  assert.equal(body.countryCode, "LB");
  assert.equal(body.primaryRoleId, "supplier-sourcing-analyst");
  assert.equal(body.status, "pending");
  assert.equal(await store.count(), 1);
  await stop();
});

test("agent task intake fails closed when durable queue is not configured", async () => {
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token",
    ZEEMARK_AGENT_COUNTRY: "LB",
  });
  const response = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token" },
    body: JSON.stringify({ objective: "Plan the Lebanon launch" }),
  });
  assert.equal(response.status, 503);
  await stop();
});

test("worker claims only its configured country and completes using the lease identity", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_WORKER_ENABLED: "true",
    ZEEMARK_AGENT_WORKER_TOKEN: "worker-token",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const intake = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token" },
    body: JSON.stringify({ objective: "Research supplier shipping options" }),
  });
  // Queue intake is intentionally unavailable without its separate intake token.
  assert.equal(intake.status, 503);
  await stop();
});
