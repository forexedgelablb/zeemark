import { afterEach, test } from "node:test";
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
  if (server?.listening) {
    const closing = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
    await closing;
  }
}

afterEach(async () => {
  await stop();
});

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
    ZEEMARK_AGENT_ACCESS_TOKEN: "correct-token-12345678901234567890",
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
    ZEEMARK_AGENT_ACCESS_TOKEN: "correct-token-12345678901234567890",
    OPENAI_API_KEY: "server-key",
    OPENAI_MODEL: "configured-model",
    ZEEMARK_AGENT_COUNTRY: "LB",
  });
  const response = await fetch(`${baseUrl}/v1/research/tasks`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer correct-token-12345678901234567890",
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
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const response = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token-123456789012345678901234" },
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
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  });
  const response = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token-123456789012345678901234" },
    body: JSON.stringify({ objective: "Plan the Lebanon launch" }),
  });
  assert.equal(response.status, 503);
  await stop();
});

test("worker claims and completes a country-scoped task with the matching lease identity", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_WORKER_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token-123456789012345678901234",
    ZEEMARK_AGENT_WORKER_TOKEN: "worker-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const intake = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token-123456789012345678901234" },
    body: JSON.stringify({ objective: "Research supplier shipping options" }),
  });
  const created = await intake.json();
  assert.equal(intake.status, 202);

  const claim = await fetch(`${baseUrl}/v1/worker/tasks/next`, {
    headers: { authorization: "Bearer worker-token-123456789012345678901234", "x-zeemark-worker-id": "worker-lb-01" },
  });
  const claimed = await claim.json();
  assert.equal(claim.status, 200);
  assert.equal(claimed.status, "claimed");
  assert.equal(claimed.task.countryCode, "LB");

  const inProgress = await fetch(`${baseUrl}/v1/agent/tasks/${created.taskId}`, {
    headers: { authorization: "Bearer intake-token-123456789012345678901234" },
  });
  const inProgressBody = await inProgress.json();
  assert.equal(inProgressBody.progressPercent, 50);
  assert.equal(inProgressBody.progressMessage, "Zee is working on this task");

  const complete = await fetch(`${baseUrl}/v1/worker/tasks/${created.taskId}/complete`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer worker-token-123456789012345678901234",
      "x-zeemark-worker-id": "worker-lb-01",
    },
    body: JSON.stringify({ result: { summary: "Evidence gathered" } }),
  });
  assert.equal(complete.status, 200);
  assert.equal((await complete.json()).status, "completed");
  assert.equal((await store.get(created.taskId)).status, "completed");

  const finished = await fetch(`${baseUrl}/v1/agent/tasks/${created.taskId}`, {
    headers: { authorization: "Bearer intake-token-123456789012345678901234" },
  });
  const finishedBody = await finished.json();
  assert.equal(finishedBody.progressPercent, 100);
  assert.equal(finishedBody.progressMessage, "Task complete");
  await stop();
});

test("worker endpoints reject an incorrect token and never cross country queues", async () => {
  const store = new InMemoryAgentTaskStore();
  await store.enqueue({
    taskId: "123e4567-e89b-42d3-a456-426614174000",
    countryCode: "EG",
    roleId: "supplier-sourcing-analyst",
    objective: "Research Egypt shipping",
    deadline: "2026-12-15T12:00:00.000Z",
    evidenceRequirements: [],
    allowedTools: [],
  });
  await start({
    ZEEMARK_AGENT_WORKER_ENABLED: "true",
    ZEEMARK_AGENT_WORKER_TOKEN: "worker-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const denied = await fetch(`${baseUrl}/v1/worker/tasks/next`, {
    headers: { authorization: "Bearer wrong-token", "x-zeemark-worker-id": "worker-lb-01" },
  });
  assert.equal(denied.status, 401);
  const idle = await fetch(`${baseUrl}/v1/worker/tasks/next`, {
    headers: { authorization: "Bearer worker-token-123456789012345678901234", "x-zeemark-worker-id": "worker-lb-01" },
  });
  assert.equal((await idle.json()).status, "idle");
  await stop();
});

test("task owner can inspect status and result through the country-scoped endpoint", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const intake = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer intake-token-123456789012345678901234" },
    body: JSON.stringify({ objective: "Research supplier shipping options" }),
  });
  const created = await intake.json();
  const status = await fetch(`${baseUrl}/v1/agent/tasks/${created.taskId}`, {
    headers: { authorization: "Bearer intake-token-123456789012345678901234" },
  });
  const body = await status.json();
  assert.equal(status.status, 200);
  assert.equal(body.status, "pending");
  assert.equal(body.countryCode, "LB");
  await stop();
});

test("agent task intake enforces a per-client request rate limit", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "intake-token-123456789012345678901234",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  let lastResponse;
  for (let i = 0; i < 21; i += 1) {
    lastResponse = await fetch(`${baseUrl}/v1/agent/tasks`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer intake-token-123456789012345678901234",
      },
      body: JSON.stringify({ objective: "Create a safe project work plan" }),
    });
  }
  assert.equal(lastResponse.status, 429);
  assert.equal(await store.count(), 20);
  await stop();
});

test("agent APIs reject weak bearer secrets", async () => {
  const store = new InMemoryAgentTaskStore();
  await start({
    ZEEMARK_AGENT_QUEUE_ENABLED: "true",
    ZEEMARK_AGENT_ACCESS_TOKEN: "short",
    ZEEMARK_AGENT_COUNTRY: "LB",
  }, store);
  const response = await fetch(`${baseUrl}/v1/agent/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer short" },
    body: JSON.stringify({ objective: "Plan the launch" }),
  });
  assert.equal(response.status, 503);
  await stop();
});
