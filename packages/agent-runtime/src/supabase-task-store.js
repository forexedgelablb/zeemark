function firstRow(value) {
  return Array.isArray(value) ? (value[0] ?? null) : value ?? null;
}

function mapTask(row) {
  if (!row) return null;
  return {
    taskId: row.task_id,
    countryCode: row.country_code,
    roleId: row.role_id,
    objective: row.objective,
    deadline: row.deadline,
    evidenceRequirements: row.evidence_requirements ?? [],
    allowedTools: row.allowed_tools ?? [],
    status: row.status,
    createdAt: row.created_at,
    attemptCount: row.attempt_count,
    claimedBy: row.claimed_by,
    leaseExpiresAt: row.lease_expires_at ? Date.parse(row.lease_expires_at) : null,
    result: row.result ?? null,
    completedAt: row.status === "completed" ? (row.completed_at ?? row.updated_at ?? null) : null,
  };
}

export class SupabaseAgentTaskStore {
  #baseUrl;
  #serviceRoleKey;
  #fetcher;

  constructor({ url, serviceRoleKey, fetcher = fetch }) {
    const parsed = new URL(url ?? "");
    const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
    if ((!local && parsed.protocol !== "https:") || (local && !["http:", "https:"].includes(parsed.protocol))
      || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error("Supabase agent queue URL must use HTTPS");
    }
    if (typeof serviceRoleKey !== "string" || serviceRoleKey.length < 24) {
      throw new Error("Supabase service role key is missing or too short");
    }
    this.#baseUrl = parsed.origin;
    this.#serviceRoleKey = serviceRoleKey;
    this.#fetcher = fetcher;
  }

  async #request(path, init = {}) {
    const response = await this.#fetcher(new URL(`/rest/v1/${path}`, this.#baseUrl).toString(), {
      ...init,
      headers: {
        apikey: this.#serviceRoleKey,
        authorization: `Bearer ${this.#serviceRoleKey}`,
        "content-type": "application/json",
        ...init.headers,
      },
    });
    if (!response.ok) {
      if (path === "rpc/zeemark_agent_task_complete") {
        const error = await response.json().catch(() => null);
        if ((error?.code === "40001" || (response.status === 409 && error?.code === "PT409"))
          && error?.message === "task lease conflict") {
          throw new Error("Task lease owner conflict");
        }
      }
      throw new Error(`Supabase agent queue request failed with HTTP ${response.status}`);
    }
    return response.json();
  }

  async enqueue(task) {
    const row = firstRow(await this.#request("rpc/zeemark_agent_task_enqueue", {
      method: "POST",
      body: JSON.stringify({
        p_task_id: task.taskId,
        p_country_code: task.countryCode,
        p_role_id: task.roleId,
        p_objective: task.objective,
        p_deadline: task.deadline,
        p_evidence_requirements: task.evidenceRequirements ?? [],
        p_allowed_tools: task.allowedTools ?? [],
      }),
    }));
    if (!row) throw new Error("Supabase agent queue did not return the enqueued task");
    return mapTask(row);
  }

  async claimNext(countryCode, workerId, leaseMs) {
    if (!["LB", "EG"].includes(countryCode)) throw new Error("Unsupported worker country");
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 5000 || leaseMs > 300_000) throw new Error("Invalid worker lease");
    const row = firstRow(await this.#request("rpc/zeemark_agent_task_claim", {
      method: "POST",
      body: JSON.stringify({
        p_country_code: countryCode,
        p_worker_id: workerId,
        p_lease_seconds: Math.ceil(leaseMs / 1000),
      }),
    }));
    return mapTask(row);
  }

  async complete(taskId, workerId, result) {
    const row = firstRow(await this.#request("rpc/zeemark_agent_task_complete", {
      method: "POST",
      body: JSON.stringify({ p_task_id: taskId, p_worker_id: workerId, p_result: result }),
    }));
    if (!row) throw new Error("Supabase agent queue did not confirm task completion");
    return mapTask(row);
  }

  async get(taskId) {
    const row = firstRow(await this.#request("rpc/zeemark_agent_task_get", {
      method: "POST",
      body: JSON.stringify({ p_task_id: taskId }),
    }));
    return mapTask(row);
  }
}
