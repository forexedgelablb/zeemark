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
  marketDemand: { score: 90, confidence: 0.9, source: "observed_market_orders" as const },
  supplierSales: { score: 80, confidence: 0.8, source: "supplier_reported_orders" as const },
  profitability: { score: 70, confidence: 1, source: "verified_landed_cost" as const },
  supplierReliability: { score: 85, confidence: 0.9, source: "verified_fulfillment_history" as const },
};

describe("rankProductOpportunity", () => {
  it("combines independent demand, supplier sales, profit and reliability signals", () => {
    const result = rankProductOpportunity(complete);
    expect(result.opportunityScore).toBe(82);
    expect(result.confidence).toBe(0.9);
    expect(result.decision).toBe("recommend_for_human_review");
    expect(result.blockers).toEqual([]);
  });

  it("never lets a high score bypass a failed one-piece or supply gate", () => {
    const result = rankProductOpportunity({ ...complete, onePieceAccepted: false });
    expect(result.opportunityScore).toBe(82);
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("one_piece_not_confirmed");
  });

  it("does not invent a demand score when market and supplier sales data are unknown", () => {
    const result = rankProductOpportunity({
      ...complete,
      marketDemand: null,
      supplierSales: null,
    });
    expect(result.opportunityScore).toBeNull();
    expect(result.decision).toBe("insufficient_evidence");
    expect(result.confidence).toBe(0.385);
  });

  it("keeps supplier-reported popularity distinct from observed market demand", () => {
    const result = rankProductOpportunity({
      ...complete,
      marketDemand: null,
      supplierSales: { score: 100, confidence: 0.5, source: "supplier_reported_orders" },
    });
    expect(result.marketDemandScore).toBeNull();
    expect(result.supplierSalesScore).toBe(100);
    expect(result.decision).toBe("insufficient_evidence");
  });

  it("rejects invalid signal scores and confidence values", () => {
    expect(() => rankProductOpportunity({
      ...complete,
      marketDemand: { score: 101, confidence: 1, source: "observed_market_orders" },
    })).toThrow("Signal score must be between 0 and 100");
  });
});
