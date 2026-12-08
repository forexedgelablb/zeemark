import { describe, expect, it } from "vitest";
import { buildCampaignDraft, type CampaignBriefInput } from "./brief.js";

const validInput: CampaignBriefInput = {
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

describe("buildCampaignDraft", () => {
  it("creates a channel-sized creative brief and prompt from verified product facts", () => {
    const draft = buildCampaignDraft(validInput);
    expect(draft.title).toContain("Stainless steel necklace");
    expect(draft.creativePrompt).toContain("316L stainless steel; 45 cm chain");
    expect(draft.creativePrompt).toContain("Story for Instagram");
    expect(draft.creativePrompt).toContain("Do not alter the product");
    expect(draft.caption).toContain("15 USD");
  });

  it("does not invent a discount when none is supplied", () => {
    const draft = buildCampaignDraft(validInput);
    expect(draft.caption.toLowerCase()).not.toContain("discount");
    expect(draft.caption).not.toContain("% off");
  });

  it("rejects missing product facts", () => {
    expect(() => buildCampaignDraft({ ...validInput, verifiedFacts: " " }))
      .toThrow("Verified product facts are required");
  });

  it("rejects a discount claim without a supplied discount value", () => {
    expect(() => buildCampaignDraft({ ...validInput, discount: " " , callToAction: "Save 30% now" }))
      .toThrow("Discount claims must include a verified discount value");
  });
});
