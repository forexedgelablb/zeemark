export type IntelligenceCountryCode = "LB" | "EG";

export interface IntelligenceSignal<Source extends string> {
  /** Normalized signal strength, not a raw order count. */
  score: number;
  /** Evidence confidence from 0 (untrusted) to 1 (verified/high confidence). */
  confidence: number;
  source: Source;
}

export type MarketDemandSource =
  | "observed_market_orders"
  | "marketplace_rankings"
  | "search_trends"
  | "zeemark_customer_behavior";

export type SupplierSalesSource =
  | "supplier_reported_orders"
  | "verified_supplier_order_data";

export type ProfitabilitySource = "verified_landed_cost" | "estimated_landed_cost";
export type ReliabilitySource = "verified_fulfillment_history" | "limited_supplier_history";

export interface ProductOpportunityInput {
  countryCode: IntelligenceCountryCode;
  supplierApproved: boolean;
  onePieceAccepted: boolean;
  destinationShippingVerified: boolean;
  stockConfirmed: boolean;
  complianceCleared: boolean;
  imageRightsVerified: boolean;
  marketDemand: IntelligenceSignal<MarketDemandSource> | null;
  supplierSales: IntelligenceSignal<SupplierSalesSource> | null;
  profitability: IntelligenceSignal<ProfitabilitySource> | null;
  supplierReliability: IntelligenceSignal<ReliabilitySource> | null;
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
  marketDemandScore: number | null;
  supplierSalesScore: number | null;
  profitabilityScore: number | null;
  supplierReliabilityScore: number | null;
  decision: ProductOpportunityDecision;
  blockers: string[];
  missingSignals: string[];
}

const SIGNAL_WEIGHTS = {
  marketDemand: 35,
  supplierSales: 25,
  profitability: 25,
  supplierReliability: 15,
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
 * popularity with observed market demand. Unknown signals are never fabricated.
 * Hard gates always override the score and the result is only a recommendation
 * for human review, never an approval or publication command.
 */
export function rankProductOpportunity(input: ProductOpportunityInput): ProductOpportunityResult {
  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported intelligence country");
  }

  validateSignal(input.marketDemand, "marketDemand");
  validateSignal(input.supplierSales, "supplierSales");
  validateSignal(input.profitability, "profitability");
  validateSignal(input.supplierReliability, "supplierReliability");

  const blockers: string[] = [];
  if (!input.supplierApproved) blockers.push("supplier_not_approved");
  if (!input.onePieceAccepted) blockers.push("one_piece_not_confirmed");
  if (!input.destinationShippingVerified) blockers.push("destination_shipping_not_verified");
  if (!input.stockConfirmed) blockers.push("stock_not_confirmed");
  if (!input.complianceCleared) blockers.push("category_compliance_not_cleared");
  if (!input.imageRightsVerified) blockers.push("image_rights_not_verified");

  const signals = [
    ["marketDemand", input.marketDemand, SIGNAL_WEIGHTS.marketDemand],
    ["supplierSales", input.supplierSales, SIGNAL_WEIGHTS.supplierSales],
    ["profitability", input.profitability, SIGNAL_WEIGHTS.profitability],
    ["supplierReliability", input.supplierReliability, SIGNAL_WEIGHTS.supplierReliability],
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

  const hasPopularityEvidence = input.marketDemand !== null || input.supplierSales !== null;
  const opportunityScore =
    hasPopularityEvidence && availableWeight > 0
      ? Math.round(weightedScore / availableWeight)
      : null;
  const confidence = Math.round((weightedConfidence / 100) * 1000) / 1000;

  let decision: ProductOpportunityDecision;
  if (blockers.length > 0) {
    decision = "blocked";
  } else if (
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
    marketDemandScore: input.marketDemand?.score ?? null,
    supplierSalesScore: input.supplierSales?.score ?? null,
    profitabilityScore: input.profitability?.score ?? null,
    supplierReliabilityScore: input.supplierReliability?.score ?? null,
    decision,
    blockers,
    missingSignals,
  };
}
