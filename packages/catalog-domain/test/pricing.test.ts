import { describe, expect, it } from "vitest";
import { calculateRetailPrice } from "../src/index.js";

describe("calculateRetailPrice", () => {
  it("includes supplier cost and delivery before applying markup and platform fee", () => {
    const result = calculateRetailPrice({
      supplierCostMinor: 1000,
      deliveryCostMinor: 200,
      markupBasisPoints: 2500,
      platformFeeBasisPoints: 300,
      currency: "USD",
    });

    expect(result.landedCostMinor).toBe(1200);
    expect(result.customerPriceMinor).toBe(1547);
    expect(result.platformFeeMinor).toBe(47);
    expect(result.supplierAndDeliveryMinor).toBe(1200);
    expect(result.projectedNetProfitMinor).toBe(300);
    expect(result.currency).toBe("USD");
  });

  it("rounds the customer price up to the next minor unit", () => {
    const result = calculateRetailPrice({
      supplierCostMinor: 101,
      deliveryCostMinor: 0,
      markupBasisPoints: 1000,
      platformFeeBasisPoints: 0,
      currency: "EGP",
    });

    expect(result.customerPriceMinor).toBe(112);
  });

  it("rejects negative costs", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: -1,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 0,
        currency: "USD",
      }),
    ).toThrow("Costs must be non-negative safe integers");
  });

  it("rejects fee rates that consume the full customer price", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: 1000,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 10000,
        currency: "USD",
      }),
    ).toThrow("Platform fee must be below 10000 basis points");
  });

  it("requires an ISO-style three-letter currency code", () => {
    expect(() =>
      calculateRetailPrice({
        supplierCostMinor: 1000,
        deliveryCostMinor: 0,
        markupBasisPoints: 1000,
        platformFeeBasisPoints: 0,
        currency: "dollars",
      }),
    ).toThrow("Currency must be a three-letter uppercase code");
  });
});
