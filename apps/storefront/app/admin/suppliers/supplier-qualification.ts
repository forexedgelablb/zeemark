export interface SupplierQualificationInput {
  status: string;
  website_url: string | null;
  contact_email: string | null;
  contact_url: string | null;
  ships_to_lebanon: boolean | null;
  supports_dropshipping: boolean | null;
  minimum_order_quantity: number | null;
  estimated_dispatch_days: number | null;
  shipping_methods: readonly string[] | null;
  payment_terms: string | null;
  return_policy: string | null;
  verification_notes: string | null;
  last_verified_at: string | null;
}

export type SupplierVerificationState =
  | "independently_verified"
  | "not_independently_verified";

export interface SupplierQualificationAssessment {
  /** Completeness of recorded onboarding evidence, not a supplier quality rating. */
  readinessScore: number;
  verificationState: SupplierVerificationState;
  missingRequirements: string[];
}

function hasText(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Measures how complete a supplier's qualification file is for ZEEMARK's
 * one-piece, Lebanon-first fulfilment model. Supplier-provided claims earn
 * readiness points but never count as independent verification or approval.
 */
export function assessSupplierQualification(
  supplier: SupplierQualificationInput,
): SupplierQualificationAssessment {
  let readinessScore = 0;
  const missingRequirements: string[] = [];

  if (hasText(supplier.website_url) || hasText(supplier.contact_email) || hasText(supplier.contact_url)) {
    readinessScore += 20;
  } else {
    missingRequirements.push("traceable_supplier_identity_and_contact");
  }

  if (supplier.ships_to_lebanon === true) {
    readinessScore += 15;
  } else {
    missingRequirements.push("written_lebanon_shipping_confirmation");
  }

  if (supplier.supports_dropshipping === true) {
    readinessScore += 15;
  } else {
    missingRequirements.push("one_piece_dropshipping_confirmation");
  }

  if (supplier.minimum_order_quantity !== null && supplier.minimum_order_quantity >= 0
    && supplier.minimum_order_quantity <= 1) {
    readinessScore += 10;
  } else {
    missingRequirements.push("minimum_order_quantity_one_or_less");
  }

  if (supplier.estimated_dispatch_days !== null && Number.isFinite(supplier.estimated_dispatch_days)
    && supplier.estimated_dispatch_days >= 0) {
    readinessScore += 10;
  } else {
    missingRequirements.push("dispatch_time_estimate");
  }

  if (supplier.shipping_methods?.some((method) => hasText(method))) {
    readinessScore += 10;
  } else {
    missingRequirements.push("shipping_methods");
  }

  if (hasText(supplier.payment_terms)) {
    readinessScore += 10;
  } else {
    missingRequirements.push("written_payment_terms");
  }

  if (hasText(supplier.return_policy)) {
    readinessScore += 5;
  } else {
    missingRequirements.push("written_returns_policy");
  }

  if (hasText(supplier.verification_notes)) {
    readinessScore += 5;
  } else {
    missingRequirements.push("verification_evidence_notes");
  }

  const verificationState: SupplierVerificationState =
    supplier.status === "approved" && hasText(supplier.last_verified_at)
      ? "independently_verified"
      : "not_independently_verified";

  return { readinessScore, verificationState, missingRequirements };
}
