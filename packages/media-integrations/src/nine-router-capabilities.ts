export type NineRouterModelKind = "image" | "tts" | "embedding" | "web" | "stt" | "image-to-text";

export interface NineRouterCapabilitiesOptions {
  /** Trusted server-side 9Router URL ending in /v1. Never accept this from a browser request. */
  baseUrl: string;
  /** Server-side credential only. */
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface NineRouterImageResult {
  url?: string;
  b64_json?: string;
}

export interface NineRouterEmbedding {
  index: number;
  embedding: number[];
}

export interface NineRouterWebSearchResult {
  title?: string;
  url?: string;
  snippet?: string;
  content?: string | null;
  position?: number;
  score?: number;
}

export interface NineRouterVideoJob {
  requestId: string;
  connectionId?: string;
}

export interface NineRouterVideoStatus {
  status: "pending" | "processing" | "done" | "failed";
  progress?: number;
  video?: { url?: string; duration?: number };
  error?: { code?: string; message?: string };
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_JSON_BYTES = 1_000_000;
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const MAX_PROMPT_LENGTH = 12_000;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("9Router returned an invalid response");
  }
  return value as Record<string, unknown>;
}

async function boundedBytes(response: Response, maxBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error("9Router response exceeds the configured size limit");
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

export class NineRouterCapabilities {
  private readonly apiRoot: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: NineRouterCapabilitiesOptions) {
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
      throw new Error("9Router base URL must end in /v1 without credentials or query parameters");
    }
    if (!options.apiKey.trim()) throw new Error("9Router API key is required");
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 120_000) {
      throw new Error("9Router timeout must be between 1000 and 120000 milliseconds");
    }
    this.apiRoot = `${url.origin}/v1`;
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = timeoutMs;
  }

  private async request(path: string, init: RequestInit, maxBytes = MAX_JSON_BYTES): Promise<{ response: Response; bytes: Uint8Array }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers = new Headers(init.headers);
      headers.set("authorization", `Bearer ${this.apiKey}`);
      if (!headers.has("accept")) headers.set("accept", "application/json");
      const response = await this.fetchImpl(`${this.apiRoot}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
        redirect: "error",
      });
      if (!response.ok) throw new Error(`9Router returned HTTP ${response.status}`);
      const bytes = await boundedBytes(response, maxBytes);
      return { response, bytes };
    } catch (error) {
      if (controller.signal.aborted) throw new Error("9Router request timed out");
      if (error instanceof Error && (error.message.startsWith("9Router returned HTTP ") ||
          error.message.startsWith("9Router response exceeds "))) throw error;
      throw new Error("Unable to reach the configured 9Router service");
    } finally {
      clearTimeout(timeout);
    }
  }

  private async json(path: string, body?: unknown, maxBytes = MAX_JSON_BYTES): Promise<Record<string, unknown>> {
    const { bytes } = await this.request(path, {
      method: body === undefined ? "GET" : "POST",
      ...(body === undefined ? {} : {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    }, maxBytes);
    try {
      return object(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      throw new Error("9Router returned an invalid JSON response");
    }
  }

  async listModels(kind: NineRouterModelKind): Promise<string[]> {
    const payload = await this.json(`/models/${kind}`);
    if (!Array.isArray(payload.data) || payload.data.length > 500) {
      throw new Error("9Router returned an invalid model catalogue");
    }
    const ids: string[] = [];
    for (const item of payload.data) {
      const entry = object(item);
      if (typeof entry.id !== "string" || !entry.id.trim() || entry.id.length > 200) {
        throw new Error("9Router returned an invalid model catalogue");
      }
      if (!ids.includes(entry.id)) ids.push(entry.id);
    }
    return ids;
  }

  async generateImage(input: {
    model: string;
    prompt: string;
    size?: string;
    quality?: "standard" | "hd";
    responseFormat?: "url" | "b64_json";
  }): Promise<NineRouterImageResult[]> {
    if (!input.model.trim() || !input.prompt.trim() || input.prompt.length > MAX_PROMPT_LENGTH) {
      throw new Error("A valid image model and prompt are required");
    }
    const payload = await this.json("/images/generations", {
      model: input.model,
      prompt: input.prompt,
      n: 1,
      ...(input.size ? { size: input.size } : {}),
      ...(input.quality ? { quality: input.quality } : {}),
      response_format: input.responseFormat ?? "url",
    }, MAX_MEDIA_BYTES);
    if (!Array.isArray(payload.data) || payload.data.length < 1 || payload.data.length > 4) {
      throw new Error("9Router returned an invalid image response");
    }
    return payload.data.map((value) => {
      const item = object(value);
      const url = typeof item.url === "string" && item.url.startsWith("https://") ? item.url : undefined;
      const b64 = typeof item.b64_json === "string" && item.b64_json.length <= 20_000_000 ? item.b64_json : undefined;
      if (!url && !b64) throw new Error("9Router returned an invalid image response");
      return { ...(url ? { url } : {}), ...(b64 ? { b64_json: b64 } : {}) };
    });
  }

  async createEmbeddings(model: string, input: string | string[], dimensions?: number): Promise<NineRouterEmbedding[]> {
    const values = Array.isArray(input) ? input : [input];
    if (!model.trim() || values.length < 1 || values.length > 128 ||
      values.some((value) => typeof value !== "string" || !value.trim() || value.length > 20_000)) {
      throw new Error("Embedding input must contain 1 to 128 non-empty text values of at most 20000 characters");
    }
    if (dimensions !== undefined && (!Number.isSafeInteger(dimensions) || dimensions < 1 || dimensions > 8192)) {
      throw new Error("Embedding dimensions must be between 1 and 8192");
    }
    const payload = await this.json("/embeddings", {
      model,
      input: Array.isArray(input) ? input : input,
      ...(dimensions ? { dimensions } : {}),
    });
    if (!Array.isArray(payload.data) || payload.data.length !== values.length) {
      throw new Error("9Router returned an invalid embedding response");
    }
    return payload.data.map((value, index) => {
      const item = object(value);
      if (!Array.isArray(item.embedding) || item.embedding.length < 1 || item.embedding.length > 8192 ||
        !item.embedding.every((number) => typeof number === "number" && Number.isFinite(number))) {
        throw new Error("9Router returned an invalid embedding response");
      }
      return { index: Number.isSafeInteger(item.index) ? Number(item.index) : index, embedding: item.embedding as number[] };
    });
  }

  async synthesizeSpeech(model: string, input: string): Promise<{ bytes: Uint8Array; contentType: string }> {
    if (!model.trim() || !input.trim() || input.length > 12_000) {
      throw new Error("A valid speech model and input text are required");
    }
    const { response, bytes } = await this.request("/audio/speech?response_format=mp3", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "audio/*" },
      body: JSON.stringify({ model, input }),
    }, MAX_MEDIA_BYTES);
    const contentType = response.headers.get("content-type") ?? "audio/mpeg";
    if (!contentType.startsWith("audio/") && contentType !== "application/octet-stream") {
      throw new Error("9Router returned an invalid audio response");
    }
    return { bytes, contentType };
  }

  async transcribeAudio(
    model: string,
    file: Blob,
    filename: string,
    language?: string,
    prompt?: string,
  ): Promise<{ text: string }> {
    if (!model.trim() || file.size < 1 || file.size > MAX_MEDIA_BYTES || !/^[\w.-]{1,128}$/.test(filename)) {
      throw new Error("Audio file or transcription model is invalid or exceeds the 25 MB limit");
    }
    const form = new FormData();
    form.append("model", model);
    form.append("file", file, filename);
    if (language && /^[a-z]{2,3}(-[A-Z]{2})?$/.test(language)) form.append("language", language);
    if (prompt && prompt.length <= 2_000) form.append("prompt", prompt);
    const { bytes } = await this.request("/audio/transcriptions", { method: "POST", body: form }, MAX_JSON_BYTES);
    let payload: Record<string, unknown>;
    try {
      payload = object(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      throw new Error("9Router returned an invalid transcription response");
    }
    if (typeof payload.text !== "string") throw new Error("9Router returned an invalid transcription response");
    return { text: payload.text };
  }

  async searchWeb(input: {
    model: string;
    query: string;
    maxResults?: number;
    searchType?: "web" | "news" | "x";
    country?: string;
    language?: string;
    timeRange?: string;
  }): Promise<{ results: NineRouterWebSearchResult[]; answer?: string | null }> {
    if (!input.model.trim() || !input.query.trim() || input.query.length > 2_000) {
      throw new Error("A valid web-search model and query are required");
    }
    const maxResults = input.maxResults ?? 5;
    if (!Number.isSafeInteger(maxResults) || maxResults < 1 || maxResults > 20) {
      throw new Error("Web-search maxResults must be between 1 and 20");
    }
    const payload = await this.json("/search", {
      model: input.model,
      query: input.query,
      max_results: maxResults,
      search_type: input.searchType ?? "web",
      ...(input.country ? { country: input.country } : {}),
      ...(input.language ? { language: input.language } : {}),
      ...(input.timeRange ? { time_range: input.timeRange } : {}),
    });
    if (!Array.isArray(payload.results) || payload.results.length > 100) {
      throw new Error("9Router returned an invalid web-search response");
    }
    const results = payload.results.map((value) => {
      const item = object(value);
      return {
        ...(typeof item.title === "string" ? { title: item.title } : {}),
        ...(typeof item.url === "string" && item.url.startsWith("https://") ? { url: item.url } : {}),
        ...(typeof item.snippet === "string" ? { snippet: item.snippet } : {}),
        ...(typeof item.content === "string" ? { content: item.content } : {}),
        ...(typeof item.position === "number" ? { position: item.position } : {}),
        ...(typeof item.score === "number" ? { score: item.score } : {}),
      };
    });
    return { results, ...(typeof payload.answer === "string" || payload.answer === null ? { answer: payload.answer as string | null } : {}) };
  }

  async createVideo(input: {
    model?: string;
    prompt: string;
    duration?: number;
    aspectRatio?: "16:9" | "9:16" | "1:1" | "4:3" | "3:4" | "3:2" | "2:3";
    resolution?: "480p" | "720p" | "1080p";
  }): Promise<NineRouterVideoJob> {
    if (!input.prompt.trim() || input.prompt.length > MAX_PROMPT_LENGTH) {
      throw new Error("A valid video prompt is required");
    }
    if (input.duration !== undefined && (!Number.isSafeInteger(input.duration) || input.duration < 1 || input.duration > 60)) {
      throw new Error("Video duration must be between 1 and 60 seconds");
    }
    const { response, bytes } = await this.request("/videos/generations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(input.model ? { model: input.model } : {}),
        prompt: input.prompt,
        ...(input.duration ? { duration: input.duration } : {}),
        ...(input.aspectRatio ? { aspect_ratio: input.aspectRatio } : {}),
        ...(input.resolution ? { resolution: input.resolution } : {}),
      }),
    });
    const payload = object(JSON.parse(new TextDecoder().decode(bytes)));
    if (typeof payload.request_id !== "string" || !/^[\w-]{1,200}$/.test(payload.request_id)) {
      throw new Error("9Router returned an invalid video job response");
    }
    const connectionId = response.headers.get("x-9router-connection-id");
    if (!connectionId || connectionId.length > 256) {
      throw new Error("9Router video job response did not include a valid connection ID");
    }
    return { requestId: payload.request_id, connectionId };
  }

  async getVideo(requestId: string, connectionId: string): Promise<NineRouterVideoStatus> {
    if (!/^[\w-]{1,200}$/.test(requestId)) throw new Error("Invalid 9Router video request ID");
    const { bytes } = await this.request(`/videos/${encodeURIComponent(requestId)}`, {
      method: "GET",
      headers: { "x-connection-id": connectionId },
    });
    const payload = object(JSON.parse(new TextDecoder().decode(bytes)));
    if (!["pending", "processing", "done", "failed"].includes(String(payload.status))) {
      throw new Error("9Router returned an invalid video status");
    }
    const video = payload.video === undefined ? undefined : object(payload.video);
    const error = payload.error === undefined ? undefined : object(payload.error);
    return {
      status: payload.status as NineRouterVideoStatus["status"],
      ...(typeof payload.progress === "number" ? { progress: payload.progress } : {}),
      ...(video ? { video: {
        ...(typeof video.url === "string" && video.url.startsWith("https://") ? { url: video.url } : {}),
        ...(typeof video.duration === "number" ? { duration: video.duration } : {}),
      } } : {}),
      ...(error ? { error: {
        ...(typeof error.code === "string" ? { code: error.code } : {}),
        ...(typeof error.message === "string" ? { message: error.message } : {}),
      } } : {}),
    };
  }
}
