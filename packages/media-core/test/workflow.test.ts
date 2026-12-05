import { describe, expect, it } from "vitest";
import {
  createCampaignBrief,
  transitionCampaign,
  type CampaignStatus,
} from "../src/index.js";

describe("ZEEMARK media campaign workflow", () => {
  it("normalizes a valid country-scoped campaign brief", () => {
    const brief = createCampaignBrief({
      id: "  camp-001 ",
      countryCode: "LB",
      name: "Summer Edit",
      objective: "product_launch",
      audience: "Women aged 20-35 in Lebanon",
      productIds: ["sku-1", "sku-2"],
      channels: ["instagram", "tiktok"],
      locale: "en-LB",
      tone: "bold_editorial",
    });

    expect(brief.id).toBe("camp-001");
    expect(brief.name).toBe("Summer Edit");
    expect(brief.productIds).toEqual(["sku-1", "sku-2"]);
  });

  it("rejects a brief without an audience", () => {
    expect(() =>
      createCampaignBrief({
        id: "camp-002",
        countryCode: "LB",
        name: "Summer Edit",
        objective: "product_launch",
        audience: "  ",
        productIds: ["sku-1"],
        channels: ["instagram"],
        locale: "en-LB",
        tone: "bold_editorial",
      }),
    ).toThrow("Campaign audience is required");
  });

  it("rejects duplicate channels and empty product selections", () => {
    const base = {
      id: "camp-003",
      countryCode: "LB" as const,
      name: "Launch",
      objective: "awareness" as const,
      audience: "Lebanon shoppers",
      productIds: ["sku-1"],
      channels: ["instagram", "instagram"] as const,
      locale: "en-LB",
      tone: "premium_minimal" as const,
    };

    expect(() => createCampaignBrief(base)).toThrow("Campaign channels must be unique");
    expect(() => createCampaignBrief({ ...base, channels: ["instagram"], productIds: [] }))
      .toThrow("At least one product is required");
  });

  it("allows production to move into review, but not directly to published", () => {
    expect(transitionCampaign("in_production", "submit_for_review")).toBe("ready_for_review");
    expect(() => transitionCampaign("in_production", "publish")).toThrow(
      "Campaign must be approved before publishing",
    );
  });

  it("requires approval before scheduling or publishing", () => {
    expect(transitionCampaign("ready_for_review", "approve")).toBe("approved");
    expect(transitionCampaign("approved", "schedule")).toBe("scheduled");
    expect(transitionCampaign("approved", "publish")).toBe("published");
    expect(() => transitionCampaign("ready_for_review", "schedule")).toThrow(
      "Campaign must be approved before scheduling",
    );
  });

  it("does not allow publishing a scheduled campaign without the publish action", () => {
    const statuses: CampaignStatus[] = ["draft", "in_production", "ready_for_review"];
    for (const status of statuses) {
      expect(() => transitionCampaign(status, "publish")).toThrow();
    }
  });
});
