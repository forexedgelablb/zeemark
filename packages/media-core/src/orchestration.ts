import type { CampaignBrief, MediaChannel } from "./index.js";

export type MediaAgentRole =
  | "media_orchestrator"
  | "growth_strategist"
  | "creative_director"
  | "copywriter_localization"
  | "visual_art_director"
  | "video_producer"
  | "brand_guardian";

export type ProductionTaskStatus = "ready" | "blocked";

export interface MediaProductionTask {
  id: string;
  role: MediaAgentRole;
  title: string;
  objective: string;
  dependsOn: MediaAgentRole[];
  deliverable: string;
  status: ProductionTaskStatus;
}

export interface MediaProductionPlan {
  campaignId: string;
  countryCode: CampaignBrief["countryCode"];
  locale: string;
  channels: MediaChannel[];
  productIds: string[];
  tasks: MediaProductionTask[];
  humanApprovalRequired: true;
  externalActionsEnabled: false;
}

const videoChannels: MediaChannel[] = ["instagram", "tiktok", "youtube"];

/**
 * Builds a deterministic task graph for the in-house media specialists.
 *
 * This is an orchestration plan, not an AI execution claim: tasks remain
 * blocked until the preceding work is completed by a configured runtime.
 * External publishing, scheduling and advertising spend are deliberately
 * outside this plan and require separate human-authorized workflows.
 */
export function buildMediaProductionPlan(brief: CampaignBrief): MediaProductionPlan {
  if (!brief.id.trim()) throw new Error("Campaign id is required");
  if (brief.countryCode !== "LB" && brief.countryCode !== "EG") {
    throw new Error("Unsupported campaign country");
  }
  if (!brief.channels.length) throw new Error("At least one campaign channel is required");

  const tasks: MediaProductionTask[] = [
    {
      id: `${brief.id}:media_orchestrator`,
      role: "media_orchestrator",
      title: "Coordinate campaign production",
      objective: "Confirm the brief, assign specialist work and track dependencies.",
      dependsOn: [],
      deliverable: "Country-scoped production checklist and task assignments.",
      status: "ready",
    },
    {
      id: `${brief.id}:growth_strategist`,
      role: "growth_strategist",
      title: "Develop the growth strategy",
      objective: "Define the audience angle, channel strategy, campaign hooks and measurable hypotheses.",
      dependsOn: ["media_orchestrator"],
      deliverable: "Audience insight, channel rationale, hooks and experiment hypotheses.",
      status: "blocked",
    },
    {
      id: `${brief.id}:creative_director`,
      role: "creative_director",
      title: "Develop the creative concept",
      objective: "Turn the approved brief and growth direction into a distinctive campaign idea.",
      dependsOn: ["growth_strategist"],
      deliverable: "Campaign concept, visual narrative and creative direction.",
      status: "blocked",
    },
    {
      id: `${brief.id}:copywriter_localization`,
      role: "copywriter_localization",
      title: "Write and localize campaign copy",
      objective: "Create channel-ready copy in the requested locale without inventing product or offer claims.",
      dependsOn: ["creative_director"],
      deliverable: "Primary copy, headlines, captions, calls to action and localized variants.",
      status: "blocked",
    },
    {
      id: `${brief.id}:visual_art_director`,
      role: "visual_art_director",
      title: "Define the visual production",
      objective: "Create art direction, layouts and image-generation briefs for the selected channels.",
      dependsOn: ["creative_director"],
      deliverable: "Visual references, image prompts, aspect ratios and design specifications.",
      status: "blocked",
    },
  ];

  if (brief.channels.some((channel) => videoChannels.includes(channel))) {
    tasks.push({
      id: `${brief.id}:video_producer`,
      role: "video_producer",
      title: "Develop short-form video concepts",
      objective: "Create video scripts, shot lists, scene direction and editing instructions for video-capable channels.",
      dependsOn: ["creative_director"],
      deliverable: "Reel/Short/TikTok script, storyboard, shot list and edit notes.",
      status: "blocked",
    });
  }

  const creativeDependencies: MediaAgentRole[] = [
    "copywriter_localization",
    "visual_art_director",
    ...(tasks.some((task) => task.role === "video_producer") ? ["video_producer" as const] : []),
  ];

  tasks.push({
    id: `${brief.id}:brand_guardian`,
    role: "brand_guardian",
    title: "Run the brand and product-truth review",
    objective: "Check claims, product accuracy, country fit, rights and creative consistency before human review.",
    dependsOn: creativeDependencies,
    deliverable: "Quality checklist, risk notes and review recommendation.",
    status: "blocked",
  });

  return {
    campaignId: brief.id,
    countryCode: brief.countryCode,
    locale: brief.locale,
    channels: [...brief.channels],
    productIds: [...brief.productIds],
    tasks,
    humanApprovalRequired: true,
    externalActionsEnabled: false,
  };
}
