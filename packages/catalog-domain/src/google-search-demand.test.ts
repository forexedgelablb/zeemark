import { describe, expect, it } from "vitest";
import { mapGoogleKeywordIdea, normalizeGoogleKeyword, type GoogleDemandContext } from "./google-search-demand.js";

const context: GoogleDemandContext = {
  countryCode: "LB",
  languageCode: "ar",
  languageCriterionId: 1019,
  geoTargetResource: "geoTargetConstants/verified-lebanon-id",
  metricWindowStart: "2025-12-01",
  metricWindowEnd: "2026-11-30",
  seedKeywords: ["مكياج لبنان", "makeup lebanon"],
  masterProductId: "8a2f3a22-1234-4234-8234-123456789abc",
  categoryKey: "cosmetics",
  apiVersion: "v26",
  requestId: "request-123",
};

describe("Google Search demand evidence mapping", () => {
  it("normalizes whitespace and Unicode without changing the source text", () => {
    expect(normalizeGoogleKeyword("  Makeup   Lebanon  ")).toBe("makeup lebanon");
  });

  it("stores absolute Keyword Planner volume with full provenance", () => {
    const row = mapGoogleKeywordIdea({
      text: "مكياج لبنان",
      keywordIdeaMetrics: {
        avgMonthlySearches: "1200",
        monthlySearchVolumes: [{ year: 2026, month: "NOVEMBER", monthlySearches: "1300" }],
        competition: "MEDIUM",
        competitionIndex: 42,
      },
    }, context);

    expect(row).toMatchObject({
      country_code: "LB",
      master_product_id: context.masterProductId,
      source_provider: "google_ads_keyword_planner",
      metric_type: "average_monthly_searches",
      average_monthly_searches: 1200,
      monthly_search_volumes: [{ year: 2026, month: "NOVEMBER", monthly_searches: 1300 }],
      trend_index: null,
      geo_target_resource: context.geoTargetResource,
      verification_status: "estimated",
    });
  });

  it("does not attach related keyword variants to a product automatically", () => {
    const row = mapGoogleKeywordIdea({
      text: "best makeup shops in lebanon",
      keywordIdeaMetrics: { avgMonthlySearches: 500 },
    }, context);

    expect(row?.master_product_id).toBeNull();
  });

  it("keeps monthly volumes when the provider omits its average", () => {
    const row = mapGoogleKeywordIdea({
      text: "makeup lebanon",
      keywordIdeaMetrics: {
        monthlySearchVolumes: [{ year: 2026, month: "OCTOBER", monthlySearches: 400 }],
      },
    }, context);

    expect(row?.metric_type).toBe("monthly_search_volume");
    expect(row?.average_monthly_searches).toBeNull();
  });

  it("rejects malformed ideas and ideas without measurable search volume", () => {
    expect(mapGoogleKeywordIdea(null, context)).toBeNull();
    expect(mapGoogleKeywordIdea({ text: "x", keywordIdeaMetrics: {} }, context)).toBeNull();
    expect(mapGoogleKeywordIdea({
      text: "makeup lebanon",
      keywordIdeaMetrics: { avgMonthlySearches: -10 },
    }, context)).toBeNull();
  });
});
