import { describe, expect, it } from "vitest";
import { parseSupplierCatalogueCsv } from "./supplier-catalogue-intake.js";

describe("parseSupplierCatalogueCsv", () => {
  it("normalizes supplier catalogue rows without approving or publishing them", () => {
    const result = parseSupplierCatalogueCsv([
      "SKU,Product Name,Category,Currency,Wholesale Price,MOQ,Stock,Orders,Sales Period Days,Product URL",
      'BR-01,"Gold, stainless bracelet",Jewelry,USD,4.25,1,in_stock,240,30,https://supplier.example/item/1',
    ].join("\n"));

    expect(result.rejected).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      sourceRowNumber: 2,
      supplierSku: "BR-01",
      title: "Gold, stainless bracelet",
      supplierCostMinor: 425,
      minimumOrderQuantity: 1,
      stock: "in_stock",
      reportedUnitsSold: 240,
      salesWindowDays: 30,
      evidenceStatus: "reported",
      reviewStatus: "pending_review",
      sourceUrl: "https://supplier.example/item/1",
    });
  });

  it("preserves physical source row numbers when blank lines appear", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost",
      "",
      "A1,Bracelet,Jewelry,USD,2.50",
    ].join("\\n"));
    expect(result.rows[0].sourceRowNumber).toBe(3);
  });

  it("keeps supplier sales reported rather than verified", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost,orders,sales_window_days",
      "A1,Bracelet,Jewelry,USD,2.50,500,30",
    ].join("\n"));
    expect(result.rows[0].evidenceStatus).toBe("reported");
    expect(result.rows[0].sourceRowNumber).toBe(2);
  });

  it("rejects MOQ greater than one only as a qualification fact, not as a parse error", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost,moq",
      "A1,Bracelet,Jewelry,USD,2.50,5",
    ].join("\n"));
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].minimumOrderQuantity).toBe(5);
  });

  it("rejects invalid MOQ, malformed sales windows and unsafe URLs", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost,moq,orders,sales_window_days,product_url",
      "A1,Bracelet,Jewelry,USD,2.50,0,20,30,javascript:alert(1)",
      "A2,Ring,Jewelry,USD,3.00,1,20,,https://supplier.example/ring",
    ].join("\n"));
    expect(result.rows).toHaveLength(0);
    expect(result.rejected).toHaveLength(2);
    expect(result.rejected[0].reason).toContain("moq must be at least 1");
    expect(result.rejected[1].reason).toContain("must be supplied together");
  });

  it("creates duplicate candidate fingerprints without merging rows", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost",
      "A1,Gold Bracelet,Jewelry,USD,2",
      "B2,Gold Bracelet,Jewelry,USD,3",
    ].join("\n"));
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].duplicateFingerprint).toBe(result.rows[1].duplicateFingerprint);
  });

  it("rejects rows with invalid currency and costs but preserves valid rows", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost",
      "A1,Bracelet,Jewelry,USD,2.50",
      "A2,Ring,Jewelry,US,3.00",
      "A3,Chain,Jewelry,USD,-1",
    ].join("\n"));
    expect(result.rows).toHaveLength(1);
    expect(result.rejected).toHaveLength(2);
  });

  it("rejects values that exceed database field limits", () => {
    const result = parseSupplierCatalogueCsv([
      "sku,title,category,currency,cost",
      `A1,${"x".repeat(301)},Jewelry,USD,2.50`,
    ].join("\\n"));
    expect(result.rows).toHaveLength(0);
    expect(result.rejected[0].reason).toContain("title must be 300 characters or fewer");
  });

  it("requires supplier SKU, title, category, currency and cost columns", () => {
    expect(() => parseSupplierCatalogueCsv("title,category\nBracelet,Jewelry"))
      .toThrow("CSV is missing required column: supplierSku");
  });
});
