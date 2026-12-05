import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaCountryCode = "LB" | "EG";
export type MediaCampaignObjective = "Awareness" | "Engagement" | "Traffic" | "Conversion";
export type MediaCampaignChannel =
  | "Instagram"
  | "Facebook"
  | "TikTok"
  | "ZEEMARK homepage"
  | "Hot Deals";

export interface MediaCampaignDraftInput {
  countryCode: MediaCountryCode;
  name: string;
  productReference: string;
  objective: MediaCampaignObjective;
  audience: string;
  offer?: string;
  channels: string[];
  creativeDirection: string;
}

export interface MediaCampaignDraftRecord {
  country_code: MediaCountryCode;
  name: string;
  product_reference: string;
  objective: MediaCampaignObjective;
  audience: string;
  offer: string | null;
  channels: MediaCampaignChannel[];
  creative_direction: string;
  status: "draft";
}

const supportedChannels: readonly MediaCampaignChannel[] = [
  "Instagram",
  "Facebook",
  "TikTok",
  "ZEEMARK homepage",
  "Hot Deals",
];

const supportedObjectives: readonly MediaCampaignObjective[] = [
  "Awareness",
  "Engagement",
  "Traffic",
  "Conversion",
];

/** Validates and normalizes a campaign brief before it is persisted. */
export function buildMediaCampaignRecord(
  input: MediaCampaignDraftInput,
): MediaCampaignDraftRecord {
  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported ZEEMARK country");
  }

  const name = input.name.trim();
  if (!name) throw new Error("Campaign name is required");
  if (name.length > 100) throw new Error("Campaign name must be 100 characters or fewer");

  const productReference = input.productReference.trim();
  if (!productReference) throw new Error("Product or category reference is required");
  if (productReference.length > 160) {
    throw new Error("Product or category reference must be 160 characters or fewer");
  }

  if (!supportedObjectives.includes(input.objective)) {
    throw new Error("Unsupported campaign objective");
  }

  const audience = input.audience.trim();
  if (!audience) throw new Error("Target audience is required");
  if (audience.length > 160) throw new Error("Target audience must be 160 characters or fewer");

  if (!Array.isArray(input.channels) || input.channels.length === 0) {
    throw new Error("Choose at least one supported campaign channel");
  }

  const channels = [...new Set(input.channels)];
  for (const channel of channels) {
    if (!supportedChannels.includes(channel as MediaCampaignChannel)) {
      throw new Error("Unsupported campaign channel");
    }
  }

  const creativeDirection = input.creativeDirection.trim();
  if (!creativeDirection) throw new Error("Creative direction is required");
  if (creativeDirection.length > 2000) {
    throw new Error("Creative direction must be 2000 characters or fewer");
  }

  const offer = input.offer?.trim() || null;
  if (offer && offer.length > 160) throw new Error("Offer must be 160 characters or fewer");

  return {
    country_code: input.countryCode,
    name,
    product_reference: productReference,
    objective: input.objective,
    audience,
    offer,
    channels: channels as MediaCampaignChannel[],
    creative_direction: creativeDirection,
    status: "draft",
  };
}

/** Saves an internal campaign draft; database RLS enforces staff and country access. */
export async function saveMediaCampaignDraft(
  client: SupabaseClient,
  input: MediaCampaignDraftInput,
): Promise<{ id: string }> {
  const record = buildMediaCampaignRecord(input);
  const { data, error } = await client
    .from("media_campaigns")
    .insert(record)
    .select("id")
    .single();

  if (error) throw error;
  if (!data?.id) throw new Error("Campaign was not saved");
  return { id: data.id as string };
}

export interface MediaCampaignSummary {
  id: string;
  name: string;
  product_reference: string;
  objective: MediaCampaignObjective;
  audience: string;
  offer: string | null;
  channels: MediaCampaignChannel[];
  status: "draft" | "in_review" | "approved" | "rejected" | "archived";
  created_at: string;
}

/** Lists the latest staff-visible campaign briefs for the selected country. */
export async function listMediaCampaignDrafts(
  client: SupabaseClient,
  countryCode: MediaCountryCode,
): Promise<MediaCampaignSummary[]> {
  const { data, error } = await client
    .from("media_campaigns")
    .select("id,name,product_reference,objective,audience,offer,channels,status,created_at")
    .eq("country_code", countryCode)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw error;
  return (data ?? []) as MediaCampaignSummary[];
}
