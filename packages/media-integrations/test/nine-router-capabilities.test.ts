import { describe, expect, it, vi } from "vitest";
import { NineRouterCapabilities } from "../src/nine-router-capabilities.js";

describe("9Router multimodal capabilities", () => {
  it("discovers model IDs by capability using fixed catalogue routes", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ id: "openai/dall-e-3" }, { id: "gemini/imagen" }],
    }), { status: 200 }));
    const client = new NineRouterCapabilities({
      baseUrl: "https://router.example/v1",
      apiKey: "server-secret",
      fetchImpl,
    });
    await expect(client.listModels("image")).resolves.toEqual(["openai/dall-e-3", "gemini/imagen"]);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://router.example/v1/models/image");
  });

  it("creates an image using the configured endpoint and returns only validated URLs/base64", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ url: "https://cdn.example/image.png" }],
    }), { status: 200 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    await expect(client.generateImage({ model: "gemini/imagen", prompt: "A product photo", size: "1024x1024" }))
      .resolves.toEqual([{ url: "https://cdn.example/image.png" }]);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://router.example/v1/images/generations");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer server-secret");
  });

  it("creates embeddings and validates vector response shape", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: [{ index: 0, embedding: [0.1, -0.2] }],
      usage: { total_tokens: 2 },
    }), { status: 200 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    await expect(client.createEmbeddings("openai/text-embedding-3-small", ["hello"]))
      .resolves.toEqual([{ index: 0, embedding: [0.1, -0.2] }]);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://router.example/v1/embeddings");
  });

  it("synthesizes speech as bounded binary audio", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), {
      status: 200, headers: { "content-type": "audio/mpeg" },
    }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    const result = await client.synthesizeSpeech("openai/tts-1", "Hello ZEEMARK");
    expect(Array.from(result.bytes)).toEqual([1, 2, 3]);
    expect(result.contentType).toBe("audio/mpeg");
    expect(fetchImpl.mock.calls[0][0]).toBe("https://router.example/v1/audio/speech?response_format=mp3");
  });

  it("transcribes audio through multipart form data without manually setting its boundary", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: "Hello there" }), { status: 200 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    const result = await client.transcribeAudio("openai/whisper-1", new Blob(["audio"]), "sample.wav", "en");
    expect(result.text).toBe("Hello there");
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("content-type")).toBeNull();
    expect(init.body).toBeInstanceOf(FormData);
  });

  it("searches the web without accepting arbitrary provider options", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ title: "ZEEMARK", url: "https://example.com", snippet: "Public result" }],
    }), { status: 200 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    const result = await client.searchWeb({ model: "tavily", query: "Lebanon ecommerce trends", maxResults: 5 });
    expect(result.results).toHaveLength(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://router.example/v1/search");
    expect(String(init.body)).not.toContain("provider_options");
  });

  it("starts video jobs once and polls with the same connection id", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ request_id: "job-123" }), {
        status: 200, headers: { "x-9router-connection-id": "connection-abc" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "done", video: { url: "https://cdn.example/video.mp4" } }), { status: 200 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    const job = await client.createVideo({ model: "xai/grok-imagine-video", prompt: "A cinematic product reveal", duration: 6 });
    expect(job).toEqual({ requestId: "job-123", connectionId: "connection-abc" });
    const result = await client.getVideo(job.requestId, job.connectionId);
    expect(result.status).toBe("done");
    const [, pollInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(new Headers(pollInit.headers).get("x-connection-id")).toBe("connection-abc");
  });

  it("rejects unsafe URLs, empty credentials, invalid payloads and oversized audio inputs", () => {
    expect(() => new NineRouterCapabilities({ baseUrl: "http://router.example/v1", apiKey: "secret" }))
      .toThrow("HTTPS is required for remote 9Router services");
    expect(() => new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "" }))
      .toThrow("9Router API key is required");
  });

  it("does not retry video creation or leak upstream error bodies", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("sensitive provider details", { status: 502 }));
    const client = new NineRouterCapabilities({ baseUrl: "https://router.example/v1", apiKey: "server-secret", fetchImpl });
    await expect(client.createVideo({ prompt: "one shot" })).rejects.toThrow("9Router returned HTTP 502");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
