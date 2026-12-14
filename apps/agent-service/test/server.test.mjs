import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../src/server.mjs";

let server;
let baseUrl;
let calls;

async function start(env) {
  calls = [];
  server = createServer({
    env,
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
