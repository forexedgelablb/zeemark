export interface SupplierQualificationEvidence {
  identityAndBusinessVerified: boolean;
  lebanonShippingVerified: boolean;
  dropshipAndLowMoqVerified: boolean;
  landedCostVerified: boolean;
  productQualityVerified: boolean;
  fulfillmentReliabilityVerified: boolean;
  returnsAndAfterSalesVerified: boolean;
}

export interface SupplierQualificationHardGates {
  sellerIdentity: boolean;
  exactProductAndSpecification: boolean;
  shippingAndTracking: boolean;
  paymentTermsAndBeneficiary: boolean;
  returnsAndDefects: boolean;
  categoryCompliance: boolean;
  resaleAndImageRights: boolean;
}

export interface SupplierQualificationInput {
  evidence: SupplierQualificationEvidence;
  hardGates: SupplierQualificationHardGates;
}

export type SupplierQualificationDecision =
  | "eligible_for_controlled_pilot"
  | "conditional"
  | "hold"
  | "pending_review";

export interface SupplierQualificationResult {
  score: number;
  decision: SupplierQualificationDecision;
  passedHardGates: Array<keyof SupplierQualificationHardGates>;
  failedHardGates: Array<keyof SupplierQualificationHardGates>;
}

const EVIDENCE_WEIGHTS = {
  identityAndBusinessVerified: 15,
  lebanonShippingVerified: 20,
  dropshipAndLowMoqVerified: 15,
  landedCostVerified: 15,
  productQualityVerified: 15,
  fulfillmentReliabilityVerified: 10,
  returnsAndAfterSalesVerified: 10,
} as const satisfies Record<keyof SupplierQualificationEvidence, number>;

const HARD_GATE_KEYS = [
  "sellerIdentity",
  "exactProductAndSpecification",
  "shippingAndTracking",
  "paymentTermsAndBeneficiary",
  "returnsAndDefects",
  "categoryCompliance",
  "resaleAndImageRights",
] as const satisfies ReadonlyArray<keyof SupplierQualificationHardGates>;

/**
 * Applies the documented ZEEMARK Lebanon supplier score.
 *
 * A score never overrides a missing hard gate. The highest possible result is
 * eligibility for a controlled pilot; this function does not approve suppliers,
 * authorize purchases, or create/modify supplier records.
 */
export function scoreSupplierQualification(
  input: SupplierQualificationInput,
): SupplierQualificationResult {
  let score = 0;

  for (const [key, weight] of Object.entries(EVIDENCE_WEIGHTS) as Array<
    [keyof SupplierQualificationEvidence, number]
  >) {
    const value = input.evidence[key];
    if (typeof value !== "boolean") {
      throw new Error(`Supplier evidence "${key}" must be explicitly true or false`);
    }
    if (value) score += weight;
  }

  const passedHardGates: Array<keyof SupplierQualificationHardGates> = [];
  const failedHardGates: Array<keyof SupplierQualificationHardGates> = [];

  for (const key of HARD_GATE_KEYS) {
    const value = input.hardGates[key];
    if (typeof value !== "boolean") {
      throw new Error(`Supplier hard gate "${key}" must be explicitly true or false`);
    }
    (value ? passedHardGates : failedHardGates).push(key);
  }

  let decision: SupplierQualificationDecision;
  if (failedHardGates.length > 0) {
    decision = "pending_review";
  } else if (score >= 85) {
    decision = "eligible_for_controlled_pilot";
  } else if (score >= 70) {
    decision = "conditional";
  } else {
    decision = "hold";
  }

  return { score, decision, passedHardGates, failedHardGates };
}
