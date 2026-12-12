import { describe, expect, it } from "vitest";
import { parseSupplierOfferCsv, summarizeSupplierOfferPreview } from "./supplier-offer-import.js";

const headers = [
  "country_code","supplier_name","supplier_reference","source_type","source_url","captured_at_utc","evidence_reference",
  "product_title","supplier_sku","variant","currency","supplier_unit_cost","minimum_order_quantity","one_piece_confirmed",
  "stock_status","stock_checked_at_utc","ships_to_lebanon","image_rights_status","compliance_status",
  "international_freight","customs_duties","packaging_cost","handling_cost","local_delivery_cost","payment_fee","returns_reserve",
].join(",");

const valid = [
  "LB","Verified Supplier","SUP-1","supplier_quote","https://supplier.example/offer/1","2026-12-12T10:00:00Z","QUOTE-1",
  "316L Chain","SKU-1","Gold / 45cm","USD","5.00","1","yes","in_stock","2026-12-12T10:00:00Z","yes","verified","approved",
  "1.00","0.50","0.25","0.25","2.00","0.30","0.20",
].join(",");

describe("supplier offer CSV preview", () => {
  it("accepts a complete candidate but does not imply approval", () => {
    const [row] = parseSupplierOfferCsv(`${headers}\n${valid}`, "LB");
    expect(row.status).toBe("candidate");
    expect(row.landedCostEstimate).toBeCloseTo(9.5);
    expect(row.issues).toEqual([]);
  });

  it("blocks offers without MOQ 1 and explicit one-piece confirmation", () => {
    const [row] = parseSupplierOfferCsv(`${headers}\n${valid.replace(",1,yes,", ",5,no,")}`, "LB");
    expect(row.status).toBe("blocked");
    expect(row.issues.join(" ")).toContain("One-piece");
  });

  it("blocks country mismatches, unconfirmed stock, shipping and image rights", () => {
    const bad = valid.replace("LB,Verified", "EG,Verified").replace(",in_stock,", ",unknown,").replace(",yes,verified,approved,", ",no,pending,unknown,");
    const [row] = parseSupplierOfferCsv(`${headers}\n${bad}`, "LB");
    expect(row.status).toBe("blocked");
    expect(row.issues.length).toBeGreaterThanOrEqual(4);
  });

  it("detects duplicate supplier SKU and variant rows", () => {
    const [first, second] = parseSupplierOfferCsv(`${headers}\n${valid}\n${valid}`, "LB");
    expect(first.duplicateOf).toBeNull();
    expect(second.duplicateOf).toBe(2);
  });

  it("keeps landed cost unknown when any cost input is missing", () => {
    const incomplete = valid.replace(",1.00,0.50,0.25,0.25,2.00,0.30,0.20", ",1.00,,,,,,");
    const [row] = parseSupplierOfferCsv(`${headers}\n${incomplete}`, "LB");
    expect(row.landedCostEstimate).toBeNull();
  });

  it("rejects missing headers and malformed quoted fields", () => {
    expect(() => parseSupplierOfferCsv("country_code,supplier_name\nLB,One", "LB")).toThrow("Missing required columns");
    expect(() => parseSupplierOfferCsv(`${headers}\n${valid.slice(0, -2)}`, "LB")).toThrow("unclosed quoted");
  });

  it("summarizes preview states", () => {
    const rows = parseSupplierOfferCsv(`${headers}\n${valid}\n${valid.replace(",1,yes,", ",3,no,")}`, "LB");
    expect(summarizeSupplierOfferPreview(rows)).toEqual({ total: 2, candidates: 1, needsClarification: 0, blocked: 1, duplicates: 1 });
  });
});
