import { describe, expect, it, vi } from "vitest";
import {
  AgnesVideoClient,
  AgnesVideoProviderError,
  validateAgnesVideoRequest,
  type AgnesVideoRequest,
} from "../src/agnes-video.js";

const validRequest: AgnesVideoRequest = {
  prompt: "Luxury perfume commercial on an ivory marble pedestal",
  durationSeconds: 10,
  aspectRatio: "9:16",
};

describe("ZEEMARK Agnes video integration", () => {
  it("normalizes a valid 10-second vertical request for the upstream engine", () => {
    expect(validateAgnesVideoRequest(validRequest)).toMatchObject({
      prompt: validRequest.prompt,
      durationSeconds: 10,
      aspectRatio: "9:16",
      width: 720,
      height: 1280,
      videoSize: "720P",
    });
  });

  it("normalizes a horizontal request to 1280 by 720", () => {
    expect(validateAgnesVideoRequest({ ...validRequest, aspectRatio: "16:9" })).toMatchObject({
      width: 1280,
      height: 720,
    });
  });

  it("rejects empty prompts and prompts beyond the upstream limit", () => {
    expect(() => validateAgnesVideoRequest({ ...validRequest, prompt: "  " })).toThrow(
      "Video prompt is required",
    );
    expect(() => validateAgnesVideoRequest({ ...validRequest, prompt: "x".repeat(5001) })).toThrow(
      "Video prompt must be 5000 characters or fewer",
    );
  });

  it("rejects unsupported durations and aspect ratios before calling the provider", () => {
    expect(() => validateAgnesVideoRequest({ ...validRequest, durationSeconds: 7 })).toThrow(
      "Unsupported video duration",
    );
    expect(() => validateAgnesVideoRequest({ ...validRequest, aspectRatio: "1:1" as "16:9" })).toThrow(
      "Unsupported video aspect ratio",
    );
  });

  it("submits multipart generation parameters and returns the upstream task id", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ task_id: "task-123" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new AgnesVideoClient({ baseUrl: "https://agnes.internal", fetchImpl });

    await expect(client.createTask(validRequest)).resolves.toEqual({ taskId: "task-123" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://agnes.internal/api/tasks/simple");
    expect(init.method).toBe("POST");
    const body = init.body as FormData;
    expect(body.get("prompt")).toBe(validRequest.prompt);
    expect(body.get("mode")).toBe("t2v");
    expect(body.get("duration")).toBe("10");
    expect(body.get("video_width")).toBe("720");
    expect(body.get("video_height")).toBe("1280");
    expect(body.get("video_size")).toBe("720P");
  });

  it("polls task status and creates a task-scoped video download URL", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ task_id: "task-123", status: "completed" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const client = new AgnesVideoClient({ baseUrl: "https://agnes.internal", fetchImpl });

    await expect(client.getTask("task-123")).resolves.toEqual({
      taskId: "task-123",
      status: "completed",
    });
    expect(client.getVideoUrl("task-123")).toBe(
      "https://agnes.internal/api/video/task-123",
    );
  });

  it("does not retry a generation POST or expose upstream response bodies in errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("secret diagnostic body", { status: 500 }),
    );
    const client = new AgnesVideoClient({ baseUrl: "https://agnes.internal", fetchImpl });

    await expect(client.createTask(validRequest)).rejects.toBeInstanceOf(AgnesVideoProviderError);
    await expect(client.createTask(validRequest)).rejects.toThrow("upstream returned HTTP 500");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects non-HTTPS remote service URLs", () => {
    expect(() => new AgnesVideoClient({ baseUrl: "http://agnes.example.com" })).toThrow(
      "HTTPS is required for remote video services",
    );
  });
});
