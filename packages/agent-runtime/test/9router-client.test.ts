import { describe, expect, it, vi } from "vitest";
import {
  run9RouterChatCompletionTask,
  NineRouterProviderError,
} from "../src/index.js";

const task = {
  taskId: "task-123",
  countryCode: "LB" as const,
  objective: "Research supplier shipping options",
  roleId: "supplier-sourcing-analyst",
  roleInstructions: "Verify shipping evidence and do not invent delivery claims.",
};

describe("run9RouterChatCompletionTask", () => {
  it("sends a bounded country-scoped Chat Completions request to the local router", async () => {
    const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("local-model");
      expect(body.stream).toBe(false);
      expect(body.max_tokens).toBe(1200);
      expect(body.messages.at(-1).content).toContain("Country: LB");
      expect(body.messages[0].content).toContain("Specialist instructions:");
      expect(body.messages[0].content).toContain("Verify shipping evidence");
      return new Response(JSON.stringify({
        choices: [{ message: { role: "assistant", content: "Evidence-led result" } }],
      }), { status: 200 });
    });

    const result = await run9RouterChatCompletionTask({
      model: "local-model",
      fetcher: fetcher as typeof fetch,
    }, task);

    expect(result).toBe("Evidence-led result");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects non-loopback router URLs to prevent server-side request forgery", async () => {
    await expect(run9RouterChatCompletionTask({
      model: "local-model",
      baseUrl: "https://example.com/v1",
      fetcher: vi.fn() as unknown as typeof fetch,
    }, task)).rejects.toThrow("9Router base URL must use the local loopback endpoint");
  });

  it("does not retry or expose provider response bodies on errors", async () => {
    const fetcher = vi.fn(async () => new Response("secret provider detail", { status: 429 }));
    await expect(run9RouterChatCompletionTask({
      model: "local-model",
      fetcher: fetcher as unknown as typeof fetch,
    }, task)).rejects.toBeInstanceOf(NineRouterProviderError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed provider responses", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 }));
    await expect(run9RouterChatCompletionTask({
      model: "local-model",
      fetcher: fetcher as unknown as typeof fetch,
    }, task)).rejects.toThrow("9Router returned an invalid Chat Completions response");
  });
});
