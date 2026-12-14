import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { getZeemarkAgentRegistry, run9RouterChatCompletionTask } from "@zeemarkt/agent-runtime";

function validateConfig(config) {
  const url = new URL(config.cloudUrl);
  if (url.protocol !== "https:" || url.hostname !== `zeemark-agent-${String(config.countryCode).toLowerCase()}-pilot.onrender.com`
    || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("ZEEMARK worker cloud URL is not an approved HTTPS endpoint");
  }
  if (!config.workerToken || config.workerToken.length < 32) throw new Error("ZEEMARK worker token is missing or too short");
  if (config.countryCode !== "LB" && config.countryCode !== "EG") throw new Error("Unsupported ZEEMARK worker country");
  if (!config.workerId || !/^[a-zA-Z0-9._:-]{3,120}$/.test(config.workerId)) throw new Error("Invalid ZEEMARK worker ID");
}

async function probeLocalRouterModel(fetcher, model, apiKey) {
  const headers = apiKey ? { authorization: `Bearer ${apiKey}` } : {};
  const response = await fetcher("http://127.0.0.1:20128/v1/models", { method: "GET", headers });
  if (!response.ok) throw new Error("9Router model endpoint unavailable");
  const payload = await response.json();
  const models = Array.isArray(payload?.data)
    ? payload.data.map((item) => item?.id)
    : Array.isArray(payload?.models) ? payload.models.map((item) => item?.id) : [];
  if (!models.includes(model)) throw new Error("Selected 9Router model is unavailable");
}

async function requestJson(fetcher, url, init) {
  const response = await fetcher(url, init);
  if (!response.ok) throw new Error(`ZEEMARK cloud worker request failed (${response.status})`);
  return response.json();
}

export async function runWorkerCycle(config) {
  validateConfig(config);
  const fetcher = config.fetcher ?? fetch;
  if (typeof config.model !== "string" || !config.model.trim()) throw new Error("ZEEMARK 9Router model is required");
  try {
    await (config.probeLocalRouter ?? ((model) => probeLocalRouterModel(fetcher, model, config.localRouterApiKey)))(config.model);
  } catch {
    throw new Error("ZEEMARK local model unavailable");
  }
  const headers = {
    authorization: `Bearer ${config.workerToken}`,
    "x-zeemark-worker-id": config.workerId,
  };
  const claimed = await requestJson(
    fetcher,
    `${config.cloudUrl}/v1/worker/tasks/next`,
    { method: "GET", headers },
  );

  if (claimed.status === "idle") return { status: "idle" };
  if (claimed.status !== "claimed" || !claimed.task) throw new Error("Invalid ZEEMARK worker claim response");
  if (claimed.task.countryCode !== config.countryCode) throw new Error("ZEEMARK worker country mismatch");
  if (claimed.task.allowedTools?.length !== 0) throw new Error("ZEEMARK worker refuses tasks with tools");

  let text;
  try {
    const runLocalTask = config.runLocalTask ?? (async (task) => {
      const role = getZeemarkAgentRegistry(task.countryCode).find((entry) => entry.id === task.roleId);
      if (!role) throw new Error("Unknown specialist role");
      const roleInstructions = await readFile(
        new URL(`../../../${role.instructionFile}`, import.meta.url),
        "utf8",
      );
      return run9RouterChatCompletionTask({
        model: config.model,
        baseUrl: "http://127.0.0.1:20128/v1",
        apiKey: config.localRouterApiKey,
      }, { ...task, roleInstructions });
    });
    text = await runLocalTask(claimed.task);
  } catch {
    // Do not acknowledge. The database lease expires and the queue can retry safely.
    throw new Error("ZEEMARK local task execution failed");
  }

  if (typeof text !== "string" || !text.trim() || Buffer.byteLength(text, "utf8") > 10_000) {
    throw new Error("ZEEMARK local task returned an invalid result");
  }

  const completed = await requestJson(
    fetcher,
    `${config.cloudUrl}/v1/worker/tasks/${claimed.task.taskId}/complete`,
    {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ result: { text: text.trim() } }),
    },
  );
  if (completed.status !== "completed" || completed.taskId !== claimed.task.taskId) {
    throw new Error("ZEEMARK task completion was not confirmed");
  }
  return { status: "completed", taskId: claimed.task.taskId };
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const config = {
    cloudUrl: process.env.ZEEMARK_AGENT_URL,
    workerToken: process.env.ZEEMARK_AGENT_WORKER_TOKEN,
    workerId: process.env.ZEEMARK_AGENT_WORKER_ID || `zeemark-worker-${randomUUID()}`,
    countryCode: process.env.ZEEMARK_AGENT_COUNTRY || "LB",
    model: process.env.ZEEMARK_9ROUTER_MODEL,
    localRouterApiKey: process.env.ZEEMARK_9ROUTER_API_KEY,
  };
  validateConfig(config);
  if (!config.model?.trim()) throw new Error("ZEEMARK_9ROUTER_MODEL is required");
  process.stdout.write("ZEEMARK local worker started; task content and credentials are not logged.\n");

  while (true) {
    try {
      const result = await runWorkerCycle(config);
      if (result.status === "completed") process.stdout.write("Task completed.\n");
      else await sleep(5000);
    } catch (error) {
      process.stderr.write(`Worker cycle stopped safely: ${error.message}\n`);
      await sleep(10_000);
    }
  }
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  main().catch((error) => {
    process.stderr.write(`ZEEMARK worker could not start: ${error.message}\n`);
    process.exitCode = 1;
  });
}
