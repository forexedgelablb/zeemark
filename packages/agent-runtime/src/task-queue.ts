import { validateWorkerTaskEnvelope, type WorkerTaskEnvelope } from "./worker-protocol.js";

export type AgentTaskStatus = "pending" | "claimed" | "completed" | "failed";

export interface AgentTaskRecord {
  readonly task: WorkerTaskEnvelope;
  readonly status: AgentTaskStatus;
  readonly claimedBy: string | null;
  readonly leaseExpiresAt: number | null;
  readonly attemptCount: number;
  readonly result: Readonly<Record<string, unknown>> | null;
  readonly errorCode: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface AgentTaskStore {
  enqueue(task: WorkerTaskEnvelope): Promise<AgentTaskRecord>;
  claimNext(countryCode: "LB" | "EG", workerId: string, leaseMs: number): Promise<AgentTaskRecord | null>;
  complete(taskId: string, workerId: string, result: Record<string, unknown>): Promise<AgentTaskRecord>;
  fail(taskId: string, workerId: string, errorCode: string): Promise<AgentTaskRecord>;
  get(taskId: string): Promise<AgentTaskRecord | null>;
  count(): Promise<number>;
}

export interface InMemoryAgentTaskStoreOptions {
  now?: () => number;
  maxAttempts?: number;
}

function snapshot(record: AgentTaskRecord): AgentTaskRecord {
  return Object.freeze({
    ...record,
    task: record.task,
    result: record.result ? Object.freeze({ ...record.result }) : null,
  });
}

/**
 * Test/development-only queue implementation. It is deliberately in-memory:
 * never configure this store for production because process restarts lose work.
 */
export class InMemoryAgentTaskStore implements AgentTaskStore {
  private readonly records = new Map<string, AgentTaskRecord>();
  private readonly now: () => number;
  private readonly maxAttempts: number;

  constructor(options: InMemoryAgentTaskStoreOptions = {}) {
    this.now = options.now ?? Date.now;
    this.maxAttempts = options.maxAttempts ?? 3;
    if (!Number.isInteger(this.maxAttempts) || this.maxAttempts < 1 || this.maxAttempts > 10) {
      throw new Error("maxAttempts must be between 1 and 10");
    }
  }

  async enqueue(input: WorkerTaskEnvelope): Promise<AgentTaskRecord> {
    const task = validateWorkerTaskEnvelope(input);
    const existing = this.records.get(task.taskId);
    if (existing) return snapshot(existing);
    const timestamp = this.now();
    const record: AgentTaskRecord = {
      task,
      status: "pending",
      claimedBy: null,
      leaseExpiresAt: null,
      attemptCount: 0,
      result: null,
      errorCode: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.records.set(task.taskId, record);
    return snapshot(record);
  }

  async claimNext(
    countryCode: "LB" | "EG",
    workerId: string,
    leaseMs: number,
  ): Promise<AgentTaskRecord | null> {
    if (countryCode !== "LB" && countryCode !== "EG") throw new Error("Unsupported ZEEMARK country");
    if (!workerId.trim() || workerId.length > 120) throw new Error("Invalid worker ID");
    if (!Number.isInteger(leaseMs) || leaseMs < 5_000 || leaseMs > 300_000) {
      throw new Error("Lease must be between 5000 and 300000 milliseconds");
    }

    const timestamp = this.now();
    const candidates = [...this.records.values()]
      .filter((record) => record.task.countryCode === countryCode)
      .sort((a, b) => a.createdAt - b.createdAt);

    for (const record of candidates) {
      if (record.status === "pending" && Date.parse(record.task.deadline) <= timestamp) {
        this.records.set(record.task.taskId, {
          ...record,
          status: "failed",
          errorCode: "task_deadline_expired",
          updatedAt: timestamp,
        });
        continue;
      }
      if (record.status === "claimed" && record.leaseExpiresAt !== null && record.leaseExpiresAt <= timestamp) {
        if (record.attemptCount >= this.maxAttempts) {
          this.records.set(record.task.taskId, {
            ...record,
            status: "failed",
            claimedBy: null,
            leaseExpiresAt: null,
            errorCode: "worker_lease_expired_max_attempts",
            updatedAt: timestamp,
          });
          continue;
        }
        this.records.set(record.task.taskId, {
          ...record,
          status: "pending",
          claimedBy: null,
          leaseExpiresAt: null,
          updatedAt: timestamp,
        });
      }
    }

    const next = [...this.records.values()]
      .filter((record) => record.task.countryCode === countryCode && record.status === "pending")
      .sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!next) return null;

    const claimed: AgentTaskRecord = {
      ...next,
      status: "claimed",
      claimedBy: workerId,
      leaseExpiresAt: timestamp + leaseMs,
      attemptCount: next.attemptCount + 1,
      updatedAt: timestamp,
    };
    this.records.set(next.task.taskId, claimed);
    return snapshot(claimed);
  }

  async complete(
    taskId: string,
    workerId: string,
    result: Record<string, unknown>,
  ): Promise<AgentTaskRecord> {
    const current = this.requireLeaseOwner(taskId, workerId);
    const completed: AgentTaskRecord = {
      ...current,
      status: "completed",
      claimedBy: null,
      leaseExpiresAt: null,
      result: Object.freeze({ ...result }),
      errorCode: null,
      updatedAt: this.now(),
    };
    this.records.set(taskId, completed);
    return snapshot(completed);
  }

  async fail(taskId: string, workerId: string, errorCode: string): Promise<AgentTaskRecord> {
    if (!/^[a-z][a-z0-9_]{1,79}$/.test(errorCode)) throw new Error("Invalid task error code");
    const current = this.requireLeaseOwner(taskId, workerId);
    const failed: AgentTaskRecord = {
      ...current,
      status: "failed",
      claimedBy: null,
      leaseExpiresAt: null,
      errorCode,
      updatedAt: this.now(),
    };
    this.records.set(taskId, failed);
    return snapshot(failed);
  }

  async get(taskId: string): Promise<AgentTaskRecord | null> {
    const record = this.records.get(taskId);
    return record ? snapshot(record) : null;
  }

  async count(): Promise<number> {
    return this.records.size;
  }

  private requireLeaseOwner(taskId: string, workerId: string): AgentTaskRecord {
    const record = this.records.get(taskId);
    if (!record || record.status !== "claimed" || record.claimedBy !== workerId) {
      throw new Error("Task lease owner mismatch");
    }
    if (Date.parse(record.task.deadline) <= this.now()) {
      throw new Error("Task deadline has expired");
    }
    if (record.leaseExpiresAt === null || record.leaseExpiresAt <= this.now()) {
      throw new Error("Task lease has expired");
    }
    return record;
  }
}
