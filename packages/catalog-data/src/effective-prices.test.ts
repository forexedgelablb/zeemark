import { describe, expect, it } from "vitest";
import { selectEffectiveProductPrices } from "./effective-prices.js";

const now = new Date("2026-12-09T12:00:00.000Z");

const price = (id: string, productId: string, effectiveFrom: string, amount: number) => ({
  id,
  country_code: "LB" as const,
  product_id: productId,
  customer_price_minor: amount,
  currency: "USD",
  effective_from: effectiveFrom,
});

describe("ZEEMARK effective catalogue prices", () => {
  it("selects the latest price that is effective now for each product", () => {
    const result = selectEffectiveProductPrices([
      price("old", "p1", "2026-12-08T12:00:00.000Z", 1000),
      price("new", "p1", "2026-12-09T11:00:00.000Z", 1250),
      price("other", "p2", "2026-12-09T10:00:00.000Z", 900),
    ], now);

    expect(result.get("p1")?.id).toBe("new");
    expect(result.get("p2")?.id).toBe("other");
  });

  it("never exposes a future-dated price before its effective time", () => {
    const result = selectEffectiveProductPrices([
      price("current", "p1", "2026-12-09T11:00:00.000Z", 1000),
      price("future", "p1", "2026-12-09T12:01:00.000Z", 1500),
    ], now);

    expect(result.get("p1")?.id).toBe("current");
    expect(result.get("p1")?.customer_price_minor).toBe(1000);
  });

  it("omits products that have no price effective yet", () => {
    const result = selectEffectiveProductPrices([
      price("future", "p1", "2026-12-09T12:01:00.000Z", 1500),
    ], now);

    expect(result.has("p1")).toBe(false);
  });

  it("handles unsorted rows without depending on database response order", () => {
    const result = selectEffectiveProductPrices([
      price("latest", "p1", "2026-12-09T11:30:00.000Z", 1300),
      price("earlier", "p1", "2026-12-09T09:00:00.000Z", 1100),
    ], now);

    expect(result.get("p1")?.id).toBe("latest");
  });
});
