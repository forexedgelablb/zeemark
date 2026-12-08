import type { CampaignBriefInput, CampaignDraft } from "./brief.js";

export type MediaCampaignRow = {
  country_code: "LB" | "EG";
  name: string;
  product_reference: string;
  objective: string;
  audience: string;
  offer: string | null;
  channels: string[];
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
  draft: CampaignDraft;
};

export type RestoredMediaCampaign = {
  id: string;
  createdAt: string;
  input: CampaignBriefInput;
  draft: CampaignDraft;
};

export function toMediaCampaignRow(
  input: CampaignBriefInput,
  draft: CampaignDraft,
  countryCode: "LB" | "EG",
): MediaCampaignRow {
  const offer = [input.price.trim() ? "Price: " + input.price.trim() : "",
    input.discount.trim() ? "Offer: " + input.discount.trim() : ""]
    .filter(Boolean).join(" | ");

  const payload: StoredPayload = { version: 1, input, draft };
  return {
    country_code: countryCode,
    name: draft.title,
    product_reference: input.productName.trim(),
    objective: input.objective,
    audience: "Not specified in this campaign brief",
    offer: offer || null,
    channels: [input.channel],
    creative_direction: JSON.stringify(payload),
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
    || !(payload as StoredPayload).input || !(payload as StoredPayload).draft) {
    throw new Error("Campaign record is missing its saved brief payload");
  }
  const stored = payload as StoredPayload;
  return {
    id: row.id,
    createdAt: row.created_at,
    input: stored.input,
    draft: stored.draft,
  };
}
