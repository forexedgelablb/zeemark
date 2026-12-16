import { InMemoryAgentTaskStore } from "@zeemarkt/agent-runtime";
import { createServer } from "./server.mjs";

const env = process.env;
const country = env.ZEEMARK_AGENT_COUNTRY || "LB";
const host = env.ZEEMARK_AGENT_BIND_HOST || "127.0.0.1";
const port = Number(env.ZEEMARK_AGENT_PORT || "39101");

if (host !== "127.0.0.1") throw new Error("Local pilot service must bind only to 127.0.0.1");
if (country !== "LB" && country !== "EG") throw new Error("ZEEMARK_AGENT_COUNTRY must be LB or EG");
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid ZEEMARK_AGENT_PORT");
for (const name of ["ZEEMARK_AGENT_ACCESS_TOKEN", "ZEEMARK_AGENT_WORKER_TOKEN"]) {
  if (!env[name] || env[name].length < 24) throw new Error(`${name} must be configured with at least 24 characters`);
}
if (env.ZEEMARK_AGENT_QUEUE_ENABLED !== "true" || env.ZEEMARK_AGENT_WORKER_ENABLED !== "true") {
  throw new Error("Local task queue and worker endpoints must be explicitly enabled");
}

const server = createServer({ env, taskStore: new InMemoryAgentTaskStore() });
server.listen(port, host, () => {
  process.stdout.write(`ZEEMARK local agent queue listening on http://${host}:${port} for ${country}; memory-only pilot.\n`);
});
