export type MediaCountryCode = "LB" | "EG";
export type MediaChannel = "instagram" | "facebook" | "tiktok" | "youtube" | "pinterest";
export type CampaignObjective = "awareness" | "product_launch" | "traffic" | "sales" | "retention";
export type CreativeTone = "premium_minimal" | "bold_editorial" | "playful" | "luxury" | "educational";

export interface CampaignBriefInput {
  id: string;
  countryCode: MediaCountryCode;
  name: string;
  objective: CampaignObjective;
  audience: string;
  productIds: string[];
  channels: MediaChannel[];
  locale: string;
  tone: CreativeTone;
  offer?: string;
  keyMessage?: string;
}

export interface CampaignBrief extends CampaignBriefInput {
  offer: string;
  keyMessage: string;
  productIds: string[];
  channels: MediaChannel[];
}

const supportedChannels: MediaChannel[] = [
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "pinterest",
];

export function createCampaignBrief(input: CampaignBriefInput): CampaignBrief {
  const required: Array<[string, string]> = [
    [input.id, "Campaign id is required"],
    [input.name, "Campaign name is required"],
    [input.audience, "Campaign audience is required"],
    [input.locale, "Campaign locale is required"],
  ];

  for (const [value, message] of required) {
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(message);
    }
  }

  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported campaign country");
  }

  if (!Array.isArray(input.productIds) || input.productIds.length === 0) {
    throw new Error("At least one product is required");
  }

  if (input.productIds.some((id) => typeof id !== "string" || id.trim() === "")) {
    throw new Error("Product ids must be non-empty strings");
  }

  if (!Array.isArray(input.channels) || input.channels.length === 0) {
    throw new Error("At least one campaign channel is required");
  }

  if (new Set(input.channels).size !== input.channels.length) {
    throw new Error("Campaign channels must be unique");
  }

  if (input.channels.some((channel) => !supportedChannels.includes(channel))) {
    throw new Error("Unsupported campaign channel");
  }

  return {
    ...input,
    id: input.id.trim(),
    name: input.name.trim(),
    audience: input.audience.trim(),
    locale: input.locale.trim(),
    offer: input.offer?.trim() ?? "",
    keyMessage: input.keyMessage?.trim() ?? "",
    productIds: [...new Set(input.productIds.map((id) => id.trim()))],
    channels: [...input.channels],
  };
}

export type CampaignStatus =
  | "draft"
  | "in_production"
  | "ready_for_review"
  | "approved"
  | "scheduled"
  | "published"
  | "rejected";

export type CampaignAction =
  | "start_production"
  | "submit_for_review"
  | "approve"
  | "reject"
  | "request_revision"
  | "schedule"
  | "publish";

const transitions: Record<CampaignStatus, Partial<Record<CampaignAction, CampaignStatus>>> = {
  draft: { start_production: "in_production" },
  in_production: { submit_for_review: "ready_for_review" },
  ready_for_review: { approve: "approved", reject: "rejected", request_revision: "in_production" },
  approved: { schedule: "scheduled", publish: "published" },
  scheduled: { publish: "published" },
  published: {},
  rejected: { request_revision: "in_production" },
};

/**
 * Pure campaign state transition. External publishing integrations must call
 * this only after an explicit approval record exists and must remain
 * idempotent at the provider boundary.
 */
export function transitionCampaign(
  current: CampaignStatus,
  action: CampaignAction,
): CampaignStatus {
  const next = transitions[current][action];

  if (next) return next;

  if (action === "publish") {
    throw new Error("Campaign must be approved before publishing");
  }

  if (action === "schedule") {
    throw new Error("Campaign must be approved before scheduling");
  }

  throw new Error(`Action "${action}" is not allowed from campaign status "${current}"`);
}

export interface CreativeAssetRequest {
  campaignId: string;
  countryCode: MediaCountryCode;
  channel: MediaChannel;
  format: "post" | "story" | "reel" | "short_video" | "banner";
  concept: string;
  copyRequired: boolean;
}

export function validateCreativeAssetRequest(request: CreativeAssetRequest): CreativeAssetRequest {
  if (!request.campaignId.trim()) throw new Error("Campaign id is required");
  if (!request.concept.trim()) throw new Error("Creative concept is required");
  if (!supportedChannels.includes(request.channel)) throw new Error("Unsupported creative channel");
  if (request.countryCode !== "LB" && request.countryCode !== "EG") {
    throw new Error("Unsupported creative country");
  }
  return { ...request, campaignId: request.campaignId.trim(), concept: request.concept.trim() };
}
