export type AgnesVideoAspectRatio = "9:16" | "16:9";
export type AgnesVideoDuration = 4 | 5 | 6 | 8 | 10 | 12;

export interface AgnesVideoRequest {
  prompt: string;
  durationSeconds: number;
  aspectRatio: AgnesVideoAspectRatio;
  negativePrompt?: string;
}

export interface NormalizedAgnesVideoRequest extends AgnesVideoRequest {
  durationSeconds: AgnesVideoDuration;
  prompt: string;
  width: 720 | 1280;
  height: 720 | 1280;
  videoSize: "720P";
}

export interface AgnesVideoClientOptions {
  /** Private, server-side URL of the Agnes service. Never expose this to browser code. */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Optional headers for an authenticated ZEEMARK internal gateway, never provider API keys. */
  headers?: Record<string, string>;
}

export interface AgnesTaskReference {
  taskId: string;
}

export interface AgnesTaskStatus {
  taskId: string;
  status: string;
  progress?: number;
  error?: string;
}

export class AgnesVideoProviderError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "AgnesVideoProviderError";
    this.statusCode = statusCode;
  }
}

const ALLOWED_DURATIONS: readonly number[] = [4, 5, 6, 8, 10, 12];
const TASK_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function validateAgnesVideoRequest(
  request: AgnesVideoRequest,
): NormalizedAgnesVideoRequest {
  if (typeof request.prompt !== "string" || request.prompt.trim().length === 0) {
    throw new Error("Video prompt is required");
  }
  if (request.prompt.trim().length > 5000) {
    throw new Error("Video prompt must be 5000 characters or fewer");
  }
  if (!ALLOWED_DURATIONS.includes(request.durationSeconds)) {
    throw new Error("Unsupported video duration");
  }
  if (request.aspectRatio !== "9:16" && request.aspectRatio !== "16:9") {
    throw new Error("Unsupported video aspect ratio");
  }
  if (request.negativePrompt && request.negativePrompt.length > 2000) {
    throw new Error("Negative prompt must be 2000 characters or fewer");
  }

  const vertical = request.aspectRatio === "9:16";
  const durationSeconds = request.durationSeconds as AgnesVideoDuration;
  return {
    ...request,
    durationSeconds,
    prompt: request.prompt.trim(),
    negativePrompt: request.negativePrompt?.trim() || undefined,
    width: vertical ? 720 : 1280,
    height: vertical ? 1280 : 720,
    videoSize: "720P",
  };
}

function validateTaskId(taskId: string): string {
  if (!TASK_ID_PATTERN.test(taskId)) {
    throw new Error("Invalid Agnes task id");
  }
  return taskId;
}

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AgnesVideoProviderError("Agnes video service returned an invalid response");
  }
  return value as Record<string, unknown>;
}

export class AgnesVideoClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly headers: Record<string, string>;

  constructor(options: AgnesVideoClientOptions) {
    let url: URL;
    try {
      url = new URL(options.baseUrl);
    } catch {
      throw new Error("A valid Agnes video service URL is required");
    }
    if (url.username || url.password) {
      throw new Error("Credentials must not be embedded in the Agnes service URL");
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      throw new Error("Agnes service URL must be an origin without a path, query or fragment");
    }
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
      throw new Error("HTTPS is required for remote video services");
    }
    this.baseUrl = url.toString().replace(/\/$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.headers = { ...options.headers };
  }

  async createTask(request: AgnesVideoRequest): Promise<AgnesTaskReference> {
    const normalized = validateAgnesVideoRequest(request);
    const body = new FormData();
    body.set("prompt", normalized.prompt);
    body.set("mode", "t2v");
    body.set("duration", String(normalized.durationSeconds));
    body.set("video_width", String(normalized.width));
    body.set("video_height", String(normalized.height));
    body.set("video_size", normalized.videoSize);
    if (normalized.negativePrompt) body.set("negative_prompt", normalized.negativePrompt);

    // Do not retry this POST: a timeout after upstream acceptance could create duplicate paid work.
    const response = await this.request("/api/tasks/simple", {
      method: "POST",
      body,
    });
    const payload = parseJsonObject(await this.readJson(response));
    const taskId = payload.task_id;
    if (typeof taskId !== "string" || !TASK_ID_PATTERN.test(taskId)) {
      throw new AgnesVideoProviderError("Agnes video service did not return a valid task id");
    }
    return { taskId };
  }

  async getTask(taskId: string): Promise<AgnesTaskStatus> {
    const safeId = validateTaskId(taskId);
    const response = await this.request(`/api/tasks/${encodeURIComponent(safeId)}`, {
      method: "GET",
    });
    const payload = parseJsonObject(await this.readJson(response));
    if (typeof payload.status !== "string") {
      throw new AgnesVideoProviderError("Agnes video service returned an invalid task status");
    }
    const progress = typeof payload.progress === "number" && Number.isFinite(payload.progress)
      ? Math.max(0, Math.min(100, payload.progress))
      : undefined;
    const error = typeof payload.error === "string" ? payload.error.slice(0, 500) : undefined;
    return { taskId: safeId, status: payload.status, progress, error };
  }

  getVideoUrl(taskId: string): string {
    const safeId = validateTaskId(taskId);
    return `${this.baseUrl}/api/video/${encodeURIComponent(safeId)}`;
  }

  async downloadVideo(taskId: string): Promise<Uint8Array> {
    const response = await this.request(
      `/api/video/${encodeURIComponent(validateTaskId(taskId))}`,
      { method: "GET" },
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0) {
      throw new AgnesVideoProviderError("Agnes video service returned an empty video file");
    }
    return bytes;
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: this.headers,
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch {
      throw new AgnesVideoProviderError("Agnes video service is unavailable or timed out");
    }
    if (!response.ok) {
      throw new AgnesVideoProviderError(
        `Agnes video service upstream returned HTTP ${response.status}`,
        response.status,
      );
    }
    return response;
  }

  private async readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw new AgnesVideoProviderError("Agnes video service returned invalid JSON");
    }
  }
}
