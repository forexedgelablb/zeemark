export interface PricingInput {
  supplierCostMinor: number;
  deliveryCostMinor: number;
  markupBasisPoints: number;
  platformFeeBasisPoints: number;
  currency: string;
}

export interface PricingResult {
  landedCostMinor: number;
  customerPriceMinor: number;
  platformFeeMinor: number;
  supplierAndDeliveryMinor: number;
  projectedNetProfitMinor: number;
  currency: string;
}

/**
 * Calculates a customer-facing price in integer minor currency units.
 *
 * The markup is applied to landed cost. The platform fee is then grossed up
 * so the expected fee does not silently reduce the configured markup.
 * This is a pricing estimate only; taxes, FX conversion, discounts, returns,
 * and provider-specific payment charges must be modeled separately.
 */
export function calculateRetailPrice(input: PricingInput): PricingResult {
  const {
    supplierCostMinor,
    deliveryCostMinor,
    markupBasisPoints,
    platformFeeBasisPoints,
    currency,
  } = input;

  if (
    !Number.isSafeInteger(supplierCostMinor) ||
    !Number.isSafeInteger(deliveryCostMinor) ||
    supplierCostMinor < 0 ||
    deliveryCostMinor < 0
  ) {
    throw new Error("Costs must be non-negative safe integers");
  }

  if (!Number.isSafeInteger(markupBasisPoints) || markupBasisPoints < 0) {
    throw new Error("Markup must be a non-negative safe integer");
  }

  if (
    !Number.isSafeInteger(platformFeeBasisPoints) ||
    platformFeeBasisPoints < 0 ||
    platformFeeBasisPoints >= 10000
  ) {
    throw new Error("Platform fee must be below 10000 basis points");
  }

  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Currency must be a three-letter uppercase code");
  }

  const landedCostMinor = supplierCostMinor + deliveryCostMinor;
  if (!Number.isSafeInteger(landedCostMinor)) {
    throw new Error("Landed cost exceeds the safe integer range");
  }

  const targetBeforePlatformFee =
    (landedCostMinor * (10000 + markupBasisPoints)) / 10000;
  const customerPriceMinor = Math.ceil(
    targetBeforePlatformFee / (1 - platformFeeBasisPoints / 10000),
  );

  if (!Number.isSafeInteger(customerPriceMinor)) {
    throw new Error("Calculated customer price exceeds the safe integer range");
  }

  const platformFeeMinor = Math.ceil(
    (customerPriceMinor * platformFeeBasisPoints) / 10000,
  );

  return {
    landedCostMinor,
    customerPriceMinor,
    platformFeeMinor,
    supplierAndDeliveryMinor: landedCostMinor,
    projectedNetProfitMinor:
      customerPriceMinor - platformFeeMinor - landedCostMinor,
    currency,
  };
}
