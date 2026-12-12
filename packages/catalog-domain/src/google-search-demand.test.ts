import { describe, expect, it } from "vitest";
import { isCountryGeoTargetConfigured, mapGoogleKeywordIdea, normalizeGoogleKeyword, type GoogleDemandContext } from "./google-search-demand.js";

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


const csvContext = {
  countryCode: "LB" as const,
  languageCode: "ar" as const,
  geoTargetResource: "geoTargetConstants/1234",
  metricWindowStart: "2025-12-01",
  metricWindowEnd: "2026-11-30",
  categoryKey: "cosmetics",
  fileName: "keyword-ideas.csv",
};

describe("Google Keyword Planner CSV import parsing", () => {
  it("parses quoted commas and preserves the keyword text", async () => {
    const { parseGoogleKeywordPlannerCsv } = await import("./google-search-demand.js");
    const result = parseGoogleKeywordPlannerCsv(
      'Keyword,Avg. monthly searches,Competition\r\n"makeup, Lebanon","1,200",Medium\r\n',
      csvContext,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      keyword_text: "makeup, Lebanon",
      average_monthly_searches: 1200,
      metric_type: "average_monthly_searches",
    });
  });

  it("rejects files without the required Google Keyword Planner columns", async () => {
    const { parseGoogleKeywordPlannerCsv } = await import("./google-search-demand.js");
    expect(() => parseGoogleKeywordPlannerCsv("Search term,Volume\nshoes,200\n", csvContext))
      .toThrow("CSV must contain Keyword and Avg. monthly searches columns");
  });

  it("does not turn blank or rounded-range values into fabricated exact volumes", async () => {
    const { parseGoogleKeywordPlannerCsv } = await import("./google-search-demand.js");
    const result = parseGoogleKeywordPlannerCsv(
      'Keyword,Avg. monthly searches\nshoes,\nboots,"1K–10K"\nsandals,250\n',
      csvContext,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].keyword_text).toBe("sandals");
    expect(result.rows[0].average_monthly_searches).toBe(250);
    expect(result.rejected_rows).toBe(2);
  });

  it("rejects malformed CSV quoting instead of silently shifting columns", async () => {
    const { parseGoogleKeywordPlannerCsv } = await import("./google-search-demand.js");
    expect(() => parseGoogleKeywordPlannerCsv('Keyword,Avg. monthly searches\n"shoes,100\n', csvContext))
      .toThrow("CSV contains malformed quoting");
  });
});


describe("country-scoped Google geo-target validation", () => {
  it("accepts only the server-configured geo target for the authenticated country", () => {
    expect(isCountryGeoTargetConfigured("LB", "geoTargetConstants/123", "geoTargetConstants/123")).toBe(true);
    expect(isCountryGeoTargetConfigured("EG", "geoTargetConstants/456", "geoTargetConstants/456")).toBe(true);
  });

  it("rejects a user-supplied target that differs from the server country configuration", () => {
    expect(isCountryGeoTargetConfigured("LB", "geoTargetConstants/456", "geoTargetConstants/123")).toBe(false);
  });

  it("rejects missing or malformed server configuration", () => {
    expect(isCountryGeoTargetConfigured("LB", "geoTargetConstants/123", "")).toBe(false);
    expect(isCountryGeoTargetConfigured("LB", "geoTargetConstants/123", "123")).toBe(false);
  });
});
