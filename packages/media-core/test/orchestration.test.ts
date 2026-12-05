import { describe, expect, it } from "vitest";
import { createCampaignBrief } from "../src/index.js";
import { buildMediaProductionPlan } from "../src/orchestration.js";

const brief = createCampaignBrief({
  id: "camp-lb-001",
  countryCode: "LB",
  name: "Summer Edit",
  objective: "product_launch",
  audience: "Style-conscious shoppers in Lebanon",
  productIds: ["product-1"],
  channels: ["instagram", "tiktok"],
  locale: "en-LB",
  tone: "bold_editorial",
});

describe("ZEEMARK media production orchestration", () => {
  it("creates a country-scoped specialist production plan from a validated brief", () => {
    const plan = buildMediaProductionPlan(brief);

    expect(plan.campaignId).toBe("camp-lb-001");
    expect(plan.countryCode).toBe("LB");
    expect(plan.tasks.map((task) => task.role)).toEqual([
      "media_orchestrator",
      "growth_strategist",
      "creative_director",
      "copywriter_localization",
      "visual_art_director",
      "video_producer",
      "brand_guardian",
    ]);
  });

  it("routes specialist work through explicit dependencies before brand review", () => {
    const plan = buildMediaProductionPlan(brief);
    const byRole = Object.fromEntries(plan.tasks.map((task) => [task.role, task]));

    expect(byRole.growth_strategist.dependsOn).toEqual(["media_orchestrator"]);
    expect(byRole.creative_director.dependsOn).toEqual(["growth_strategist"]);
    expect(byRole.copywriter_localization.dependsOn).toEqual(["creative_director"]);
    expect(byRole.visual_art_director.dependsOn).toEqual(["creative_director"]);
    expect(byRole.video_producer.dependsOn).toEqual(["creative_director"]);
    expect(byRole.brand_guardian.dependsOn).toContain("copywriter_localization");
    expect(byRole.brand_guardian.dependsOn).toContain("visual_art_director");
    expect(byRole.brand_guardian.dependsOn).toContain("video_producer");
  });

  it("omits video production when the campaign uses static-only channels", () => {
    const staticBrief = createCampaignBrief({
      ...brief,
      id: "camp-static-001",
      channels: ["pinterest"],
    });

    const plan = buildMediaProductionPlan(staticBrief);
    expect(plan.tasks.some((task) => task.role === "video_producer")).toBe(false);
  });

  it("never creates an autonomous approval, scheduling, publishing or ad-spend task", () => {
    const plan = buildMediaProductionPlan(brief);
    const forbidden = /approve|publish|schedule|ad spend|budget execution/i;

    expect(plan.tasks.every((task) => !forbidden.test(task.title))).toBe(true);
    expect(plan.humanApprovalRequired).toBe(true);
    expect(plan.externalActionsEnabled).toBe(false);
  });

  it("marks downstream work as blocked until its dependencies are completed", () => {
    const plan = buildMediaProductionPlan(brief);
    const strategy = plan.tasks.find((task) => task.role === "growth_strategist");
    const orchestrator = plan.tasks.find((task) => task.role === "media_orchestrator");

    expect(orchestrator?.status).toBe("ready");
    expect(strategy?.status).toBe("blocked");
  });
});
