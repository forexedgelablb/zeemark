export type OfferCountryCode = "LB" | "EG";

export type GoogleSearchEvidenceSource = "google_keyword_planner" | "google_trends";
export type MarketDemandEvidenceSource =
  | "observed_market_orders"
  | "marketplace_rankings"
  | "search_trends"
  | "zeemark_customer_behavior";
export type SupplierSalesEvidenceSource =
  | "supplier_reported_orders"
  | "verified_supplier_order_data";
export type SupplierReliabilityEvidenceSource =
  | "verified_fulfillment_history"
  | "limited_supplier_history";

export interface OfferEvidenceSignal<Source extends string = string> {
  score: number;
  confidence: number;
  source: Source;
}

export interface SupplierOfferComparisonInput {
  countryCode: OfferCountryCode;
  supplierApproved: boolean;
  onePieceAccepted: boolean;
  minimumOrderQuantity: number | null;
  destinationShippingVerified: boolean;
  stockConfirmed: boolean;
  complianceCleared: boolean;
  imageRightsVerified: boolean;
  returnsPolicyVerified: boolean;
  supplierCostVerified: boolean;
  shippingCostVerified: boolean;
  handlingCostVerified: boolean;
  paymentFeeVerified: boolean;
  localPriceVerified: boolean;
  /** All monetary inputs must already be converted to this same currency. */
  currency: string;
  supplierCostMinor: number;
  shippingCostMinor: number | null;
  handlingCostMinor: number | null;
  paymentFeeBasisPoints: number | null;
  localSellingPriceMinor: number | null;
  /** Primary country-specific demand evidence from Google Search data. */
  googleSearchDemand: OfferEvidenceSignal<GoogleSearchEvidenceSource> | null;
  /** Supporting independent local demand evidence, excluding supplier sales. */
  marketDemand: OfferEvidenceSignal<MarketDemandEvidenceSource> | null;
  supplierSales: OfferEvidenceSignal<SupplierSalesEvidenceSource> | null;
  deliveryDays: number | null;
  deliveryConfidence: number | null;
  supplierReliability: OfferEvidenceSignal<SupplierReliabilityEvidenceSource> | null;
  returnRatePercent: number | null;
  returnsConfidence: number | null;
}

export type SupplierOfferDecision =
  | "recommend_for_human_review"
  | "watchlist"
  | "insufficient_evidence"
  | "blocked";

export interface SupplierOfferComparisonResult {
  countryCode: OfferCountryCode;
  currency: string;
  landedCostMinor: number | null;
  paymentFeeMinor: number | null;
  netProfitMinor: number | null;
  netMarginPercent: number | null;
  opportunityScore: number | null;
  confidence: number;
  components: {
    googleSearchDemand: number | null;
    marketDemand: number | null;
    supplierSales: number | null;
    profitability: number | null;
    delivery: number | null;
    reliability: number | null;
    returns: number | null;
  };
  decision: SupplierOfferDecision;
  blockers: string[];
  missingSignals: string[];
}

const WEIGHTS = {
  googleSearchDemand: 35,
  marketDemand: 10,
  supplierSales: 5,
  profitability: 25,
  delivery: 10,
  reliability: 10,
  returns: 5,
} as const;

const MINIMUM_CONFIDENCE = 0.6;
const MINIMUM_SCORE = 65;

function validateScore(signal: OfferEvidenceSignal | null, name: string): void {
  if (signal === null) return;
  if (!Number.isFinite(signal.score) || signal.score < 0 || signal.score > 100) {
    throw new Error("Signal score must be between 0 and 100");
  }
  if (!Number.isFinite(signal.confidence) || signal.confidence < 0 || signal.confidence > 1) {
    throw new Error(`Signal confidence for "${name}" must be between 0 and 1`);
  }
  if (typeof signal.source !== "string" || signal.source.trim() === "") {
    throw new Error(`Signal source for "${name}" is required`);
  }
}

function validateMinor(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("Costs must be non-negative safe integers");
  }
}

function deliveryScore(days: number | null): number | null {
  if (days === null) return null;
  if (!Number.isSafeInteger(days) || days < 0) {
    throw new Error("Delivery days must be a non-negative safe integer");
  }
  if (days <= 2) return 100;
  if (days <= 4) return 90;
  if (days <= 7) return 75;
  if (days <= 10) return 55;
  if (days <= 14) return 30;
  return 0;
}

function profitabilityScore(marginPercent: number): number {
  if (marginPercent >= 50) return 100;
  if (marginPercent >= 45) return 90;
  if (marginPercent >= 40) return 85;
  if (marginPercent >= 30) return 75;
  if (marginPercent >= 20) return 55;
  if (marginPercent >= 10) return 25;
  if (marginPercent > 0) return 10;
  return 0;
}

function returnsScore(rate: number | null): number | null {
  if (rate === null) return null;
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error("Return rate must be between 0 and 100");
  }
  if (rate <= 2) return 100;
  if (rate <= 5) return 85;
  if (rate <= 8) return 70;
  if (rate <= 12) return 50;
  if (rate <= 20) return 25;
  return 0;
}

/**
 * Compares one supplier's exact offer for one country.
 *
 * Google Search demand is the primary demand signal and carries the largest
 * individual weight. A Google signal is required before an offer can be
 * recommended for human review. Supplier sales and local-market corroboration
 * remain separate signals. Monetary inputs must use the same currency and
 * already include any required FX conversion. Missing costs are never zero.
 * The result is decision support only and can never approve or publish.
 */
export function compareSupplierOffer(
  input: SupplierOfferComparisonInput,
): SupplierOfferComparisonResult {
  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported offer country");
  }
  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new Error("Currency must be a three-letter uppercase code");
  }

  validateMinor(input.supplierCostMinor);
  validateScore(input.googleSearchDemand, "googleSearchDemand");
  validateScore(input.marketDemand, "marketDemand");
  validateScore(input.supplierSales, "supplierSales");
  validateScore(input.supplierReliability, "supplierReliability");

  const blockers: string[] = [];
  if (!input.supplierApproved) blockers.push("supplier_not_approved");
  if (!input.onePieceAccepted || input.minimumOrderQuantity !== 1) {
    blockers.push("one_piece_not_confirmed");
  }
  if (!input.destinationShippingVerified) blockers.push("destination_shipping_not_verified");
  if (!input.stockConfirmed) blockers.push("stock_not_confirmed");
  if (!input.complianceCleared) blockers.push("category_compliance_not_cleared");
  if (!input.imageRightsVerified) blockers.push("image_rights_not_verified");
  if (!input.returnsPolicyVerified) blockers.push("returns_policy_not_verified");
  if (!input.supplierCostVerified) blockers.push("supplier_cost_not_verified");
  if (!input.shippingCostVerified) blockers.push("shipping_cost_not_verified");
  if (!input.handlingCostVerified) blockers.push("handling_cost_not_verified");
  if (!input.paymentFeeVerified) blockers.push("payment_fee_not_verified");
  if (!input.localPriceVerified) blockers.push("local_selling_price_not_verified");

  const costsComplete =
    input.shippingCostMinor !== null &&
    input.handlingCostMinor !== null &&
    input.paymentFeeBasisPoints !== null;
  if (!costsComplete) blockers.push("landed_cost_incomplete");

  for (const cost of [input.shippingCostMinor, input.handlingCostMinor]) {
    if (cost !== null) validateMinor(cost);
  }
  if (
    input.paymentFeeBasisPoints !== null &&
    (!Number.isSafeInteger(input.paymentFeeBasisPoints) ||
      input.paymentFeeBasisPoints < 0 ||
      input.paymentFeeBasisPoints >= 10000)
  ) {
    throw new Error("Payment fee must be a non-negative basis-point value below 10000");
  }
  if (input.localSellingPriceMinor !== null) {
    validateMinor(input.localSellingPriceMinor);
    if (input.localSellingPriceMinor <= 0) {
      throw new Error("Local selling price must be greater than zero");
    }
  } else {
    blockers.push("local_selling_price_missing");
  }

  const landedCostMinor = costsComplete
    ? input.supplierCostMinor + input.shippingCostMinor! + input.handlingCostMinor!
    : null;
  if (landedCostMinor !== null && !Number.isSafeInteger(landedCostMinor)) {
    throw new Error("Landed cost exceeds the safe integer range");
  }

  const paymentFeeMinor =
    input.localSellingPriceMinor !== null && input.paymentFeeBasisPoints !== null
      ? Math.ceil((input.localSellingPriceMinor * input.paymentFeeBasisPoints) / 10000)
      : null;
  if (paymentFeeMinor !== null && !Number.isSafeInteger(paymentFeeMinor)) {
    throw new Error("Payment fee exceeds the safe integer range");
  }
  const netProfitMinor =
    landedCostMinor !== null &&
    paymentFeeMinor !== null &&
    input.localSellingPriceMinor !== null
      ? input.localSellingPriceMinor - landedCostMinor - paymentFeeMinor
      : null;
  const netMarginPercent =
    netProfitMinor !== null && input.localSellingPriceMinor !== null
      ? Math.round((netProfitMinor / input.localSellingPriceMinor) * 10000) / 100
      : null;

  const profitability = netMarginPercent === null ? null : profitabilityScore(netMarginPercent);
  const delivery = deliveryScore(input.deliveryDays);
  const returns = returnsScore(input.returnRatePercent);
  if (input.deliveryConfidence !== null &&
    (!Number.isFinite(input.deliveryConfidence) || input.deliveryConfidence < 0 || input.deliveryConfidence > 1)) {
    throw new Error("Delivery confidence must be between 0 and 1");
  }
  if (input.returnsConfidence !== null &&
    (!Number.isFinite(input.returnsConfidence) || input.returnsConfidence < 0 || input.returnsConfidence > 1)) {
    throw new Error("Returns confidence must be between 0 and 1");
  }
  if (input.returnRatePercent !== null && input.returnsConfidence === null) {
    throw new Error("Returns confidence is required when a return rate is supplied");
  }
  if (input.deliveryDays !== null && input.deliveryConfidence === null) {
    throw new Error("Delivery confidence is required when delivery days are supplied");
  }

  const components = {
    googleSearchDemand: input.googleSearchDemand?.score ?? null,
    marketDemand: input.marketDemand?.score ?? null,
    supplierSales: input.supplierSales?.score ?? null,
    profitability,
    delivery,
    reliability: input.supplierReliability?.score ?? null,
    returns,
  };
  const profitabilityEvidenceVerified =
    input.supplierCostVerified &&
    input.shippingCostVerified &&
    input.handlingCostVerified &&
    input.paymentFeeVerified &&
    input.localPriceVerified;
  const confidences = {
    googleSearchDemand: input.googleSearchDemand?.confidence ?? null,
    marketDemand: input.marketDemand?.confidence ?? null,
    supplierSales: input.supplierSales?.confidence ?? null,
    profitability: profitability === null ? null : profitabilityEvidenceVerified ? 1 : 0.5,
    delivery: delivery === null ? null : input.deliveryConfidence,
    reliability: input.supplierReliability?.confidence ?? null,
    returns: returns === null ? null : input.returnsConfidence,
  };

  let availableWeight = 0;
  let weightedScore = 0;
  let weightedConfidence = 0;
  const missingSignals: string[] = [];
  for (const key of Object.keys(WEIGHTS) as Array<keyof typeof WEIGHTS>) {
    const score = components[key];
    const confidence = confidences[key];
    if (score === null || confidence === null) {
      missingSignals.push(key);
      continue;
    }
    const weight = WEIGHTS[key];
    availableWeight += weight;
    weightedScore += score * weight;
    weightedConfidence += confidence * weight;
  }

  const hasDemandEvidence = input.googleSearchDemand !== null || input.marketDemand !== null || input.supplierSales !== null;
  const opportunityScore =
    hasDemandEvidence && availableWeight > 0
      ? Math.round(weightedScore / availableWeight)
      : null;
  const confidence =
    Math.round((weightedConfidence / 100) * 1000) / 1000;

  let decision: SupplierOfferDecision;
  if (blockers.length > 0) {
    decision = "blocked";
  } else if (
    !hasDemandEvidence ||
    input.googleSearchDemand === null ||
    opportunityScore === null ||
    confidence < MINIMUM_CONFIDENCE
  ) {
    decision = "insufficient_evidence";
  } else if (opportunityScore >= MINIMUM_SCORE) {
    decision = "recommend_for_human_review";
  } else {
    decision = "watchlist";
  }

  return {
    countryCode: input.countryCode,
    currency: input.currency,
    landedCostMinor,
    paymentFeeMinor,
    netProfitMinor,
    netMarginPercent,
    opportunityScore,
    confidence,
    components,
    decision,
    blockers,
    missingSignals,
  };
}
