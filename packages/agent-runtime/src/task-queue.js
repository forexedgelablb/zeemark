const COUNTRIES = new Set(["LB", "EG"]);
const MAX_OBJECTIVE_LENGTH = 2000;
const MAX_RESULT_BYTES = 20_000;

function copy(value) {
  return structuredClone(value);
}

function validateTask(task) {
  if (!task || typeof task !== "object") throw new Error("Invalid task");
  if (typeof task.taskId !== "string" || !task.taskId.trim()) throw new Error("Invalid task ID");
  if (!COUNTRIES.has(task.countryCode)) throw new Error("Unsupported task country");
  if (typeof task.roleId !== "string" || !task.roleId.trim()) throw new Error("Invalid task role");
  if (typeof task.objective !== "string" || !task.objective.trim() || task.objective.length > MAX_OBJECTIVE_LENGTH) {
    throw new Error("Invalid task objective");
  }
  if (!Array.isArray(task.evidenceRequirements)) throw new Error("Invalid evidence requirements");
  if (!Array.isArray(task.allowedTools) || task.allowedTools.length !== 0) {
    throw new Error("Agent tasks must not contain tools");
  }
  if (!Number.isFinite(Date.parse(task.deadline))) throw new Error("Invalid task deadline");
}

export class InMemoryAgentTaskStore {
  #tasks = new Map();
  #now;
  #maxAttempts;

  constructor(options = {}) {
    this.#now = options.now ?? Date.now;
    this.#maxAttempts = options.maxAttempts ?? 3;
  }

  async enqueue(input) {
    validateTask(input);
    const existing = this.#tasks.get(input.taskId);
    if (existing) return copy(existing);
    const task = {
      ...copy(input),
      status: "pending",
      createdAt: new Date(this.#now()).toISOString(),
      attemptCount: 0,
      claimedBy: null,
      leaseExpiresAt: null,
      result: null,
    };
    this.#tasks.set(task.taskId, task);
    return copy(task);
  }

  async claimNext(countryCode, workerId, leaseMs) {
    if (!COUNTRIES.has(countryCode)) throw new Error("Unsupported worker country");
    if (typeof workerId !== "string" || !/^[a-zA-Z0-9._:-]{3,120}$/.test(workerId)) {
      throw new Error("Invalid worker ID");
    }
    if (!Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 300_000) {
      throw new Error("Invalid worker lease");
    }

    const now = this.#now();
    for (const task of this.#tasks.values()) {
      if (task.status === "claimed" && task.leaseExpiresAt <= now) {
        if (task.attemptCount >= this.#maxAttempts) {
          task.status = "failed";
          task.failureReason = "lease_attempts_exhausted";
        } else {
          task.status = "pending";
          task.claimedBy = null;
          task.leaseExpiresAt = null;
        }
      }
      if (task.status === "pending" && Date.parse(task.deadline) <= now) {
        task.status = "failed";
        task.failureReason = "deadline_expired";
      }
    }

    const next = [...this.#tasks.values()]
      .filter((task) => task.countryCode === countryCode && task.status === "pending")
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
    if (!next) return null;

    next.status = "claimed";
    next.claimedBy = workerId;
    next.leaseExpiresAt = now + leaseMs;
    next.attemptCount += 1;
    return copy(next);
  }

  async complete(taskId, workerId, result) {
    const task = this.#tasks.get(taskId);
    if (!task) throw new Error("Task not found");
    if (task.status !== "claimed" || task.claimedBy !== workerId) {
      throw new Error("Only the current lease owner can complete a task");
    }
    if (task.leaseExpiresAt <= this.#now()) throw new Error("Task lease has expired");
    let encoded;
    try {
      encoded = JSON.stringify(result);
    } catch {
      throw new Error("Task result must be JSON serializable");
    }
    if (!encoded || Buffer.byteLength(encoded, "utf8") > MAX_RESULT_BYTES) {
      throw new Error("Task result is too large");
    }
    task.status = "completed";
    task.result = copy(result);
    task.completedAt = new Date(this.#now()).toISOString();
    task.leaseExpiresAt = null;
    return copy(task);
  }

  async get(taskId) {
    const task = this.#tasks.get(taskId);
    return task ? copy(task) : null;
  }

  async count() {
    return this.#tasks.size;
  }
}
