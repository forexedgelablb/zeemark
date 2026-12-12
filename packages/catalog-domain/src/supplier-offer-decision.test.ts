import { describe, expect, it } from "vitest";
import { compareSupplierOffer } from "./supplier-offer-decision.js";

const strongOffer = {
  countryCode: "LB" as const,
  supplierApproved: true,
  onePieceAccepted: true,
  minimumOrderQuantity: 1,
  destinationShippingVerified: true,
  stockConfirmed: true,
  complianceCleared: true,
  imageRightsVerified: true,
  returnsPolicyVerified: true,
  supplierCostVerified: true,
  shippingCostVerified: true,
  handlingCostVerified: true,
  paymentFeeVerified: true,
  localPriceVerified: true,
  currency: "USD",
  supplierCostMinor: 500,
  shippingCostMinor: 200,
  handlingCostMinor: 50,
  paymentFeeBasisPoints: 300,
  localSellingPriceMinor: 1500,
  googleSearchDemand: { score: 95, confidence: 0.95, source: "google_keyword_planner" as const },
  marketDemand: { score: 90, confidence: 0.9, source: "observed_market_orders" as const },
  supplierSales: { score: 80, confidence: 0.7, source: "supplier_reported_orders" as const },
  deliveryDays: 4,
  deliveryConfidence: 0.8,
  supplierReliability: { score: 85, confidence: 0.9, source: "verified_fulfillment_history" as const },
  returnRatePercent: 3,
  returnsConfidence: 0.8,
};

describe("compareSupplierOffer", () => {
  it("compares landed cost, net margin, demand and fulfilment in one explainable score", () => {
    const result = compareSupplierOffer(strongOffer);
    expect(result.landedCostMinor).toBe(750);
    expect(result.paymentFeeMinor).toBe(45);
    expect(result.netProfitMinor).toBe(705);
    expect(result.netMarginPercent).toBe(47);
    expect(result.components).toMatchObject({
      googleSearchDemand: 95,
      marketDemand: 90,
      supplierSales: 80,
      profitability: 90,
      delivery: 90,
      reliability: 85,
      returns: 85,
    });
    expect(result.opportunityScore).toBe(91);
    expect(result.decision).toBe("recommend_for_human_review");
    expect(result.blockers).toEqual([]);
  });

  it("blocks offers that do not explicitly support one-piece orders", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      onePieceAccepted: false,
      minimumOrderQuantity: 5,
    });
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("one_piece_not_confirmed");
  });

  it("keeps a pending supplier blocked even when its product economics look attractive", () => {
    const result = compareSupplierOffer({ ...strongOffer, supplierApproved: false });
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("supplier_not_approved");
  });

  it("blocks offers with unverified delivery, stock, returns, compliance or image rights", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      destinationShippingVerified: false,
      stockConfirmed: false,
      returnsPolicyVerified: false,
      supplierCostVerified: false,
      shippingCostVerified: false,
      handlingCostVerified: false,
      paymentFeeVerified: false,
      localPriceVerified: false,
      complianceCleared: false,
      imageRightsVerified: false,
    });
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toEqual(expect.arrayContaining([
      "destination_shipping_not_verified",
      "stock_not_confirmed",
      "returns_policy_not_verified",
      "supplier_cost_not_verified",
      "shipping_cost_not_verified",
      "handling_cost_not_verified",
      "payment_fee_not_verified",
      "local_selling_price_not_verified",
      "category_compliance_not_cleared",
      "image_rights_not_verified",
    ]));
  });

  it("does not invent landed cost or profit when a required cost is unknown", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      shippingCostMinor: null,
    });
    expect(result.landedCostMinor).toBeNull();
    expect(result.netProfitMinor).toBeNull();
    expect(result.decision).toBe("blocked");
    expect(result.blockers).toContain("landed_cost_incomplete");
  });

  it("keeps supplier-reported popularity separate from independent market demand", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      googleSearchDemand: null,
      marketDemand: null,
      supplierSales: { score: 100, confidence: 0.5, source: "supplier_reported_orders" },
    });
    expect(result.components.googleSearchDemand).toBeNull();
    expect(result.components.marketDemand).toBeNull();
    expect(result.components.supplierSales).toBe(100);
    expect(result.decision).toBe("insufficient_evidence");
  });

  it("requires Google Search demand before recommending an offer for human review", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      googleSearchDemand: null,
      marketDemand: { score: 100, confidence: 1, source: "observed_market_orders" },
      supplierSales: { score: 100, confidence: 1, source: "verified_supplier_order_data" },
    });
    expect(result.decision).toBe("insufficient_evidence");
    expect(result.components.googleSearchDemand).toBeNull();
  });

  it("does not recommend an offer without demand evidence even when the margin is high", () => {
    const result = compareSupplierOffer({
      ...strongOffer,
      googleSearchDemand: null,
      marketDemand: null,
      supplierSales: null,
    });
    expect(result.opportunityScore).toBeNull();
    expect(result.decision).toBe("insufficient_evidence");
  });

  it("rejects invalid costs, percentages and evidence scores", () => {
    expect(() => compareSupplierOffer({
      ...strongOffer,
      supplierCostMinor: -1,
    })).toThrow("Costs must be non-negative safe integers");
    expect(() => compareSupplierOffer({
      ...strongOffer,
      returnRatePercent: 101,
    })).toThrow("Return rate must be between 0 and 100");
    expect(() => compareSupplierOffer({
      ...strongOffer,
      marketDemand: { score: 120, confidence: 1, source: "observed_market_orders" },
    })).toThrow("Signal score must be between 0 and 100");
  });
});
