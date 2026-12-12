export * from "./cart-validation.js";
export * from "./supplier-qualification.js";
export * from "./product-intelligence.js";
export * from "./supplier-catalogue-intake.js";
export * from "./intelligence-query.js";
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


export type ProductCountryCode = "LB" | "EG";
export type ProductReviewStatus = "draft" | "pending_review" | "approved" | "rejected";
export type SupplierAvailability = "in_stock" | "out_of_stock" | "unknown";

export interface CatalogProductInput {
  id: string;
  countryCode: ProductCountryCode;
  supplierId: string;
  supplierProductId: string;
  title: string;
  description?: string;
  categoryPath: string[];
  currency: string;
  supplierCostMinor: number;
  deliveryCostMinor: number;
  reviewStatus: ProductReviewStatus;
  availability: SupplierAvailability;
}

export interface CatalogProduct extends CatalogProductInput {
  description: string;
  categoryPath: string[];
}

/**
 * Validates and normalizes a supplier-sourced product for the country catalog.
 * Imported products default to a review state; publishing remains a separate
 * explicit decision and requires both approval and confirmed availability.
 */
export function createCatalogProduct(input: CatalogProductInput): CatalogProduct {
  const requiredText: Array<[string, string]> = [
    [input.id, "Product id is required"],
    [input.supplierId, "Supplier id is required"],
    [input.supplierProductId, "Supplier product id is required"],
    [input.title, "Product title is required"],
  ];

  for (const [value, message] of requiredText) {
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(message);
    }
  }

  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported product country");
  }

  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new Error("Currency must be a three-letter uppercase code");
  }

  if (
    !Number.isSafeInteger(input.supplierCostMinor) ||
    !Number.isSafeInteger(input.deliveryCostMinor) ||
    input.supplierCostMinor < 0 ||
    input.deliveryCostMinor < 0
  ) {
    throw new Error("Product costs must be non-negative safe integers");
  }

  if (
    !Array.isArray(input.categoryPath) ||
    input.categoryPath.length === 0 ||
    input.categoryPath.some((part) => typeof part !== "string" || part.trim() === "")
  ) {
    throw new Error("At least one valid category is required");
  }

  const statuses: ProductReviewStatus[] = ["draft", "pending_review", "approved", "rejected"];
  if (!statuses.includes(input.reviewStatus)) {
    throw new Error("Invalid product review status");
  }

  const availability: SupplierAvailability[] = ["in_stock", "out_of_stock", "unknown"];
  if (!availability.includes(input.availability)) {
    throw new Error("Invalid supplier availability");
  }

  return {
    ...input,
    id: input.id.trim(),
    supplierId: input.supplierId.trim(),
    supplierProductId: input.supplierProductId.trim(),
    title: input.title.trim(),
    description: input.description?.trim() ?? "",
    categoryPath: input.categoryPath.map((part) => part.trim()),
  };
}

export function canPublishProduct(product: CatalogProduct): boolean {
  return product.reviewStatus === "approved" && product.availability === "in_stock";
}

export * from "./non-binding-order-request.js";

export * from "./supplier-offer-decision.js";
