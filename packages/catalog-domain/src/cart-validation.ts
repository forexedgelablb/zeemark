export type CartCountryCode = "LB" | "EG";

export interface CartLineCandidate {
  productId: string;
  countryCode: CartCountryCode;
  currency: string;
  quantity: number;
  unitPriceMinor: number;
  reviewStatus: "draft" | "pending_review" | "approved" | "rejected";
  availability: "in_stock" | "out_of_stock" | "unknown";
  stockCheckedAt: string;
  priceValidUntil: string;
  deliveryAvailable: boolean;
}

export interface CartValidationOptions {
  countryCode: CartCountryCode;
  now?: Date;
  maximumStockAgeMs?: number;
  maximumQuantityPerProduct?: number;
}

export interface ValidatedCart {
  countryCode: CartCountryCode;
  currency: string;
  lines: Array<CartLineCandidate & { lineTotalMinor: number }>;
  subtotalMinor: number;
}

const DEFAULT_MAXIMUM_STOCK_AGE_MS = 24 * 60 * 60 * 1000;

function parseTimestamp(value: string, label: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} must be a valid timestamp`);
  }
  return parsed;
}

/**
 * Validates a non-binding cart snapshot before checkout is enabled.
 * It deliberately does not create an order, reserve stock or initiate payment.
 */
export function validateCart(
  candidates: CartLineCandidate[],
  options: CartValidationOptions,
): ValidatedCart {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error("Cart cannot be empty");
  }

  if (options.countryCode !== "LB" && options.countryCode !== "EG") {
    throw new Error("Unsupported cart country");
  }

  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) {
    throw new Error("Current time must be valid");
  }

  const maximumStockAgeMs =
    options.maximumStockAgeMs ?? DEFAULT_MAXIMUM_STOCK_AGE_MS;
  const maximumQuantity = options.maximumQuantityPerProduct ?? 10;

  if (!Number.isSafeInteger(maximumStockAgeMs) || maximumStockAgeMs <= 0) {
    throw new Error("Maximum stock age must be a positive safe integer");
  }
  if (!Number.isSafeInteger(maximumQuantity) || maximumQuantity < 1) {
    throw new Error("Maximum quantity must be a positive safe integer");
  }

  const seenProducts = new Set<string>();
  let currency: string | undefined;
  let subtotalMinor = 0;

  const lines = candidates.map((candidate) => {
    const productId = candidate.productId.trim();
    if (!productId) {
      throw new Error("Product id is required");
    }
    if (seenProducts.has(productId)) {
      throw new Error("Duplicate product lines must be combined");
    }
    seenProducts.add(productId);

    if (candidate.countryCode !== options.countryCode) {
      throw new Error("Product country does not match the marketplace");
    }
    if (candidate.reviewStatus !== "approved" || candidate.availability !== "in_stock") {
      throw new Error("Only approved, in-stock products can enter the cart");
    }
    if (!candidate.deliveryAvailable) {
      throw new Error("Delivery is not available for this product and route");
    }
    if (!/^[A-Z]{3}$/.test(candidate.currency)) {
      throw new Error("Product currency must be a three-letter uppercase code");
    }
    if (currency && currency !== candidate.currency) {
      throw new Error("A cart cannot contain mixed currencies");
    }
    currency = candidate.currency;

    if (
      !Number.isSafeInteger(candidate.quantity) ||
      candidate.quantity < 1 ||
      candidate.quantity > maximumQuantity
    ) {
      throw new Error(`Quantity must be an integer between 1 and ${maximumQuantity}`);
    }
    if (!Number.isSafeInteger(candidate.unitPriceMinor) || candidate.unitPriceMinor <= 0) {
      throw new Error("Unit price must be a positive safe integer");
    }

    const stockCheckedAt = parseTimestamp(candidate.stockCheckedAt, "Stock check");
    if (stockCheckedAt > nowMs || nowMs - stockCheckedAt > maximumStockAgeMs) {
      throw new Error("Stock confirmation is stale; refresh availability before checkout");
    }

    const priceValidUntil = parseTimestamp(candidate.priceValidUntil, "Price validity");
    if (priceValidUntil <= nowMs) {
      throw new Error("Product price has expired; refresh the price before checkout");
    }

    const lineTotalMinor = candidate.quantity * candidate.unitPriceMinor;
    if (!Number.isSafeInteger(lineTotalMinor)) {
      throw new Error("Cart line total exceeds the safe integer range");
    }

    subtotalMinor += lineTotalMinor;
    if (!Number.isSafeInteger(subtotalMinor)) {
      throw new Error("Cart total exceeds the safe integer range");
    }

    return { ...candidate, productId, lineTotalMinor };
  });

  if (!currency) {
    throw new Error("Cart currency could not be determined");
  }

  return {
    countryCode: options.countryCode,
    currency,
    lines,
    subtotalMinor,
  };
}
