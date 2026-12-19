import { createServer as createHttpServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { InMemoryAgentTaskStore } from "@zeemarkt/agent-runtime";

const MAX_BODY_BYTES = 16_000;
const ALLOWED_COUNTRIES = new Set(["LB", "EG"]);

function equalSecret(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || !left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function send(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("request_too_large");
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("invalid_json");
  }
}

function bearer(request) {
  const value = request.headers.authorization;
  return typeof value === "string" && value.startsWith("Bearer ") ? value.slice(7) : "";
}

function roleFor(objective) {
  if (/supplier|alibaba|vendor|shipping|sourcing/i.test(objective)) return "supplier-sourcing-analyst";
  if (/catalog|product|pricing|merchandis/i.test(objective)) return "product-catalog-manager";
  if (/order|fulfil|fulfill|delivery/i.test(objective)) return "orders-fulfillment-coordinator";
  if (/customer|support|complaint/i.test(objective)) return "customer-support-specialist";
  if (/finance|margin|profit|risk/i.test(objective)) return "finance-risk-controller";
  if (/marketing|growth|campaign/i.test(objective)) return "growth-merchandising-strategist";
  if (/quality|trust|fraud|review/i.test(objective)) return "trust-quality-reviewer";
  return "operations-orchestrator";
}

function countryFromEnv(env) {
  const country = env.ZEEMARK_AGENT_COUNTRY;
  return ALLOWED_COUNTRIES.has(country) ? country : null;
}

export function createServer({ env = process.env, taskStore = null, runTask = null } = {}) {
  const store = taskStore;
  return createHttpServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    try {
      if (request.method === "GET" && url.pathname === "/healthz") {
        return send(response, 200, {
          status: "ok",
          executionEnabled: env.ZEEMARK_AGENT_ENABLED === "true",
          queueEnabled: env.ZEEMARK_AGENT_QUEUE_ENABLED === "true" && Boolean(store),
          workerEnabled: env.ZEEMARK_AGENT_WORKER_ENABLED === "true" && Boolean(store),
        });
      }

      if (request.method === "POST" && url.pathname === "/v1/research/tasks") {
        if (env.ZEEMARK_AGENT_ENABLED !== "true") return send(response, 503, { error: "execution_disabled" });
        if (!equalSecret(bearer(request), env.ZEEMARK_AGENT_ACCESS_TOKEN)) return send(response, 401, { error: "unauthorized" });
        const countryCode = countryFromEnv(env);
        if (!countryCode || !env.OPENAI_API_KEY || !env.OPENAI_MODEL || typeof runTask !== "function") {
          return send(response, 503, { error: "execution_not_configured" });
        }
        const body = await readJson(request);
        if (typeof body.objective !== "string" || !body.objective.trim() || body.objective.length > 2000) {
          return send(response, 400, { error: "invalid_objective" });
        }
        const result = await runTask(
          { apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL },
          { objective: body.objective.trim(), countryCode },
        );
        return send(response, 200, { status: "accepted", countryCode, result });
      }

      if (request.method === "POST" && url.pathname === "/v1/agent/tasks") {
        if (env.ZEEMARK_AGENT_QUEUE_ENABLED !== "true") return send(response, 503, { error: "queue_disabled" });
        if (!equalSecret(bearer(request), env.ZEEMARK_AGENT_ACCESS_TOKEN)) return send(response, 401, { error: "unauthorized" });
        const countryCode = countryFromEnv(env);
        if (!countryCode || !store) return send(response, 503, { error: "durable_queue_not_configured" });
        const body = await readJson(request);
        if (typeof body.objective !== "string" || !body.objective.trim() || body.objective.length > 2000) {
          return send(response, 400, { error: "invalid_objective" });
        }
        const taskId = randomUUID();
        const primaryRoleId = roleFor(body.objective);
        const task = await store.enqueue({
          taskId,
          countryCode,
          roleId: primaryRoleId,
          objective: body.objective.trim(),
          deadline: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          evidenceRequirements: ["Do not claim external verification; no research tools are enabled in this worker."],
          allowedTools: [],
        });
        return send(response, 202, {
          taskId,
          countryCode,
          primaryRoleId,
          status: task.status,
        });
      }

      if (request.method === "GET" && url.pathname === "/v1/worker/tasks/next") {
        if (env.ZEEMARK_AGENT_WORKER_ENABLED !== "true" || !store) return send(response, 503, { error: "worker_disabled" });
        if (!equalSecret(bearer(request), env.ZEEMARK_AGENT_WORKER_TOKEN)) return send(response, 401, { error: "unauthorized" });
        const countryCode = countryFromEnv(env);
        const workerId = request.headers["x-zeemark-worker-id"];
        if (!countryCode || typeof workerId !== "string") return send(response, 400, { error: "invalid_worker_context" });
        const task = await store.claimNext(countryCode, workerId, 60_000);
        if (!task) return send(response, 200, { status: "idle" });
        return send(response, 200, { status: "claimed", task });
      }

      const completion = url.pathname.match(/^\/v1\/worker\/tasks\/([0-9a-f-]{36})\/complete$/i);
      if (request.method === "POST" && completion) {
        if (env.ZEEMARK_AGENT_WORKER_ENABLED !== "true" || !store) return send(response, 503, { error: "worker_disabled" });
        if (!equalSecret(bearer(request), env.ZEEMARK_AGENT_WORKER_TOKEN)) return send(response, 401, { error: "unauthorized" });
        const countryCode = countryFromEnv(env);
        const workerId = request.headers["x-zeemark-worker-id"];
        if (!countryCode || typeof workerId !== "string") return send(response, 400, { error: "invalid_worker_context" });
        const task = await store.get(completion[1]);
        if (!task || task.countryCode !== countryCode) return send(response, 404, { error: "task_not_found" });
        const body = await readJson(request);
        if (!body.result || typeof body.result !== "object" || Array.isArray(body.result)) {
          return send(response, 400, { error: "invalid_result" });
        }
        const completed = await store.complete(completion[1], workerId, body.result);
        return send(response, 200, { status: completed.status, taskId: completed.taskId });
      }

      const taskStatus = url.pathname.match(/^\/v1\/agent\/tasks\/([0-9a-f-]{36})$/i);
      if (request.method === "GET" && taskStatus) {
        if (!equalSecret(bearer(request), env.ZEEMARK_AGENT_ACCESS_TOKEN)) return send(response, 401, { error: "unauthorized" });
        if (!store) return send(response, 503, { error: "queue_not_configured" });
        const task = await store.get(taskStatus[1]);
        if (!task || task.countryCode !== countryFromEnv(env)) return send(response, 404, { error: "task_not_found" });
        return send(response, 200, {
          taskId: task.taskId,
          countryCode: task.countryCode,
          status: task.status,
          result: task.result,
        });
      }

      return send(response, 404, { error: "not_found" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "internal_error";
      if (message === "request_too_large") return send(response, 413, { error: message });
      if (message === "invalid_json") return send(response, 400, { error: message });
      if (message === "Task not found") return send(response, 404, { error: "task_not_found" });
      if (message.includes("lease owner") || message.includes("lease has expired")) {
        return send(response, 409, { error: "lease_conflict" });
      }
      return send(response, 500, { error: "internal_error" });
    }
  });
}
