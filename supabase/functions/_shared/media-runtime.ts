export type MediaExecutionRole =
  | "media_orchestrator"
  | "growth_strategist"
  | "creative_director"
  | "copywriter_localization"
  | "visual_art_director"
  | "video_producer"
  | "brand_guardian";

export type MediaExecutionStatus = "pending" | "running" | "completed" | "failed";

export interface MediaExecutionTask {
  task_key: string;
  role: MediaExecutionRole;
  title: string;
  objective: string;
  dependencies: string[];
  status: MediaExecutionStatus;
}

const supportedChannels = ["instagram", "facebook", "tiktok", "youtube", "pinterest"] as const;
type SupportedChannel = (typeof supportedChannels)[number];

export function buildMediaExecutionTasks(
  campaignId: string,
  channels: string[],
): MediaExecutionTask[] {
  if (typeof campaignId !== "string" || !campaignId.trim()) {
    throw new Error("Campaign id is required");
  }
  if (!Array.isArray(channels) || channels.length === 0) {
    throw new Error("At least one campaign channel is required");
  }
  if (channels.some((channel) => !supportedChannels.includes(channel as SupportedChannel))) {
    throw new Error("Unsupported channel");
  }

  const tasks: MediaExecutionTask[] = [
    {
      task_key: "media_orchestrator",
      role: "media_orchestrator",
      title: "Coordinate campaign production",
      objective: "Turn the approved campaign brief into a practical production plan and identify missing information.",
      dependencies: [],
      status: "pending",
    },
    {
      task_key: "growth_strategist",
      role: "growth_strategist",
      title: "Develop the growth strategy",
      objective: "Define audience positioning, channel strategy, campaign hooks and measurable hypotheses.",
      dependencies: ["media_orchestrator"],
      status: "pending",
    },
    {
      task_key: "creative_director",
      role: "creative_director",
      title: "Develop the creative concept",
      objective: "Create a distinctive campaign idea, narrative and creative direction from the approved brief.",
      dependencies: ["growth_strategist"],
      status: "pending",
    },
    {
      task_key: "copywriter_localization",
      role: "copywriter_localization",
      title: "Write and localize campaign copy",
      objective: "Create channel-ready headlines, captions, calls to action and localized variants.",
      dependencies: ["creative_director"],
      status: "pending",
    },
    {
      task_key: "visual_art_director",
      role: "visual_art_director",
      title: "Direct the visual production",
      objective: "Create image concepts, prompts, layouts, formats and art-direction specifications.",
      dependencies: ["creative_director"],
      status: "pending",
    },
  ];

  if (channels.some((channel) => ["instagram", "tiktok", "youtube"].includes(channel))) {
    tasks.push({
      task_key: "video_producer",
      role: "video_producer",
      title: "Develop short-form video concepts",
      objective: "Create video scripts, storyboards, shot lists and editing instructions.",
      dependencies: ["creative_director"],
      status: "pending",
    });
  }

  tasks.push({
    task_key: "brand_guardian",
    role: "brand_guardian",
    title: "Review brand and product truth",
    objective: "Check factual product claims, country fit, rights, tone and consistency before human review.",
    dependencies: [
      "copywriter_localization",
      "visual_art_director",
      ...(tasks.some((task) => task.role === "video_producer") ? ["video_producer"] : []),
    ],
    status: "pending",
  });

  return tasks.map((task) => ({ ...task, task_key: task.task_key }));
}

export function findNextReadyMediaTask<T extends MediaExecutionTask>(
  tasks: T[],
): T | null {
  const byKey = new Map(tasks.map((task) => [task.task_key, task]));
  return tasks.find((task) =>
    task.status === "pending" &&
    task.dependencies.every((dependency) => byKey.get(dependency)?.status === "completed")
  ) ?? null;
}
