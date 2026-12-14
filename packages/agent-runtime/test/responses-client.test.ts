import { describe, expect, it } from "vitest";
import { runAgentResponsesTask, AgentResponsesProviderError } from "../src/index.js";

const task = {
  taskId: "task-lb-002",
  countryCode: "LB" as const,
  objective: "Compare public supplier shipping evidence.",
};

describe("ZEEMARK Responses API client", () => {
  it("sends the guarded request to the fixed OpenAI endpoint without logging or exposing the key", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    const result = await runAgentResponsesTask(
      {
        model: "test-model",
        apiKey: "test-secret-key",
        fetcher: async (input, init) => {
          capturedUrl = String(input);
          capturedInit = init;
          return new Response(JSON.stringify({ id: "resp_test", output: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
      task,
    );

    expect(capturedUrl).toBe("https://api.openai.com/v1/responses");
    expect(capturedInit?.method).toBe("POST");
    expect(new Headers(capturedInit?.headers).get("Authorization")).toBe("Bearer test-secret-key");
    const body = JSON.parse(String(capturedInit?.body));
    expect(body.store).toBe(false);
    expect(body.max_output_tokens).toBe(1200);
    expect(result).toEqual({ id: "resp_test", output: [] });
  });

  it("refuses to run without a server-side API key", async () => {
    await expect(
      runAgentResponsesTask(
        { model: "test-model", apiKey: " " },
        task,
      ),
    ).rejects.toThrow("OpenAI API key is not configured");
  });

  it("surfaces provider status without leaking the provider response body", async () => {
    await expect(
      runAgentResponsesTask(
        {
          model: "test-model",
          apiKey: "test-secret-key",
          fetcher: async () => new Response("sensitive provider detail", { status: 429 }),
        },
        task,
      ),
    ).rejects.toMatchObject({
      name: "AgentResponsesProviderError",
      status: 429,
    });
    try {
      await runAgentResponsesTask(
        {
          model: "test-model",
          apiKey: "test-secret-key",
          fetcher: async () => new Response("sensitive provider detail", { status: 429 }),
        },
        task,
      );
    } catch (error) {
      expect(error).toBeInstanceOf(AgentResponsesProviderError);
      expect(String(error)).not.toContain("sensitive provider detail");
    }
  });
});
