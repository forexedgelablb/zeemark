import { InMemoryAgentTaskStore } from "./task-queue.js";

export { InMemoryAgentTaskStore };

const MAX_OUTPUT_BYTES = 10_000;

export async function run9RouterChatCompletionTask(config, task) {
  const base = new URL(config?.baseUrl ?? "");
  const loopback = base.hostname === "127.0.0.1" || base.hostname === "localhost" || base.hostname === "[::1]";
  if (base.protocol !== "http:" || !loopback || base.username || base.password || base.search || base.hash) {
    throw new Error("9Router endpoint must be a local loopback HTTP URL");
  }
  if (!base.pathname.replace(/\/$/, "").endsWith("/v1")) {
    throw new Error("9Router endpoint must target the /v1 API");
  }
  if (typeof config.model !== "string" || !config.model.trim()) throw new Error("A verified local model is required");
  if (!task || typeof task.objective !== "string" || !task.objective.trim()) throw new Error("Task objective is required");

  const endpoint = new URL("./chat/completions", base.href.endsWith("/") ? base : `${base.href}/`);
  const headers = { "content-type": "application/json" };
  if (typeof config.apiKey === "string" && config.apiKey.trim()) {
    headers.authorization = `Bearer ${config.apiKey}`;
  }
  const fetcher = config.fetcher ?? fetch;
  const response = await fetcher(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: config.model,
      stream: false,
      temperature: 0.2,
      max_tokens: 1800,
      messages: [
        {
          role: "system",
          content: "You are a ZEEMARK internal drafting assistant. Work only from the supplied task. Do not claim to browse, verify suppliers, contact anyone, access databases, or perform actions. Never invent citations or facts. Clearly label assumptions, unknowns, and information requiring external verification. Do not request or reveal secrets or personal data.",
        },
        {
          role: "user",
          content: JSON.stringify({
            objective: task.objective,
            evidenceRequirements: Array.isArray(task.evidenceRequirements) ? task.evidenceRequirements : [],
          }),
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`9Router request failed with HTTP ${response.status}`);
  const payload = await response.json();
  const output = payload?.choices?.[0]?.message?.content;
  if (typeof output !== "string" || !output.trim()) throw new Error("9Router returned empty task output");
  if (Buffer.byteLength(output, "utf8") > MAX_OUTPUT_BYTES) throw new Error("9Router task output exceeds the allowed size");
  return output.trim();
}
