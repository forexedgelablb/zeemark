import { describe, expect, it } from "vitest";
import { rankProductOpportunity } from "./product-intelligence.js";

const complete = {
  countryCode: "LB" as const,
  supplierApproved: true,
  onePieceAccepted: true,
  destinationShippingVerified: true,
  stockConfirmed: true,
  complianceCleared: true,
  imageRightsVerified: true,
  returnsPolicyVerified: true,
  completeCostModelVerified: true,
  googleSearchDemand: { score: 90, confidence: 0.9, source: "google_ads_keyword_planner" as const },
  marketDemand: { score: 80, confidence: 0.8, source: "observed_market_orders" as const },
  supplierSales: { score: 75, confidence: 0.8, source: "supplier_reported_orders" as const },
  profitability: { score: 70, confidence: 1, source: "verified_landed_cost" as const },
  delivery: { score: 80, confidence: 0.9, source: "verified_destination_delivery" as const },
  supplierReliability: { score: 85, confidence: 0.9, source: "verified_fulfillment_history" as const },
  returns: { score: 75, confidence: 0.8, source: "verified_returns_policy" as const },
};

describe("rankProductOpportunity", () => {
  it("uses Google Search as the largest independent evidence weight", () => {
    const result = rankProductOpportunity(complete);
    expect(result.opportunityScore).toBe(81);
    expect(result.googleSearchDemandScore).toBe(90);
    expect(result.marketDemandScore).toBe(80);
    expect(result.supplierSalesScore).toBe(75);
    expect(result.decision).toBe("recommend_for_human_review");
    expect(result.blockers).toEqual([]);
  });

  it("never recommends an opportunity without Google Search evidence", () => {
    const result = rankProductOpportunity({ ...complete, googleSearchDemand: null });
    expect(result.opportunityScore).not.toBeNull();
    expect(result.decision).toBe("insufficient_evidence");
    expect(result.missingSignals).toContain("googleSearchDemand");
  });

  it("does not let supplier-reported sales substitute for market demand", () => {
    const result = rankProductOpportunity({
      ...complete,
      googleSearchDemand: null,
      marketDemand: null,
      supplierSales: { score: 100, confidence: 1, source: "supplier_reported_orders" },
    });
    expect(result.marketDemandScore).toBeNull();
    expect(result.supplierSalesScore).toBe(100);
    expect(result.decision).toBe("insufficient_evidence");
  });

  it("blocks high scores when the complete landed-cost model is not verified", () => {
    const result = rankProductOpportunity({ ...complete, completeCostModelVerified: false });
    expect(result.opportunityScore).toBe(81);
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("complete_cost_model_not_verified");
  });

  it("blocks an offer without a verified returns policy", () => {
    const result = rankProductOpportunity({ ...complete, returnsPolicyVerified: false });
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("returns_policy_not_verified");
  });

  it("keeps missing evidence visible and reduces fixed-scale confidence", () => {
    const result = rankProductOpportunity({
      ...complete,
      marketDemand: null,
      supplierSales: null,
      delivery: null,
      returns: null,
    });
    expect(result.missingSignals).toEqual(["marketDemand", "supplierSales", "delivery", "returns"]);
    expect(result.confidence).toBe(0.655);
  });

  it("rejects invalid signal scores and confidence values", () => {
    expect(() => rankProductOpportunity({
      ...complete,
      googleSearchDemand: { score: 101, confidence: 1, source: "google_ads_keyword_planner" },
    })).toThrow("Signal score must be between 0 and 100");
  });

  it("keeps Lebanon and Egypt as separate scoring contexts", () => {
    const result = rankProductOpportunity({ ...complete, countryCode: "EG" });
    expect(result.countryCode).toBe("EG");
  });
});
