import { SupabaseAgentTaskStore } from "@zeemarkt/agent-runtime";
import { createServer } from "./server.mjs";

const env = process.env;
const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ZEEMARK_AGENT_ACCESS_TOKEN", "ZEEMARK_AGENT_WORKER_TOKEN"];
for (const name of required) {
  if (!env[name]) throw new Error(`${name} is required for the production agent service`);
}
if (env.ZEEMARK_AGENT_QUEUE_ENABLED !== "true" || env.ZEEMARK_AGENT_WORKER_ENABLED !== "true") {
  throw new Error("ZEEMARK agent queue and worker endpoints must be explicitly enabled");
}
if (env.ZEEMARK_AGENT_COUNTRY !== "LB" && env.ZEEMARK_AGENT_COUNTRY !== "EG") {
  throw new Error("ZEEMARK_AGENT_COUNTRY must be LB or EG");
}
const port = Number(env.PORT || "10000");
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error("Invalid service port");

const taskStore = new SupabaseAgentTaskStore({
  url: env.SUPABASE_URL,
  serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
});
const server = createServer({ env, taskStore });
server.listen(port, "0.0.0.0", () => {
  process.stdout.write(`ZEEMARK agent service listening on port ${port} for ${env.ZEEMARK_AGENT_COUNTRY}.\n`);
});
