import { createServer as createHttpServer } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { createAgentPlan, runAgentResponsesTask, validateWorkerTaskEnvelope } from "@zeemarkt/agent-runtime";
import { createSupabaseAgentTaskStore } from "./supabase-task-store.mjs";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_OBJECTIVE_CHARS = 2000;
const MAX_REQUESTS_PER_MINUTE = 20;
const WINDOW_MS = 60_000;
const TASK_LEASE_MS = 90_000;

function json(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

function hasStrongSecret(value) {
  return typeof value === "string" && value.length >= 32;
}

function executionReady(env) {
  return env.ZEEMARK_AGENT_ENABLED === "true"
    && hasStrongSecret(env.ZEEMARK_AGENT_ACCESS_TOKEN)
    && Boolean(env.OPENAI_API_KEY)
    && Boolean(env.OPENAI_MODEL)
    && ["LB", "EG"].includes(env.ZEEMARK_AGENT_COUNTRY || "LB");
}

function queueReady(env, activeTaskStore) {
  return env.ZEEMARK_AGENT_QUEUE_ENABLED === "true"
    && hasStrongSecret(env.ZEEMARK_AGENT_ACCESS_TOKEN)
    && Boolean(activeTaskStore)
    && ["LB", "EG"].includes(env.ZEEMARK_AGENT_COUNTRY || "LB");
}

function workerReady(env, activeTaskStore) {
  return env.ZEEMARK_AGENT_WORKER_ENABLED === "true"
    && hasStrongSecret(env.ZEEMARK_AGENT_WORKER_TOKEN)
    && Boolean(activeTaskStore)
    && ["LB", "EG"].includes(env.ZEEMARK_AGENT_COUNTRY || "LB");
}

function tokenMatches(header, expected) {
  if (!hasStrongSecret(expected) || typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const target = Buffer.from(expected);
  return supplied.length === target.length && timingSafeEqual(supplied, target);
}

async function readJson(request) {
  let raw = "";
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request too large"), { status: 413 });
    raw += chunk.toString("utf8");
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("Invalid JSON"), { status: 400 });
  }
}

function isRateLimited(rateWindows, request) {
  const now = Date.now();
  const clientKey = request.socket.remoteAddress || "unknown";
  const window = rateWindows.get(clientKey);
  if (!window || now - window.startedAt >= WINDOW_MS) {
    rateWindows.set(clientKey, { startedAt: now, count: 1 });
    return false;
  }
  if (window.count >= MAX_REQUESTS_PER_MINUTE) return true;
  window.count += 1;
  return false;
}

function taskProgress(record) {
  switch (record.status) {
    case "pending":
      return { percent: 0, message: "Waiting for Zee to start" };
    case "claimed":
      return { percent: 50, message: "Zee is working on this task" };
    case "completed":
      return { percent: 100, message: "Task complete" };
    case "failed":
      return { percent: 0, message: "Task stopped; review the error" };
    default:
      return { percent: 0, message: "Task status unavailable" };
  }
}

function validWorkerId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9._:-]{3,120}$/.test(value);
}

export function createServer({ env = process.env, runTask = runAgentResponsesTask, taskStore = null } = {}) {
  const rateWindows = new Map();
  const activeTaskStore = taskStore ?? createSupabaseAgentTaskStore(env);
  let activeTasks = 0;

  return createHttpServer(async (request, response) => {
    const url = new URL(request.url || "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/healthz") {
      return json(response, 200, {
        status: "ok",
        service: "zeemark-agent",
        executionEnabled: executionReady(env),
        queueEnabled: queueReady(env, activeTaskStore),
        workerEnabled: workerReady(env, activeTaskStore),
      });
    }

    if (request.method === "POST" && url.pathname === "/v1/agent/tasks") {
      if (!queueReady(env, activeTaskStore)) {
        return json(response, 503, { error: "durable_agent_queue_not_configured" });
      }
      if (!tokenMatches(request.headers.authorization, env.ZEEMARK_AGENT_ACCESS_TOKEN)) {
        return json(response, 401, { error: "unauthorized" });
      }
      if (isRateLimited(rateWindows, request)) return json(response, 429, { error: "rate_limit_exceeded" });

      let payload;
      try {
        payload = await readJson(request);
      } catch (error) {
        return json(response, error.status || 400, { error: error.status === 413 ? "request_too_large" : "invalid_json" });
      }
      if (!payload || typeof payload.objective !== "string" || !payload.objective.trim()
        || payload.objective.length > MAX_OBJECTIVE_CHARS) {
        return json(response, 400, { error: "invalid_objective" });
      }

      const countryCode = env.ZEEMARK_AGENT_COUNTRY || "LB";
      const plan = createAgentPlan(countryCode, payload.objective);
      const task = validateWorkerTaskEnvelope({
        taskId: randomUUID(),
        countryCode,
        roleId: plan.primaryRoleId,
        objective: plan.objective,
        deadline: new Date(Date.now() + 15 * 60_000).toISOString(),
        evidenceRequirements: ["Separate verified facts, assumptions, and unknowns.", "Include source URLs and observed dates when research is required."],
        allowedTools: [],
      });

      try {
        const record = await activeTaskStore.enqueue(task);
        return json(response, 202, {
          status: record.status,
          taskId: record.task.taskId,
          countryCode,
          primaryRoleId: plan.primaryRoleId,
          plannedReviewRoleId: plan.reviewRoleId,
          reviewStage: "planned_not_yet_queued",
          rationale: plan.rationale,
        });
      } catch {
        return json(response, 503, { error: "agent_queue_unavailable" });
      }
    }

    const taskStatusMatch = request.method === "GET"
      ? url.pathname.match(/^\/v1\/agent\/tasks\/([0-9a-f-]{36})$/i)
      : null;
    if (taskStatusMatch) {
      if (!queueReady(env, activeTaskStore)) {
        return json(response, 503, { error: "durable_agent_queue_not_configured" });
      }
      if (!tokenMatches(request.headers.authorization, env.ZEEMARK_AGENT_ACCESS_TOKEN)) {
        return json(response, 401, { error: "unauthorized" });
      }
      try {
        const record = await activeTaskStore.get(taskStatusMatch[1]);
        if (!record || record.task.countryCode !== (env.ZEEMARK_AGENT_COUNTRY || "LB")) {
          return json(response, 404, { error: "task_not_found" });
        }
        const progress = taskProgress(record);
        return json(response, 200, {
          taskId: record.task.taskId,
          countryCode: record.task.countryCode,
          roleId: record.task.roleId,
          status: record.status,
          progressPercent: progress.percent,
          progressMessage: progress.message,
          attemptCount: record.attemptCount,
          result: record.status === "completed" ? record.result : null,
          errorCode: record.status === "failed" ? record.errorCode : null,
          updatedAt: record.updatedAt,
        });
      } catch {
        return json(response, 503, { error: "agent_queue_unavailable" });
      }
    }

    if (request.method === "GET" && url.pathname === "/v1/worker/tasks/next") {
      if (!workerReady(env, activeTaskStore)) {
        return json(response, 503, { error: "agent_worker_not_configured" });
      }
      if (!tokenMatches(request.headers.authorization, env.ZEEMARK_AGENT_WORKER_TOKEN)) {
        return json(response, 401, { error: "unauthorized" });
      }
      const workerId = request.headers["x-zeemark-worker-id"];
      if (!validWorkerId(workerId)) return json(response, 400, { error: "invalid_worker_id" });

      try {
        const record = await activeTaskStore.claimNext(env.ZEEMARK_AGENT_COUNTRY || "LB", workerId, TASK_LEASE_MS);
        if (!record) return json(response, 200, { status: "idle" });
        return json(response, 200, { status: "claimed", task: record.task, attemptCount: record.attemptCount });
      } catch {
        return json(response, 503, { error: "agent_queue_unavailable" });
      }
    }

    const completeMatch = request.method === "POST"
      ? url.pathname.match(/^\/v1\/worker\/tasks\/([0-9a-f-]{36})\/complete$/i)
      : null;
    if (completeMatch) {
      if (!workerReady(env, activeTaskStore)) {
        return json(response, 503, { error: "agent_worker_not_configured" });
      }
      if (!tokenMatches(request.headers.authorization, env.ZEEMARK_AGENT_WORKER_TOKEN)) {
        return json(response, 401, { error: "unauthorized" });
      }
      const workerId = request.headers["x-zeemark-worker-id"];
      if (!validWorkerId(workerId)) return json(response, 400, { error: "invalid_worker_id" });

      let payload;
      try {
        payload = await readJson(request);
      } catch (error) {
        return json(response, error.status || 400, { error: error.status === 413 ? "request_too_large" : "invalid_json" });
      }
      if (!payload || !payload.result || typeof payload.result !== "object" || Array.isArray(payload.result)
        || JSON.stringify(payload.result).length > 12_000) {
        return json(response, 400, { error: "invalid_task_result" });
      }

      try {
        const record = await activeTaskStore.complete(completeMatch[1], workerId, payload.result);
        return json(response, 200, { status: record.status, taskId: record.task.taskId });
      } catch {
        return json(response, 409, { error: "task_lease_conflict" });
      }
    }

    if (request.method !== "POST" || url.pathname !== "/v1/research/tasks") {
      return json(response, 404, { error: "not_found" });
    }

    if (!executionReady(env)) {
      return json(response, 503, { error: "agent_execution_disabled" });
    }

    if (!tokenMatches(request.headers.authorization, env.ZEEMARK_AGENT_ACCESS_TOKEN)) {
      return json(response, 401, { error: "unauthorized" });
    }

    const now = Date.now();
    const clientKey = request.socket.remoteAddress || "unknown";
    const window = rateWindows.get(clientKey);
    if (!window || now - window.startedAt >= WINDOW_MS) {
      rateWindows.set(clientKey, { startedAt: now, count: 1 });
    } else if (window.count >= MAX_REQUESTS_PER_MINUTE) {
      return json(response, 429, { error: "rate_limit_exceeded" });
    } else {
      window.count += 1;
    }

    if (activeTasks >= 2) return json(response, 429, { error: "task_capacity_reached" });

    let payload;
    try {
      payload = await readJson(request);
    } catch (error) {
      return json(response, error.status || 400, { error: error.status === 413 ? "request_too_large" : "invalid_json" });
    }

    if (!payload || typeof payload.objective !== "string" || !payload.objective.trim()
      || payload.objective.length > MAX_OBJECTIVE_CHARS) {
      return json(response, 400, { error: "invalid_objective" });
    }

    const countryCode = env.ZEEMARK_AGENT_COUNTRY || "LB";
    const task = {
      taskId: randomUUID(),
      countryCode,
      objective: payload.objective.trim(),
    };

    activeTasks += 1;
    try {
      const result = await runTask({
        apiKey: env.OPENAI_API_KEY,
        model: env.OPENAI_MODEL,
      }, task);
      return json(response, 200, { status: "accepted", taskId: task.taskId, countryCode, result });
    } catch {
      return json(response, 502, { error: "research_provider_failed" });
    } finally {
      activeTasks -= 1;
    }
  });
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === process.argv[1];
if (isMain) {
  const server = createServer();
  const port = Number(process.env.PORT || 10000);
  server.requestTimeout = 35_000;
  server.headersTimeout = 10_000;
  server.listen(port, "0.0.0.0", () => {
    process.stdout.write(`ZEEMARK agent service listening on ${port}\n`);
  });
}
