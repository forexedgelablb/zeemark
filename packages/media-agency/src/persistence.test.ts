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
  it("maps the brief to the canonical database enums and field limits", () => {
    const row = toMediaCampaignRow(input, "LB");
    expect(row.country_code).toBe("LB");
    expect(row.product_reference).toBe(input.productName);
    expect(row.objective).toBe("Awareness");
    expect(row.channels).toEqual(["Instagram"]);
    expect(row.audience).toBe(input.category);
    expect(row.creative_direction.length).toBeLessThanOrEqual(2000);
    expect(JSON.parse(row.creative_direction)).toEqual({ version: 1, input });
    expect(row.status).toBe("draft");
  });

  it("rebuilds the generated creative from the saved brief on restore", () => {
    const row = toMediaCampaignRow(input, "LB");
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
    expect(restored.draft).toEqual(buildCampaignDraft(input));
  });

  it("rejects malformed or legacy payloads instead of inventing a brief", () => {
    expect(() => fromMediaCampaignRow({
      id: "campaign-legacy",
      created_at: "2026-12-08T00:00:00.000Z",
      name: "Legacy",
      product_reference: "item",
      objective: "launch",
      audience: "all",
      offer: null,
      channels: ["Instagram"],
      creative_direction: "free text",
    })).toThrow("Campaign record is missing its saved brief payload");
  });

  it("rejects a brief that exceeds the current database storage limit", () => {
    expect(() => toMediaCampaignRow({ ...input, verifiedFacts: "x".repeat(2500) }, "LB"))
      .toThrow("Campaign brief is too long to fit the current ZEEMARK database field");
  });

  it("rejects unsupported country codes at the type boundary", () => {
    expect(() => toMediaCampaignRow(input, "US" as never)).toThrow();
  });
});
