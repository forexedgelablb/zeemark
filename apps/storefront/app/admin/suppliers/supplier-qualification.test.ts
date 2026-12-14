import { describe, expect, it } from "vitest";
import { assessSupplierQualification, type SupplierQualificationInput } from "./supplier-qualification.js";

const complete: SupplierQualificationInput = {
  status: "pending_review",
  website_url: "https://supplier.example",
  contact_email: "sales@supplier.example",
  contact_url: null,
  ships_to_lebanon: true,
  supports_dropshipping: true,
  minimum_order_quantity: 1,
  estimated_dispatch_days: 3,
  shipping_methods: ["DHL"],
  payment_terms: "Pay after customer order is confirmed",
  return_policy: "Defect returns accepted within 7 days",
  verification_notes: "Supplier quotation and policy documents received",
  last_verified_at: null,
};

describe("assessSupplierQualification", () => {
  it("scores recorded qualification readiness without treating supplier claims as verified", () => {
    const result = assessSupplierQualification(complete);
    expect(result.readinessScore).toBe(100);
    expect(result.verificationState).toBe("not_independently_verified");
    expect(result.missingRequirements).toEqual([]);
  });

  it("does not award shipping or dropshipping points to unknown claims", () => {
    const result = assessSupplierQualification({
      ...complete,
      ships_to_lebanon: null,
      supports_dropshipping: null,
    });
    expect(result.readinessScore).toBe(70);
    expect(result.missingRequirements).toContain("written_lebanon_shipping_confirmation");
    expect(result.missingRequirements).toContain("one_piece_dropshipping_confirmation");
  });

  it("requires MOQ of one or less for the ZEEMARK no-inventory model", () => {
    const result = assessSupplierQualification({ ...complete, minimum_order_quantity: 5 });
    expect(result.readinessScore).toBe(90);
    expect(result.missingRequirements).toContain("minimum_order_quantity_one_or_less");
  });

  it("marks an approved supplier as verified only when a verification timestamp exists", () => {
    const result = assessSupplierQualification({
      ...complete,
      status: "approved",
      last_verified_at: "2026-12-13T08:00:00.000Z",
    });
    expect(result.verificationState).toBe("independently_verified");
  });

  it("treats missing written terms and evidence notes as missing requirements", () => {
    const result = assessSupplierQualification({
      ...complete,
      payment_terms: " ",
      return_policy: null,
      verification_notes: "",
    });
    expect(result.readinessScore).toBe(80);
    expect(result.missingRequirements).toEqual([
      "written_payment_terms",
      "written_returns_policy",
      "verification_evidence_notes",
    ]);
  });
});
