import { describe, expect, it } from "node:test";
import assert from "node:assert/strict";
import { validateConfig, runWorkerCycle } from "../src/worker.mjs";

const base = {
  workerToken: "a-secure-test-token-that-is-long-enough",
  workerId: "worker-lb-01",
  countryCode: "LB",
  model: "test-model",
};

describe("ZEEMARK worker", () => {
  it("permits loopback service URLs only in explicit local mode", () => {
    assert.doesNotThrow(() => validateConfig({ ...base, cloudUrl: "http://127.0.0.1:39101", allowLocal: true }));
    assert.throws(() => validateConfig({ ...base, cloudUrl: "http://127.0.0.1:39101" }));
    assert.throws(() => validateConfig({ ...base, cloudUrl: "http://example.com", allowLocal: true }));
  });

  it("rejects tasks that request tools before running a model", async () => {
    let modelCalled = false;
    const fetcher = async () => new Response(JSON.stringify({
      status: "claimed",
      task: { taskId: "123e4567-e89b-42d3-a456-426614174000", countryCode: "LB", allowedTools: ["shell"] },
    }), { status: 200 });
    await assert.rejects(runWorkerCycle({
      ...base,
      cloudUrl: "http://127.0.0.1:39101",
      allowLocal: true,
      fetcher,
      runLocalTask: async () => { modelCalled = true; return "unsafe"; },
    }), /refuses tasks with tools/);
    assert.equal(modelCalled, false);
  });
});
