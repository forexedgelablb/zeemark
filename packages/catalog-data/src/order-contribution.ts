export interface OrderContributionInput {
  currency: string;
  merchandiseRevenueMinor: number | null;
  shippingChargedMinor: number | null;
  discountsMinor: number | null;
  supplierCostMinor: number | null;
  supplierDispatchMinor: number | null;
  importDutyTaxMinor: number | null;
  packagingHandlingMinor: number | null;
  courierCostMinor: number | null;
  fixedPaymentFeeMinor: number | null;
  paymentFeeBps: number;
  returnsFailedDeliveryReserveMinor: number | null;
  customerAcquisitionCostMinor: number | null;
  targetContributionMarginBps: number;
}

export interface OrderContributionResult {
  currency: string;
  calculable: boolean;
  blockers: string[];
  netRevenueMinor: number | null;
  estimatedPaymentFeeMinor: number | null;
  shippingRecoveryMinor: number | null;
  netCourierCostMinor: number | null;
  totalVariableCostMinor: number | null;
  contributionBeforeCacMinor: number | null;
  breakEvenCacMinor: number | null;
  customerAcquisitionCostMinor: number | null;
  contributionProfitMinor: number | null;
  contributionMarginBps: number | null;
  targetContributionMarginBps: number;
  meetsTargetContributionMargin: boolean;
  isContributionPositive: boolean;
}

const requiredCosts = [
  ["merchandiseRevenueMinor", "Merchandise revenue"],
  ["shippingChargedMinor", "Shipping charged to customer"],
  ["discountsMinor", "Discounts"],
  ["supplierCostMinor", "Supplier cost"],
  ["supplierDispatchMinor", "Supplier dispatch cost"],
  ["importDutyTaxMinor", "Import duty and tax cost"],
  ["packagingHandlingMinor", "Packaging and handling cost"],
  ["courierCostMinor", "Courier cost"],
  ["fixedPaymentFeeMinor", "Fixed payment fee"],
  ["returnsFailedDeliveryReserveMinor", "Returns and failed-delivery reserve"],
  ["customerAcquisitionCostMinor", "Customer acquisition cost"],
] as const;

function floorDivide(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return numerator < BigInt(0) && remainder !== BigInt(0)
    ? quotient - BigInt(1)
    : quotient;
}

function asSafeNumber(value: bigint, label: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error(`${label} exceeds the safe integer range.`);
  }
  return Number(value);
}

/**
 * Calculates order-level contribution after discounts, supplier and fulfilment
 * costs, payment fees, returns/failed-delivery reserve and customer acquisition.
 * Revenue inputs should exclude taxes collected on behalf of tax authorities.
 * This is a contribution measure before fixed company overhead.
 */
export function calculateOrderContribution(
  input: OrderContributionInput,
): OrderContributionResult {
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
    [input.targetContributionMarginBps, "Target contribution margin rate"],
  ] as const) {
    if (!Number.isInteger(rate) || rate < 0 || rate >= 10_000) {
      throw new Error(`${label} must be a whole number from 0 to 9999 basis points.`);
    }
  }

  const blockers = requiredCosts
    .filter(([field]) => input[field] === null)
    .map(([, label]) => `${label} is missing.`);

  if (blockers.length) {
    return {
      currency: input.currency,
      calculable: false,
      blockers,
      netRevenueMinor: null,
      estimatedPaymentFeeMinor: null,
      shippingRecoveryMinor: null,
      netCourierCostMinor: null,
      totalVariableCostMinor: null,
      contributionBeforeCacMinor: null,
      breakEvenCacMinor: null,
      customerAcquisitionCostMinor: null,
      contributionProfitMinor: null,
      contributionMarginBps: null,
      targetContributionMarginBps: input.targetContributionMarginBps,
      meetsTargetContributionMargin: false,
      isContributionPositive: false,
    };
  }

  const merchandiseRevenue = BigInt(input.merchandiseRevenueMinor!);
  const discounts = BigInt(input.discountsMinor!);
  if (discounts > merchandiseRevenue) {
    throw new Error("Discounts cannot exceed merchandise revenue.");
  }

  // Customer-paid delivery is treated as a pass-through, not merchandise
  // revenue. It can offset courier expense up to the actual courier cost.
  const netRevenue = merchandiseRevenue - discounts;
  if (netRevenue <= BigInt(0)) {
    throw new Error("Net merchandise revenue must be greater than zero.");
  }

  // Payment processors generally charge on the full amount collected,
  // including shipping charged to the customer.
  const transactionAmount = netRevenue + BigInt(input.shippingChargedMinor!);
  const percentagePaymentFee = (
    transactionAmount * BigInt(input.paymentFeeBps) + BigInt(9_999)
  ) / BigInt(10_000);
  const paymentFee = percentagePaymentFee + BigInt(input.fixedPaymentFeeMinor!);

  const courierCost = BigInt(input.courierCostMinor!);
  const shippingRecovery = [
    BigInt(input.shippingChargedMinor!),
    courierCost,
  ].reduce((left, right) => left < right ? left : right);
  const netCourierCost = courierCost - shippingRecovery;

  const fixedVariableCosts =
    BigInt(input.supplierCostMinor!) +
    BigInt(input.supplierDispatchMinor!) +
    BigInt(input.importDutyTaxMinor!) +
    BigInt(input.packagingHandlingMinor!) +
    netCourierCost +
    paymentFee +
    BigInt(input.returnsFailedDeliveryReserveMinor!);

  const contributionBeforeCac = netRevenue - fixedVariableCosts;
  const acquisitionCost = BigInt(input.customerAcquisitionCostMinor!);
  const contribution = contributionBeforeCac - acquisitionCost;
  const totalVariableCosts = fixedVariableCosts + acquisitionCost;
  const contributionMargin = floorDivide(
    contribution * BigInt(10_000),
    netRevenue,
  );

  const contributionBeforeCacMinor = asSafeNumber(
    contributionBeforeCac,
    "Contribution before acquisition cost",
  );
  const contributionProfitMinor = asSafeNumber(contribution, "Contribution profit");
  const contributionMarginBps = asSafeNumber(contributionMargin, "Contribution margin");
  const targetMet = contributionMargin >= BigInt(input.targetContributionMarginBps);

  return {
    currency: input.currency,
    calculable: true,
    blockers: [],
    netRevenueMinor: asSafeNumber(netRevenue, "Net revenue"),
    estimatedPaymentFeeMinor: asSafeNumber(paymentFee, "Payment fee"),
    shippingRecoveryMinor: asSafeNumber(shippingRecovery, "Shipping recovery"),
    netCourierCostMinor: asSafeNumber(netCourierCost, "Net courier cost"),
    totalVariableCostMinor: asSafeNumber(totalVariableCosts, "Total variable cost"),
    contributionBeforeCacMinor,
    breakEvenCacMinor: Math.max(0, contributionBeforeCacMinor),
    customerAcquisitionCostMinor: asSafeNumber(acquisitionCost, "Customer acquisition cost"),
    contributionProfitMinor,
    contributionMarginBps,
    targetContributionMarginBps: input.targetContributionMarginBps,
    meetsTargetContributionMargin: targetMet,
    isContributionPositive: contribution > BigInt(0),
  };
}
