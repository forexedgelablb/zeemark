export type IntelligenceCountryCode = "LB" | "EG";

export interface IntelligenceSignal<Source extends string> {
  /** Normalized signal strength, not a raw order count. */
  score: number;
  /** Evidence confidence from 0 (untrusted) to 1 (verified/high confidence). */
  confidence: number;
  source: Source;
}

export type GoogleSearchDemandSource =
  | "google_ads_keyword_planner"
  | "google_trends";

export type MarketDemandSource =
  | "observed_market_orders"
  | "marketplace_rankings"
  | "zeemark_customer_behavior";

export type SupplierSalesSource =
  | "supplier_reported_orders"
  | "verified_supplier_order_data";

export type ProfitabilitySource = "verified_landed_cost" | "estimated_landed_cost";
export type DeliverySource = "verified_destination_delivery" | "estimated_destination_delivery";
export type ReliabilitySource = "verified_fulfillment_history" | "limited_supplier_history";
export type ReturnsSource = "verified_returns_policy" | "observed_returns_history";

export interface ProductOpportunityInput {
  countryCode: IntelligenceCountryCode;
  supplierApproved: boolean;
  onePieceAccepted: boolean;
  destinationShippingVerified: boolean;
  stockConfirmed: boolean;
  complianceCleared: boolean;
  imageRightsVerified: boolean;
  returnsPolicyVerified: boolean;
  completeCostModelVerified: boolean;
  googleSearchDemand: IntelligenceSignal<GoogleSearchDemandSource> | null;
  marketDemand: IntelligenceSignal<MarketDemandSource> | null;
  supplierSales: IntelligenceSignal<SupplierSalesSource> | null;
  profitability: IntelligenceSignal<ProfitabilitySource> | null;
  delivery: IntelligenceSignal<DeliverySource> | null;
  supplierReliability: IntelligenceSignal<ReliabilitySource> | null;
  returns: IntelligenceSignal<ReturnsSource> | null;
}

export type ProductOpportunityDecision =
  | "recommend_for_human_review"
  | "watchlist"
  | "insufficient_evidence"
  | "blocked";

export interface ProductOpportunityResult {
  countryCode: IntelligenceCountryCode;
  /** Weighted 0–100 score, normalized over available signals; null without popularity evidence. */
  opportunityScore: number | null;
  /** Evidence confidence on a fixed 0–1 scale; missing evidence contributes zero. */
  confidence: number;
  googleSearchDemandScore: number | null;
  marketDemandScore: number | null;
  supplierSalesScore: number | null;
  profitabilityScore: number | null;
  deliveryScore: number | null;
  supplierReliabilityScore: number | null;
  returnsScore: number | null;
  decision: ProductOpportunityDecision;
  blockers: string[];
  missingSignals: string[];
}

/**
 * Google Search is the largest single demand signal and a mandatory evidence
 * gate for recommendations. Supplier sales remain a separate, smaller signal.
 * Scores are normalized over available components; confidence is fixed-scale
 * so missing evidence reduces confidence instead of inflating it.
 */
const SIGNAL_WEIGHTS = {
  googleSearchDemand: 35,
  marketDemand: 10,
  supplierSales: 5,
  profitability: 25,
  delivery: 10,
  supplierReliability: 10,
  returns: 5,
} as const;

const MINIMUM_RECOMMENDATION_CONFIDENCE = 0.6;
const MINIMUM_RECOMMENDATION_SCORE = 65;

function validateSignal<Source extends string>(
  signal: IntelligenceSignal<Source> | null,
  name: string,
): void {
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

/**
 * Ranks a product opportunity for one country without conflating supplier
 * popularity with market demand. Unknown signals are never fabricated.
 * Hard gates always override the score and the result is only a recommendation
 * for human review, never an approval or publication command.
 */
export function rankProductOpportunity(input: ProductOpportunityInput): ProductOpportunityResult {
  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported intelligence country");
  }

  validateSignal(input.googleSearchDemand, "googleSearchDemand");
  validateSignal(input.marketDemand, "marketDemand");
  validateSignal(input.supplierSales, "supplierSales");
  validateSignal(input.profitability, "profitability");
  validateSignal(input.delivery, "delivery");
  validateSignal(input.supplierReliability, "supplierReliability");
  validateSignal(input.returns, "returns");

  const blockers: string[] = [];
  if (!input.supplierApproved) blockers.push("supplier_not_approved");
  if (!input.onePieceAccepted) blockers.push("one_piece_not_confirmed");
  if (!input.destinationShippingVerified) blockers.push("destination_shipping_not_verified");
  if (!input.stockConfirmed) blockers.push("stock_not_confirmed");
  if (!input.complianceCleared) blockers.push("category_compliance_not_cleared");
  if (!input.imageRightsVerified) blockers.push("image_rights_not_verified");
  if (!input.returnsPolicyVerified) blockers.push("returns_policy_not_verified");
  if (!input.completeCostModelVerified) blockers.push("complete_cost_model_not_verified");

  const signals = [
    ["googleSearchDemand", input.googleSearchDemand, SIGNAL_WEIGHTS.googleSearchDemand],
    ["marketDemand", input.marketDemand, SIGNAL_WEIGHTS.marketDemand],
    ["supplierSales", input.supplierSales, SIGNAL_WEIGHTS.supplierSales],
    ["profitability", input.profitability, SIGNAL_WEIGHTS.profitability],
    ["delivery", input.delivery, SIGNAL_WEIGHTS.delivery],
    ["supplierReliability", input.supplierReliability, SIGNAL_WEIGHTS.supplierReliability],
    ["returns", input.returns, SIGNAL_WEIGHTS.returns],
  ] as const;

  let availableWeight = 0;
  let weightedScore = 0;
  let weightedConfidence = 0;
  const missingSignals: string[] = [];

  for (const [name, signal, weight] of signals) {
    if (signal === null) {
      missingSignals.push(name);
      continue;
    }
    availableWeight += weight;
    weightedScore += signal.score * weight;
    weightedConfidence += signal.confidence * weight;
  }

  const hasPopularityEvidence =
    input.googleSearchDemand !== null ||
    input.marketDemand !== null ||
    input.supplierSales !== null;
  const opportunityScore =
    hasPopularityEvidence && availableWeight > 0
      ? Math.round(weightedScore / availableWeight)
      : null;
  const confidence = Math.round((weightedConfidence / 100) * 1000) / 1000;

  let decision: ProductOpportunityDecision;
  if (blockers.length > 0) {
    decision = "blocked";
  } else if (
    input.googleSearchDemand === null ||
    !hasPopularityEvidence ||
    confidence < MINIMUM_RECOMMENDATION_CONFIDENCE ||
    opportunityScore === null
  ) {
    decision = "insufficient_evidence";
  } else if (opportunityScore >= MINIMUM_RECOMMENDATION_SCORE) {
    decision = "recommend_for_human_review";
  } else {
    decision = "watchlist";
  }

  return {
    countryCode: input.countryCode,
    opportunityScore,
    confidence,
    googleSearchDemandScore: input.googleSearchDemand?.score ?? null,
    marketDemandScore: input.marketDemand?.score ?? null,
    supplierSalesScore: input.supplierSales?.score ?? null,
    profitabilityScore: input.profitability?.score ?? null,
    deliveryScore: input.delivery?.score ?? null,
    supplierReliabilityScore: input.supplierReliability?.score ?? null,
    returnsScore: input.returns?.score ?? null,
    decision,
    blockers,
    missingSignals,
  };
}
