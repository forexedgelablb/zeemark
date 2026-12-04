import { describe, expect, it } from "vitest";
import { calculateRetailPrice } from "./index.js";

describe("calculateRetailPrice", () => {
  it("grosses up markup and platform fee without losing the target profit", () => {
    const result = calculateRetailPrice({
      supplierCostMinor: 1000,
      deliveryCostMinor: 200,
      markupBasisPoints: 3000,
      platformFeeBasisPoints: 500,
      currency: "USD",
    });

    expect(result).toEqual({
      landedCostMinor: 1200,
      customerPriceMinor: 1643,
      platformFeeMinor: 83,
      supplierAndDeliveryMinor: 1200,
      projectedNetProfitMinor: 360,
      currency: "USD",
    });
  });

  it("supports zero platform fee and zero markup", () => {
    const result = calculateRetailPrice({
      supplierCostMinor: 500,
      deliveryCostMinor: 0,
      markupBasisPoints: 0,
      platformFeeBasisPoints: 0,
      currency: "LBP",
    });

    expect(result.customerPriceMinor).toBe(500);
    expect(result.projectedNetProfitMinor).toBe(0);
  });

  it("rejects a platform fee that consumes the entire selling price", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: 100,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 10000,
        currency: "USD",
      }),
    ).toThrow("Platform fee must be below 10000 basis points");
  });

  it("rejects non-integer minor-unit costs", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: 100.5,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 0,
        currency: "USD",
      }),
    ).toThrow("Costs must be non-negative safe integers");
  });

  it("rejects unsupported currency codes", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: 100,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 0,
        currency: "US",
      }),
    ).toThrow("Currency must be a three-letter uppercase code");
  });
});
