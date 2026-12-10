import { describe, expect, it } from "vitest";
import {
  buildMediaExecutionTasks,
  findNextReadyMediaTask,
  type MediaExecutionTask,
} from "../../../supabase/functions/_shared/media-runtime.js";

describe("ZEEMARK media execution runtime", () => {
  it("creates a country-bound seven-role plan for video channels", () => {
    const tasks = buildMediaExecutionTasks("campaign-1", ["instagram", "tiktok"]);

    expect(tasks.map((task) => task.role)).toEqual([
      "media_orchestrator",
      "growth_strategist",
      "creative_director",
      "copywriter_localization",
      "visual_art_director",
      "video_producer",
      "brand_guardian",
    ]);
    expect(tasks.every((task) => task.status === "pending")).toBe(true);
  });

  it("omits video production for static-only channels", () => {
    const tasks = buildMediaExecutionTasks("campaign-2", ["pinterest"]);
    expect(tasks.some((task) => task.role === "video_producer")).toBe(false);
  });

  it("makes only the first dependency-ready task executable", () => {
    const tasks = buildMediaExecutionTasks("campaign-3", ["instagram"]);
    expect(findNextReadyMediaTask(tasks)?.role).toBe("media_orchestrator");
  });

  it("unblocks creative tasks only after their dependency is completed", () => {
    const tasks = buildMediaExecutionTasks("campaign-4", ["instagram"]).map((task) =>
      task.role === "media_orchestrator" ? { ...task, status: "completed" as const } : task
    );

    expect(findNextReadyMediaTask(tasks)?.role).toBe("growth_strategist");
  });

  it("does not unblock a task when any dependency is incomplete or failed", () => {
    const tasks = buildMediaExecutionTasks("campaign-5", ["instagram"]).map((task) => {
      if (task.role === "media_orchestrator") return { ...task, status: "failed" as const };
      return task;
    });

    expect(findNextReadyMediaTask(tasks)).toBeNull();
  });

  it("returns no task when all specialist tasks are complete", () => {
    const tasks = buildMediaExecutionTasks("campaign-6", ["instagram"]).map((task) => ({
      ...task,
      status: "completed" as const,
    }));

    expect(findNextReadyMediaTask(tasks)).toBeNull();
  });

  it("rejects unsupported channels and empty campaign identifiers", () => {
    expect(() => buildMediaExecutionTasks("", ["instagram"])).toThrow("Campaign id is required");
    expect(() => buildMediaExecutionTasks("campaign-7", ["unknown"] as never)).toThrow("Unsupported channel");
  });

  it("does not run completed or already-running tasks again", () => {
    const tasks = buildMediaExecutionTasks("campaign-8", ["instagram"]).map((task) =>
      task.role === "media_orchestrator" ? { ...task, status: "running" as const } : task
    );

    expect(findNextReadyMediaTask(tasks)).toBeNull();
  });
});
