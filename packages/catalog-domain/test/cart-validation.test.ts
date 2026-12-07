import { describe, expect, it } from "vitest";
import { validateCart } from "../src/cart-validation.js";

const now = new Date("2026-12-08T12:00:00.000Z");

const item = {
  productId: "product-1",
  countryCode: "LB" as const,
  currency: "USD",
  quantity: 2,
  unitPriceMinor: 1250,
  reviewStatus: "approved" as const,
  availability: "in_stock" as const,
  stockCheckedAt: "2026-12-08T11:30:00.000Z",
  priceValidUntil: "2026-12-08T13:00:00.000Z",
  deliveryAvailable: true,
};

describe("ZEEMARK cart validation", () => {
  it("accepts an approved Lebanon item with fresh stock, valid price and delivery route", () => {
    const result = validateCart([item], { countryCode: "LB", now });
    expect(result.currency).toBe("USD");
    expect(result.subtotalMinor).toBe(2500);
    expect(result.lines).toHaveLength(1);
  });

  it("rejects products that are not approved and in stock", () => {
    expect(() => validateCart([{ ...item, reviewStatus: "pending_review" }], { countryCode: "LB", now })).toThrow();
    expect(() => validateCart([{ ...item, availability: "out_of_stock" }], { countryCode: "LB", now })).toThrow();
  });

  it("rejects stock checks older than 24 hours", () => {
    expect(() => validateCart([{ ...item, stockCheckedAt: "2026-12-07T11:59:59.000Z" }], { countryCode: "LB", now })).toThrow(/stock/i);
  });

  it("rejects expired prices and unavailable delivery routes", () => {
    expect(() => validateCart([{ ...item, priceValidUntil: "2026-12-08T11:59:59.000Z" }], { countryCode: "LB", now })).toThrow(/price/i);
    expect(() => validateCart([{ ...item, deliveryAvailable: false }], { countryCode: "LB", now })).toThrow(/delivery/i);
  });

  it("rejects cross-country items and mixed currencies", () => {
    expect(() => validateCart([{ ...item, countryCode: "EG" }], { countryCode: "LB", now })).toThrow(/country/i);
    expect(() => validateCart([item, { ...item, productId: "product-2", currency: "LBP" }], { countryCode: "LB", now })).toThrow(/currency/i);
  });

  it("rejects invalid quantities, duplicate products and unsafe totals", () => {
    expect(() => validateCart([{ ...item, quantity: 0 }], { countryCode: "LB", now })).toThrow(/quantity/i);
    expect(() => validateCart([item, item], { countryCode: "LB", now })).toThrow(/duplicate/i);
    expect(() => validateCart([item, { ...item, productId: " product-1" }], { countryCode: "LB", now })).toThrow(/duplicate/i);
    expect(() => validateCart([{ ...item, unitPriceMinor: Number.MAX_SAFE_INTEGER }], { countryCode: "LB", now })).toThrow(/total/i);
  });

  it("rejects an empty cart", () => {
    expect(() => validateCart([], { countryCode: "LB", now })).toThrow(/empty/i);
  });
});
