import { describe, expect, it } from "vitest";
import { calculateSellingPrice } from "./selling-price.js";

const complete = {
  currency: "USD",
  supplierCostMinor: 500,
  internationalFreightMinor: 100,
  customsDutiesMinor: 50,
  packagingMinor: 25,
  handlingMinor: 25,
  localDeliveryMinor: 200,
  fixedPaymentFeeMinor: 30,
  returnsReserveMinor: 20,
  paymentFeeBps: 300,
  targetMarginBps: 2500,
};

describe("ZEEMARK selling-price calculation", () => {
  it("calculates a price that covers all costs, percentage fees and target gross margin", () => {
    const result = calculateSellingPrice(complete);
    expect(result.publishable).toBe(true);
    expect(result.totalFixedCostMinor).toBe(950);
    expect(result.customerPriceMinor).toBe(1320);
    expect(result.estimatedPaymentFeeMinor).toBe(40);
    expect(result.estimatedGrossProfitMinor).toBe(330);
    expect(result.actualGrossMarginBps).toBeGreaterThanOrEqual(2500);
  });

  it("blocks publication when a required landed-cost component is missing", () => {
    const result = calculateSellingPrice({
      ...complete,
      internationalFreightMinor: null,
    });
    expect(result.publishable).toBe(false);
    expect(result.customerPriceMinor).toBeNull();
    expect(result.blockers).toContain("International freight cost is missing.");
  });

  it("rejects invalid currency, negative costs and unsafe amounts", () => {
    expect(() => calculateSellingPrice({ ...complete, currency: "usd" })).toThrow("Currency");
    expect(() => calculateSellingPrice({ ...complete, supplierCostMinor: -1 })).toThrow("non-negative");
    expect(() => calculateSellingPrice({ ...complete, supplierCostMinor: Number.MAX_SAFE_INTEGER + 1 })).toThrow("safe integer");
  });

  it("rejects fee and margin rates that leave no positive selling-price denominator", () => {
    expect(() => calculateSellingPrice({ ...complete, paymentFeeBps: 8000, targetMarginBps: 2500 })).toThrow("combined");
  });

  it("rounds the customer price upward to the smallest currency unit", () => {
    const result = calculateSellingPrice({ ...complete, targetMarginBps: 2001 });
    expect(result.customerPriceMinor).toBeGreaterThanOrEqual(0);
    expect(result.actualGrossMarginBps).toBeGreaterThanOrEqual(2001);
  });
});
