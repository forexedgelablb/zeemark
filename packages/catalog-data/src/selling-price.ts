export interface SellingPriceInput {
  currency: string;
  supplierCostMinor: number | null;
  internationalFreightMinor: number | null;
  customsDutiesMinor: number | null;
  packagingMinor: number | null;
  handlingMinor: number | null;
  localDeliveryMinor: number | null;
  fixedPaymentFeeMinor: number | null;
  returnsReserveMinor: number | null;
  paymentFeeBps: number;
  targetMarginBps: number;
}

export interface SellingPriceResult {
  currency: string;
  publishable: boolean;
  blockers: string[];
  totalFixedCostMinor: number | null;
  customerPriceMinor: number | null;
  estimatedPaymentFeeMinor: number | null;
  estimatedGrossProfitMinor: number | null;
  actualGrossMarginBps: number | null;
}

const requiredCosts = [
  ["supplierCostMinor", "Supplier cost"],
  ["internationalFreightMinor", "International freight cost"],
  ["customsDutiesMinor", "Customs duties"],
  ["packagingMinor", "Packaging cost"],
  ["handlingMinor", "Handling cost"],
  ["localDeliveryMinor", "Local delivery cost"],
  ["fixedPaymentFeeMinor", "Fixed payment fee"],
  ["returnsReserveMinor", "Returns reserve"],
] as const;

/**
 * Calculates a customer price in the currency's minor units.
 * Percentage payment fees and target gross margin are both charged against
 * the selling price. All landed-cost inputs must be known before publication.
 * Tax/duty amounts must be supplied as explicit costs; this function never
 * guesses tax rates, exchange rates, shipping, or customs classifications.
 */
export function calculateSellingPrice(input: SellingPriceInput): SellingPriceResult {
  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new Error("Currency must be a three-letter uppercase ISO code.");
  }

  for (const [field, label] of requiredCosts) {
    const value = input[field];
    if (value === null) continue;
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${label} must be a non-negative safe integer in minor currency units.`);
    }
  }

  for (const [rate, label] of [
    [input.paymentFeeBps, "Payment fee rate"],
    [input.targetMarginBps, "Target margin rate"],
  ] as const) {
    if (!Number.isInteger(rate) || rate < 0 || rate >= 10_000) {
      throw new Error(`${label} must be a whole number from 0 to 9999 basis points.`);
    }
  }

  if (input.paymentFeeBps + input.targetMarginBps >= 10_000) {
    throw new Error("The combined payment fee and target margin rates must be below 100%.");
  }

  const blockers = requiredCosts
    .filter(([field]) => input[field] === null)
    .map(([, label]) => `${label} is missing.`);

  if (blockers.length) {
    return {
      currency: input.currency,
      publishable: false,
      blockers,
      totalFixedCostMinor: null,
      customerPriceMinor: null,
      estimatedPaymentFeeMinor: null,
      estimatedGrossProfitMinor: null,
      actualGrossMarginBps: null,
    };
  }

  const totalFixedCostMinor = requiredCosts.reduce(
    (total, [field]) => total + (input[field] as number),
    0,
  );
  if (!Number.isSafeInteger(totalFixedCostMinor)) {
    throw new Error("Total landed cost exceeds the safe integer range.");
  }
  if (input.supplierCostMinor === 0) {
    throw new Error("Supplier cost must be greater than zero.");
  }

  const denominator = BigInt(10_000 - input.paymentFeeBps - input.targetMarginBps);
  const fixedCost = BigInt(totalFixedCostMinor);
  const price = (fixedCost * BigInt(10_000) + denominator - BigInt(1)) / denominator;
  if (price > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Calculated customer price exceeds the safe integer range.");
  }
  const customerPriceMinor = Number(price);

  const estimatedPaymentFeeMinor = Number(
    (price * BigInt(input.paymentFeeBps) + BigInt(9_999)) / BigInt(10_000),
  );
  const estimatedGrossProfitMinor =
    customerPriceMinor - totalFixedCostMinor - estimatedPaymentFeeMinor;
  const actualGrossMarginBps = Number(
    (BigInt(estimatedGrossProfitMinor) * BigInt(10_000)) / price,
  );

  return {
    currency: input.currency,
    publishable: true,
    blockers: [],
    totalFixedCostMinor,
    customerPriceMinor,
    estimatedPaymentFeeMinor,
    estimatedGrossProfitMinor,
    actualGrossMarginBps,
  };
}
