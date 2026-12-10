import { buildCampaignDraft, type CampaignBriefInput } from "./brief.js";

export type MediaCampaignRow = {
  country_code: "LB" | "EG";
  name: string;
  product_reference: string;
  objective: "Awareness" | "Engagement" | "Traffic" | "Conversion";
  audience: string;
  offer: string | null;
  channels: Array<"Instagram" | "Facebook" | "TikTok" | "ZEEMARK homepage" | "Hot Deals">;
  creative_direction: string;
  status: "draft";
};

export type SavedMediaCampaignRow = {
  id: string;
  created_at: string;
  name: string;
  product_reference: string;
  objective: string;
  audience: string;
  offer: string | null;
  channels: string[];
  creative_direction: string;
};

type StoredPayload = {
  version: 1;
  input: CampaignBriefInput;
};

export type RestoredMediaCampaign = {
  id: string;
  createdAt: string;
  input: CampaignBriefInput;
  draft: ReturnType<typeof buildCampaignDraft>;
};

const objectiveMap: Record<CampaignBriefInput["objective"], MediaCampaignRow["objective"]> = {
  product_launch: "Awareness",
  traffic: "Traffic",
  engagement: "Engagement",
  hot_deal: "Conversion",
  brand_awareness: "Awareness",
};

const channelMap: Record<CampaignBriefInput["channel"], MediaCampaignRow["channels"][number]> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  homepage: "ZEEMARK homepage",
};

function assertBriefFitsSchema(input: CampaignBriefInput): void {
  if (input.productName.trim().length < 1 || input.productName.trim().length > 160) {
    throw new Error("Product name must be between 1 and 160 characters");
  }
  if (input.category.trim().length < 1 || input.category.trim().length > 160) {
    throw new Error("Category must be between 1 and 160 characters");
  }
  if (input.verifiedFacts.trim().length < 1) {
    throw new Error("Verified product facts are required");
  }
}

export function toMediaCampaignRow(
  input: CampaignBriefInput,
  countryCode: "LB" | "EG",
): MediaCampaignRow {
  if (countryCode !== "LB" && countryCode !== "EG") throw new Error("Unsupported ZEEMARK country");
  assertBriefFitsSchema(input);
  const title = buildCampaignDraft(input).title;
  if (title.trim().length < 2 || title.trim().length > 100) {
    throw new Error("Campaign title must be between 2 and 100 characters");
  }

  if (offer.length > 160) throw new Error("Campaign offer must be 160 characters or fewer");

  const payload: StoredPayload = { version: 1, input };
  const creativeDirection = JSON.stringify(payload);
  if (creativeDirection.length > 2000) {
    throw new Error("Campaign brief is too long to fit the current ZEEMARK database field");
  }

  const offer = [
    input.price.trim() ? "Price: " + input.price.trim() : "",
    input.discount.trim() ? "Offer: " + input.discount.trim() : "",
  ].filter(Boolean).join(" | ");

  return {
    country_code: countryCode,
    name: title,
    product_reference: input.productName.trim(),
    objective: objectiveMap[input.objective],
    audience: input.category.trim(),
    offer: offer || null,
    channels: [channelMap[input.channel]],
    creative_direction: creativeDirection,
    status: "draft",
  };
}

export function fromMediaCampaignRow(row: SavedMediaCampaignRow): RestoredMediaCampaign {
  let payload: unknown;
  try {
    payload = JSON.parse(row.creative_direction);
  } catch {
    throw new Error("Campaign record is missing its saved brief payload");
  }

  if (!payload || typeof payload !== "object" || (payload as StoredPayload).version !== 1
    || !(payload as StoredPayload).input || typeof (payload as StoredPayload).input !== "object") {
    throw new Error("Campaign record is missing its saved brief payload");
  }

  const input = (payload as StoredPayload).input;
  const draft = buildCampaignDraft(input);
  const expectedObjective = objectiveMap[input.objective];
  const expectedChannel = channelMap[input.channel];
  if (!expectedObjective || !expectedChannel || row.objective !== expectedObjective || !row.channels.includes(expectedChannel)) {
    throw new Error("Saved campaign enum fields do not match the stored brief");
  }
  if (draft.title !== row.name || input.productName.trim() !== row.product_reference) {
    throw new Error("Saved campaign fields do not match the stored brief");
  }

  return { id: row.id, createdAt: row.created_at, input, draft };
}
