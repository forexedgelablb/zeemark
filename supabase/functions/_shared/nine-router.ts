export type NineRouterRole = "system" | "user" | "assistant";

export interface NineRouterMessage {
  role: NineRouterRole;
  content: string;
}

export interface NineRouterUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface NineRouterCompletion {
  content: string;
  model: string;
  usage?: NineRouterUsage;
}

export interface NineRouterClientOptions {
  /** Trusted server-side 9Router origin ending in /v1. Never expose to browser code. */
  baseUrl: string;
  /** Server-side key only. Never use NEXT_PUBLIC_* or return this value to callers. */
  apiKey: string;
  /** Explicit model ID selected from this router's configured model catalogue. */
  model: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
}

export class NineRouterProviderError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "NineRouterProviderError";
    this.statusCode = statusCode;
  }
}

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 12_000;
const MAX_TOKENS = 4_096;
const DEFAULT_TIMEOUT_MS = 30_000;

function parseObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new NineRouterProviderError("9Router returned an invalid completion response");
  }
  return value as Record<string, unknown>;
}

function parseUsage(value: unknown): NineRouterUsage | undefined {
  if (value === undefined || value === null) return undefined;
  const usage = parseObject(value);
  const promptTokens = usage.prompt_tokens;
  const completionTokens = usage.completion_tokens;
  const totalTokens = usage.total_tokens;
  if (
    !Number.isSafeInteger(promptTokens) || (promptTokens as number) < 0 ||
    !Number.isSafeInteger(completionTokens) || (completionTokens as number) < 0 ||
    !Number.isSafeInteger(totalTokens) || (totalTokens as number) < 0
  ) {
    return undefined;
  }
  return {
    promptTokens: promptTokens as number,
    completionTokens: completionTokens as number,
    totalTokens: totalTokens as number,
  };
}


async function readBoundedResponseText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new NineRouterProviderError("9Router model catalogue response is too large");
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export class NineRouterClient {
  private readonly endpoint: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxTokens: number;
  private readonly temperature: number;

  constructor(options: NineRouterClientOptions) {
    let url: URL;
    try {
      url = new URL(options.baseUrl);
    } catch {
      throw new Error("A valid 9Router base URL is required");
    }
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:")) {
      throw new Error("HTTPS is required for remote 9Router services");
    }
    if (url.username || url.password || url.search || url.hash || url.pathname.replace(/\/$/, "") !== "/v1") {
      throw new Error("9Router base URL must be an origin ending in /v1 without credentials or query parameters");
    }
    if (!options.apiKey.trim()) throw new Error("9Router API key is required");
    if (!options.model.trim()) throw new Error("9Router model is required");

    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxTokens = options.maxTokens ?? 1_200;
    const temperature = options.temperature ?? 0.4;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 120_000) {
      throw new Error("9Router timeout must be between 1000 and 120000 milliseconds");
    }
    if (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > MAX_TOKENS) {
      throw new Error("9Router max tokens must be between 1 and 4096");
    }
    if (!Number.isFinite(temperature) || temperature < 0 || temperature > 1.2) {
      throw new Error("9Router temperature must be between 0 and 1.2");
    }

    this.endpoint = `${url.origin}/v1/chat/completions`;
    this.apiKey = options.apiKey;
    this.model = options.model.trim();
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = timeoutMs;
    this.maxTokens = maxTokens;
    this.temperature = temperature;
  }


  /**
   * Lists the exact model IDs exposed to this server-side API key.
   * Model discovery is read-only and never returns credentials or provider payloads.
   */
  async listModels(): Promise<string[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint.replace(/\/chat\/completions$/, "/models"), {
        method: "GET",
        headers: { authorization: `Bearer ${this.apiKey}`, accept: "application/json" },
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new NineRouterProviderError("9Router model discovery timed out");
      }
      throw new NineRouterProviderError("Unable to reach the configured 9Router service");
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new NineRouterProviderError(`9Router model discovery returned HTTP ${response.status}`, response.status);
    }

    let payload: Record<string, unknown>;
    try {
      const text = await readBoundedResponseText(response, 256_000);
      payload = parseObject(JSON.parse(text));
    } catch (error) {
      if (error instanceof NineRouterProviderError) throw error;
      throw new NineRouterProviderError("9Router returned an invalid model catalogue");
    }

    if (!Array.isArray(payload.data) || payload.data.length > 500) {
      throw new NineRouterProviderError("9Router returned an invalid model catalogue");
    }

    const ids: string[] = [];
    for (const entry of payload.data) {
      const model = parseObject(entry);
      if (typeof model.id !== "string" || !model.id.trim() || model.id.length > 200) {
        throw new NineRouterProviderError("9Router returned an invalid model catalogue");
      }
      if (!ids.includes(model.id)) ids.push(model.id);
    }
    return ids;
  }


  async complete(messages: NineRouterMessage[]): Promise<NineRouterCompletion> {
    if (!Array.isArray(messages) || messages.length > MAX_MESSAGES) {
      throw new Error(`Message count must not exceed ${MAX_MESSAGES}`);
    }
    if (messages.length === 0) {
      throw new Error("At least one message is required");
    }
    for (const message of messages) {
      if (!message || !["system", "user", "assistant"].includes(message.role)) {
        throw new Error("Unsupported 9Router message role");
      }
      if (typeof message.content !== "string" || message.content.trim().length === 0) {
        throw new Error("Message content is required");
      }
      if (message.content.length > MAX_MESSAGE_LENGTH) {
        throw new Error("Message content exceeds the 12000-character limit");
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          max_tokens: this.maxTokens,
          temperature: this.temperature,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new NineRouterProviderError("9Router request timed out");
      }
      throw new NineRouterProviderError("Unable to reach the configured 9Router service");
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new NineRouterProviderError(`9Router returned HTTP ${response.status}`, response.status);
    }

    let payload: Record<string, unknown>;
    try {
      payload = parseObject(await response.json());
    } catch (error) {
      if (error instanceof NineRouterProviderError) throw error;
      throw new NineRouterProviderError("9Router returned an invalid completion response");
    }

    const choices = payload.choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      throw new NineRouterProviderError("9Router returned an invalid completion response");
    }
    const firstChoice = parseObject(choices[0]);
    const message = parseObject(firstChoice.message);
    if (typeof message.content !== "string" || !message.content.trim()) {
      throw new NineRouterProviderError("9Router returned an invalid completion response");
    }

    return {
      content: message.content,
      model: typeof payload.model === "string" ? payload.model : this.model,
      usage: parseUsage(payload.usage),
    };
  }
}
