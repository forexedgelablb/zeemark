import { describe, expect, it, vi } from "vitest";
import {
  NineRouterClient,
  NineRouterProviderError,
  type NineRouterMessage,
} from "../src/nine-router.js";

const messages: NineRouterMessage[] = [
  { role: "system", content: "Return concise structured campaign copy." },
  { role: "user", content: "Create three campaign hooks for an approved product." },
];

describe("ZEEMARK 9Router text integration", () => {
  it("sends a bounded OpenAI-compatible chat completion through the configured server endpoint", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: "cc/claude-sonnet",
        choices: [{ message: { content: "Hook one\nHook two\nHook three" } }],
        usage: { prompt_tokens: 41, completion_tokens: 22, total_tokens: 63 },
      }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1/",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl,
    });

    await expect(client.complete(messages)).resolves.toEqual({
      content: "Hook one\nHook two\nHook three",
      model: "cc/claude-sonnet",
      usage: { promptTokens: 41, completionTokens: 22, totalTokens: 63 },
    });

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://router.example/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer server-secret");
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "cc/claude-sonnet",
      stream: false,
      max_tokens: 1200,
      messages,
    });
  });

  it("rejects empty or excessive prompts before making a network request", async () => {
    const fetchImpl = vi.fn();
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl,
    });

    await expect(client.complete([])).rejects.toThrow("At least one message is required");
    await expect(client.complete([{ role: "user", content: "x".repeat(12001) }])).rejects.toThrow(
      "Message content exceeds the 12000-character limit",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects an unsafe remote URL and missing server credentials", () => {
    expect(() => new NineRouterClient({
      baseUrl: "http://router.example/v1",
      apiKey: "secret",
      model: "model",
    })).toThrow("HTTPS is required for remote 9Router services");
    expect(() => new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "",
      model: "model",
    })).toThrow("9Router API key is required");
  });

  it("does not expose upstream response bodies or retry a failed paid completion", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("upstream secret details", { status: 502 }),
    );
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl,
    });

    await expect(client.complete(messages)).rejects.toBeInstanceOf(NineRouterProviderError);
    await expect(client.complete(messages)).rejects.toThrow("9Router returned HTTP 502");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed completion payloads", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: ["not", "text"] } }] }), {
        status: 200,
      }),
    );
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl,
    });

    await expect(client.complete(messages)).rejects.toThrow("invalid completion response");
  });
  it("discovers the models enabled for this ZEEMARK server key", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        object: "list",
        data: [{ id: "cc/claude-sonnet" }, { id: "glm/glm-4.7" }, { id: "cc/claude-sonnet" }],
      }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl,
    });

    await expect(client.listModels()).resolves.toEqual([
      "cc/claude-sonnet",
      "glm/glm-4.7",
    ]);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://router.example/v1/models");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer server-secret");
  });

  it("rejects malformed or excessive model catalogues without exposing provider payloads", async () => {
    const malformedFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ name: "missing-id" }] }), { status: 200 }),
    );
    const client = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl: malformedFetch,
    });
    await expect(client.listModels()).rejects.toThrow("invalid model catalogue");

    const oversizedFetch = vi.fn().mockResolvedValue(
      new Response("x".repeat(300_000), { status: 200 }),
    );
    const boundedClient = new NineRouterClient({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      model: "cc/claude-sonnet",
      fetchImpl: oversizedFetch,
    });
    await expect(boundedClient.listModels()).rejects.toThrow("response is too large");
  });

});
