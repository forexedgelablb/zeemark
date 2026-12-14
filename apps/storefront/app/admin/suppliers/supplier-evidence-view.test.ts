import { describe, expect, it } from "vitest";
import {
  formatSupplierEvidenceValue,
  safeSupplierEvidenceUrl,
} from "./supplier-evidence-view";

describe("supplier evidence presentation helpers", () => {
  it("preserves false, zero and empty structured values", () => {
    expect(formatSupplierEvidenceValue(false)).toBe("false");
    expect(formatSupplierEvidenceValue(0)).toBe("0");
    expect(formatSupplierEvidenceValue({ method: "air" })).toBe('{"method":"air"}');
  });

  it("renders null values as unavailable rather than a positive or negative claim", () => {
    expect(formatSupplierEvidenceValue(null)).toBe("Not recorded");
    expect(formatSupplierEvidenceValue(undefined)).toBe("Not recorded");
  });

  it("allows only absolute HTTP and HTTPS evidence source links", () => {
    expect(safeSupplierEvidenceUrl("https://supplier.example/terms")).toBe("https://supplier.example/terms");
    expect(safeSupplierEvidenceUrl("javascript:alert(1)")).toBeNull();
    expect(safeSupplierEvidenceUrl("not a url")).toBeNull();
    expect(safeSupplierEvidenceUrl(null)).toBeNull();
  });
});
