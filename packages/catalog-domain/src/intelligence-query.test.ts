import { describe, expect, it } from "vitest";
import { parseIntelligenceQuery } from "./intelligence-query.js";

describe("parseIntelligenceQuery", () => {
  it("defaults to the latest country-scoped opportunities", () => {
    expect(parseIntelligenceQuery(new URL("https://example.test"))).toEqual({
      decision: null,
      limit: 50,
    });
  });

  it("accepts only supported decisions and clamps the page size", () => {
    expect(parseIntelligenceQuery(new URL(
      "https://example.test?decision=watchlist&limit=500",
    ))).toEqual({ decision: "watchlist", limit: 100 });
    expect(parseIntelligenceQuery(new URL(
      "https://example.test?decision=blocked&limit=0",
    ))).toEqual({ decision: "blocked", limit: 1 });
  });

  it("rejects unknown decision filters and malformed limits", () => {
    expect(() => parseIntelligenceQuery(new URL(
      "https://example.test?decision=approved",
    ))).toThrow("Unsupported intelligence decision");
    expect(() => parseIntelligenceQuery(new URL(
      "https://example.test?limit=lots",
    ))).toThrow("Limit must be an integer");
  });
});
