import { describe, expect, it } from "vitest";
import { buildCampaignDraft, type CampaignBriefInput } from "./brief.js";
import { toMediaCampaignRow, fromMediaCampaignRow } from "./persistence.js";

const input: CampaignBriefInput = {
  productName: "Stainless steel necklace",
  category: "Jewelry & Bijouterie",
  verifiedFacts: "316L stainless steel; 45 cm chain",
  objective: "product_launch",
  channel: "instagram",
  format: "story",
  tone: "premium",
  language: "en",
  callToAction: "Shop now",
  price: "15 USD",
  discount: "",
};

describe("media campaign persistence", () => {
  it("maps the complete brief and generated draft to the existing database columns", () => {
    const draft = buildCampaignDraft(input);
    const row = toMediaCampaignRow(input, draft, "LB");
    expect(row.country_code).toBe("LB");
    expect(row.product_reference).toBe(input.productName);
    expect(row.channels).toEqual(["instagram"]);
    expect(row.creative_direction).toContain('"verifiedFacts":"316L stainless steel; 45 cm chain"');
    expect(JSON.parse(row.creative_direction).draft.creativePrompt).toBe(draft.creativePrompt);
  });

  it("restores the saved brief and generated output from a database record", () => {
    const draft = buildCampaignDraft(input);
    const row = toMediaCampaignRow(input, draft, "LB");
    const restored = fromMediaCampaignRow({
      id: "campaign-1",
      created_at: "2026-12-08T00:00:00.000Z",
      name: row.name,
      product_reference: row.product_reference,
      objective: row.objective,
      audience: row.audience,
      offer: row.offer,
      channels: row.channels,
      creative_direction: row.creative_direction,
    });
    expect(restored.input).toEqual(input);
    expect(restored.draft).toEqual(draft);
  });

  it("rejects legacy or malformed records rather than silently inventing a brief", () => {
    expect(() => fromMediaCampaignRow({
      id: "campaign-legacy",
      created_at: "2026-12-08T00:00:00.000Z",
      name: "Legacy",
      product_reference: "item",
      objective: "launch",
      audience: "all",
      offer: null,
      channels: ["instagram"],
      creative_direction: "free text",
    })).toThrow("Campaign record is missing its saved brief payload");
  });
});
