import { describe, expect, it } from "vitest";
import { scoreSupplierQualification } from "./supplier-qualification.js";

const allEvidence = {
  identityAndBusinessVerified: true,
  lebanonShippingVerified: true,
  dropshipAndLowMoqVerified: true,
  landedCostVerified: true,
  productQualityVerified: true,
  fulfillmentReliabilityVerified: true,
  returnsAndAfterSalesVerified: true,
};

const allHardGates = {
  sellerIdentity: true,
  exactProductAndSpecification: true,
  shippingAndTracking: true,
  paymentTermsAndBeneficiary: true,
  returnsAndDefects: true,
  categoryCompliance: true,
  resaleAndImageRights: true,
};

describe("scoreSupplierQualification", () => {
  it("awards the full 100 points and permits a controlled-pilot recommendation only when every hard gate passes", () => {
    expect(scoreSupplierQualification({ evidence: allEvidence, hardGates: allHardGates })).toEqual({
      score: 100,
      decision: "eligible_for_controlled_pilot",
      passedHardGates: [
        "sellerIdentity",
        "exactProductAndSpecification",
        "shippingAndTracking",
        "paymentTermsAndBeneficiary",
        "returnsAndDefects",
        "categoryCompliance",
        "resaleAndImageRights",
      ],
      failedHardGates: [],
    });
  });

  it("keeps a high-scoring supplier pending when any mandatory evidence gate is missing", () => {
    const result = scoreSupplierQualification({
      evidence: allEvidence,
      hardGates: { ...allHardGates, paymentTermsAndBeneficiary: false },
    });

    expect(result.score).toBe(100);
    expect(result.decision).toBe("pending_review");
    expect(result.failedHardGates).toEqual(["paymentTermsAndBeneficiary"]);
  });

  it("classifies a fully gated supplier scoring from 70 through 84 as conditional", () => {
    const result = scoreSupplierQualification({
      evidence: {
        ...allEvidence,
        productQualityVerified: false,
        returnsAndAfterSalesVerified: false,
      },
      hardGates: allHardGates,
    });

    expect(result.score).toBe(75);
    expect(result.decision).toBe("conditional");
  });

  it("holds a fully gated supplier scoring below 70", () => {
    const result = scoreSupplierQualification({
      evidence: {
        ...allEvidence,
        lebanonShippingVerified: false,
        dropshipAndLowMoqVerified: false,
        landedCostVerified: false,
        productQualityVerified: false,
        fulfillmentReliabilityVerified: false,
        returnsAndAfterSalesVerified: false,
      },
      hardGates: allHardGates,
    });

    expect(result.score).toBe(15);
    expect(result.decision).toBe("hold");
  });
});
