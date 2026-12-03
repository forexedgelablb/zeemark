import { describe, expect, it } from "vitest";
import { canPublishProduct, createCatalogProduct } from "../src/index.js";

const validInput = {
  id: "prd_001",
  countryCode: "LB" as const,
  supplierId: "sup_001",
  supplierProductId: "item-778",
  title: "Stainless steel necklace",
  categoryPath: ["Accessories", "Jewelry"],
  currency: "USD",
  supplierCostMinor: 450,
  deliveryCostMinor: 100,
  reviewStatus: "pending_review" as const,
  availability: "in_stock" as const,
};

describe("catalog product onboarding", () => {
  it("normalizes an imported supplier product as pending review", () => {
    const product = createCatalogProduct(validInput);

    expect(product.title).toBe("Stainless steel necklace");
    expect(product.countryCode).toBe("LB");
    expect(product.reviewStatus).toBe("pending_review");
    expect(product.categoryPath).toEqual(["Accessories", "Jewelry"]);
  });

  it("does not publish products before human approval", () => {
    const product = createCatalogProduct(validInput);
    expect(canPublishProduct(product)).toBe(false);
  });

  it("publishes only approved products with confirmed stock", () => {
    const product = createCatalogProduct({
      ...validInput,
      reviewStatus: "approved",
      availability: "in_stock",
    });
    expect(canPublishProduct(product)).toBe(true);
  });

  it("does not publish approved products with unknown availability", () => {
    const product = createCatalogProduct({
      ...validInput,
      reviewStatus: "approved",
      availability: "unknown",
    });
    expect(canPublishProduct(product)).toBe(false);
  });

  it("rejects products with an empty title", () => {
    expect(() => createCatalogProduct({ ...validInput, title: "   " })).toThrow(
      "Product title is required",
    );
  });

  it("rejects supplier costs that are not safe non-negative integers", () => {
    expect(() =>
      createCatalogProduct({ ...validInput, supplierCostMinor: 1.5 }),
    ).toThrow("Product costs must be non-negative safe integers");
  });
});
