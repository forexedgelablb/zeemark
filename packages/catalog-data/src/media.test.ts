import { describe, expect, it } from "vitest";
import { buildMediaCampaignRecord } from "./media";

describe("buildMediaCampaignRecord", () => {
  const validInput = {
    countryCode: "LB" as const,
    name: "  Summer Edit  ",
    productReference: "  Linen shirt  ",
    objective: "Awareness" as const,
    audience: "  Value-conscious shoppers  ",
    offer: "  ",
    channels: ["Instagram", "ZEEMARK homepage"],
    creativeDirection: "Lead with a clean, product-led visual.",
  };

  it("normalizes a valid brief into a safe draft record", () => {
    expect(buildMediaCampaignRecord(validInput)).toEqual({
      country_code: "LB",
      name: "Summer Edit",
      product_reference: "Linen shirt",
      objective: "Awareness",
      audience: "Value-conscious shoppers",
      offer: null,
      channels: ["Instagram", "ZEEMARK homepage"],
      creative_direction: "Lead with a clean, product-led visual.",
      status: "draft",
    });
  });

  it("rejects a blank campaign name", () => {
    expect(() => buildMediaCampaignRecord({ ...validInput, name: "   " }))
      .toThrow("Campaign name is required");
  });

  it("rejects a brief without a product or category reference", () => {
    expect(() => buildMediaCampaignRecord({ ...validInput, productReference: " " }))
      .toThrow("Product or category reference is required");
  });

  it("requires at least one supported channel", () => {
    expect(() => buildMediaCampaignRecord({ ...validInput, channels: [] }))
      .toThrow("Choose at least one supported campaign channel");
  });

  it("rejects unsupported channels", () => {
    expect(() => buildMediaCampaignRecord({ ...validInput, channels: ["Unknown"] }))
      .toThrow("Unsupported campaign channel");
  });

  it("rejects invalid country codes", () => {
    expect(() => buildMediaCampaignRecord({ ...validInput, countryCode: "US" as never }))
      .toThrow("Unsupported ZEEMARK country");
  });
});
