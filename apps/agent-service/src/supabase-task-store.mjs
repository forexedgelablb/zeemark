function mapTaskRow(row) {
  if (!row || typeof row !== "object") throw new Error("Invalid agent queue response");
  return Object.freeze({
    task: Object.freeze({
      taskId: row.task_id,
      countryCode: row.country_code,
      roleId: row.role_id,
      objective: row.objective,
      deadline: row.deadline,
      evidenceRequirements: Object.freeze(Array.isArray(row.evidence_requirements) ? [...row.evidence_requirements] : []),
      allowedTools: Object.freeze(Array.isArray(row.allowed_tools) ? [...row.allowed_tools] : []),
    }),
    status: row.status,
    claimedBy: row.claimed_by ?? null,
    leaseExpiresAt: row.lease_expires_at ? Date.parse(row.lease_expires_at) : null,
    attemptCount: row.attempt_count,
    result: row.result ?? null,
    errorCode: row.error_code ?? null,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
  });
}

export class SupabaseRpcAgentTaskStore {
  constructor({ url, serviceRoleKey, fetcher = fetch }) {
    if (typeof url !== "string" || typeof serviceRoleKey !== "string" || !serviceRoleKey.trim()) {
      throw new Error("Supabase agent queue credentials are required");
    }
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co")
      || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error("Supabase URL must be a trusted HTTPS project URL");
    }
    this.url = parsed.origin;
    this.serviceRoleKey = serviceRoleKey;
    this.fetcher = fetcher;
  }

  async rpc(functionName, args) {
    const response = await this.fetcher(`${this.url}/rest/v1/rpc/${functionName}`, {
      method: "POST",
      headers: {
        apikey: this.serviceRoleKey,
        authorization: `Bearer ${this.serviceRoleKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(args),
    });
    if (!response.ok) throw new Error("Supabase agent queue RPC failed");
    return response.json();
  }

  async enqueue(task) {
    const row = await this.rpc("zeemark_agent_task_enqueue", {
      p_task_id: task.taskId,
      p_country_code: task.countryCode,
      p_role_id: task.roleId,
      p_objective: task.objective,
      p_deadline: task.deadline,
      p_evidence_requirements: task.evidenceRequirements,
      p_allowed_tools: task.allowedTools,
    });
    return mapTaskRow(row);
  }

  async claimNext(countryCode, workerId, leaseMs) {
    const row = await this.rpc("zeemark_agent_task_claim", {
      p_country_code: countryCode,
      p_worker_id: workerId,
      p_lease_seconds: Math.ceil(leaseMs / 1000),
    });
    return row ? mapTaskRow(row) : null;
  }

  async get(taskId) {
    const row = await this.rpc("zeemark_agent_task_get", { p_task_id: taskId });
    return row ? mapTaskRow(row) : null;
  }

  async complete(taskId, workerId, result) {
    const row = await this.rpc("zeemark_agent_task_complete", {
      p_task_id: taskId,
      p_worker_id: workerId,
      p_result: result,
    });
    return mapTaskRow(row);
  }

  async fail(taskId, workerId, errorCode) {
    const row = await this.rpc("zeemark_agent_task_fail", {
      p_task_id: taskId,
      p_worker_id: workerId,
      p_error_code: errorCode,
    });
    return mapTaskRow(row);
  }
}

export function createSupabaseAgentTaskStore(env, fetcher = fetch) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return new SupabaseRpcAgentTaskStore({
    url: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    fetcher,
  });
}
