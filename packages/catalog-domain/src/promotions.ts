export interface PromotionEvaluationInput {
  originalPriceMinor: number;
  offerPriceMinor: number;
  supplierOfferCostMinor: number;
  deliveryCostMinor: number;
  platformFeeBasisPoints: number;
  minimumProfitMinor: number;
  startsAt: string;
  endsAt: string;
}

export interface PromotionEvaluation {
  discountBasisPoints: number;
  platformFeeMinor: number;
  projectedProfitMinor: number;
  isWithinSchedule: boolean;
  meetsMinimumProfit: boolean;
  canPublish: boolean;
}

/**
 * Deterministic promotion guardrails. This is a pricing/schedule check, not
 * an AI decision or a substitute for staff approval and supplier verification.
 */
export function evaluatePromotion(
  input: PromotionEvaluationInput,
  now = new Date(),
): PromotionEvaluation {
  const nonNegativeIntegers: Array<[number, string]> = [
    [input.originalPriceMinor, "Original price"],
    [input.offerPriceMinor, "Offer price"],
    [input.supplierOfferCostMinor, "Supplier offer cost"],
    [input.deliveryCostMinor, "Delivery cost"],
    [input.minimumProfitMinor, "Minimum profit"],
  ];

  for (const [value, label] of nonNegativeIntegers) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${label} must be a non-negative safe integer`);
    }
  }

  if (input.originalPriceMinor <= 0 || input.offerPriceMinor <= 0) {
    throw new Error("Promotion prices must be greater than zero");
  }
  if (input.offerPriceMinor >= input.originalPriceMinor) {
    throw new Error("Offer price must be lower than the regular price");
  }
  if (
    !Number.isSafeInteger(input.platformFeeBasisPoints) ||
    input.platformFeeBasisPoints < 0 ||
    input.platformFeeBasisPoints >= 10000
  ) {
    throw new Error("Platform fee must be below 10000 basis points");
  }

  const startsAt = Date.parse(input.startsAt);
  const endsAt = Date.parse(input.endsAt);
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) {
    throw new Error("Promotion end must be after its start");
  }
  if (!Number.isFinite(now.getTime())) {
    throw new Error("Current time must be valid");
  }

  const platformFeeMinor = Math.ceil(
    (input.offerPriceMinor * input.platformFeeBasisPoints) / 10000,
  );
  const projectedProfitMinor =
    input.offerPriceMinor -
    platformFeeMinor -
    input.supplierOfferCostMinor -
    input.deliveryCostMinor;
  const isWithinSchedule = now.getTime() >= startsAt && now.getTime() < endsAt;
  const meetsMinimumProfit = projectedProfitMinor >= input.minimumProfitMinor;

  return {
    discountBasisPoints: Math.round(
      ((input.originalPriceMinor - input.offerPriceMinor) * 10000) /
        input.originalPriceMinor,
    ),
    platformFeeMinor,
    projectedProfitMinor,
    isWithinSchedule,
    meetsMinimumProfit,
    canPublish: isWithinSchedule && meetsMinimumProfit,
  };
}
