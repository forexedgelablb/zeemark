import { describe, expect, it, vi } from "vitest";
import { run9RouterChatCompletionTask } from "../src/index.js";

describe("local 9Router task execution", () => {
  it("sends a non-streaming request only to the loopback router and returns assistant text", async () => {
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("http://127.0.0.1:20128/v1/chat/completions");
      expect(init.method).toBe("POST");
      const body = JSON.parse(String(init.body));
      expect(body.stream).toBe(false);
      expect(body.tools).toBeUndefined();
      return new Response(JSON.stringify({ choices: [{ message: { content: "Draft complete." } }] }), { status: 200 });
    });
    const result = await run9RouterChatCompletionTask(
      { baseUrl: "http://127.0.0.1:20128/v1", model: "verified-local-model", fetcher },
      { objective: "Prepare a supplier qualification checklist", evidenceRequirements: [] },
    );
    expect(result).toBe("Draft complete.");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects non-loopback router endpoints", async () => {
    await expect(run9RouterChatCompletionTask(
      { baseUrl: "https://example.com/v1", model: "model" },
      { objective: "test" },
    )).rejects.toThrow("loopback");
  });

  it("rejects empty model output", async () => {
    await expect(run9RouterChatCompletionTask(
      { baseUrl: "http://127.0.0.1:20128/v1", model: "model", fetcher: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }) },
      { objective: "test" },
    )).rejects.toThrow("empty");
  });
});
