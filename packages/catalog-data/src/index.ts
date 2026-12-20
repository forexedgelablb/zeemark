import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MarketplaceCountry = "LB" | "EG";
export type ProductReviewStatus = "draft" | "pending_review" | "approved" | "rejected";
export type ProductAvailability = "in_stock" | "out_of_stock" | "unknown";

/**
 * Formats a database minor-unit amount using the currency's actual ISO fraction
 * digits. PostgreSQL bigint values may arrive as strings through PostgREST.
 */
export function formatMinorCurrency(
  amountMinor: number | string,
  currency: string,
  locale = "en-US",
): string {
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Currency must be a three-letter uppercase code");
  }

  if (typeof amountMinor === "string" && !/^(0|[1-9][0-9]*)$/.test(amountMinor)) {
    throw new Error("Price amount must be a non-negative integer");
  }

  const amount = Number(amountMinor);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new Error("Price amount exceeds the safe integer range");
  }

  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  });
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 2;

  return formatter.format(amount / 10 ** fractionDigits);
}

export interface CatalogEnvironment {
  supabaseUrl: string;
  supabaseAnonKey: string;
  countryCode: MarketplaceCountry;
}

export interface PublicCategory {
  id: string;
  country_code: MarketplaceCountry;
  parent_id: string | null;
  slug: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface PublicProduct {
  id: string;
  country_code: MarketplaceCountry;
  category_id: string;
  title: string;
  description: string;
  currency: string;
  availability: "in_stock";
  image_url: string | null;
  published_at: string;
}

export interface PublicPrice {
  id: string;
  country_code: MarketplaceCountry;
  product_id: string;
  customer_price_minor: number | string;
  currency: string;
  effective_from: string;
}

export interface PublicCatalog {
  categories: PublicCategory[];
  products: PublicProduct[];
  prices: PublicPrice[];
}

/**
 * Creates a browser-safe client using only the public anon key.
 * Never pass a service-role key to storefront code.
 */
export function createZeemarktCatalogClient(
  environment: CatalogEnvironment,
): SupabaseClient {
  if (!environment.supabaseUrl.trim() || !environment.supabaseAnonKey.trim()) {
    throw new Error("Supabase URL and anon key are required");
  }

  if (environment.countryCode !== "LB" && environment.countryCode !== "EG") {
    throw new Error("Unsupported ZEEMARKT country");
  }

  return createBrowserClient(environment.supabaseUrl, environment.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/**
 * Fetches only customer-safe columns. Database grants and RLS are the
 * security boundary; this country filter is an additional query constraint.
 */
export async function getPublicCatalog(
  client: SupabaseClient,
  countryCode: MarketplaceCountry,
): Promise<PublicCatalog> {
  const [categoryResult, productResult, priceResult] = await Promise.all([
    client
      .from("categories")
      .select("id,country_code,parent_id,slug,name,sort_order,is_active")
      .eq("country_code", countryCode)
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    client
      .from("products")
      .select("id,country_code,category_id,title,description,currency,availability,image_url,published_at")
      .eq("country_code", countryCode)
      .eq("review_status", "approved")
      .eq("availability", "in_stock")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false }),
    client
      .from("product_price_rules")
      .select("id,country_code,product_id,customer_price_minor,currency,effective_from")
      .eq("country_code", countryCode)
      .order("effective_from", { ascending: false }),
  ]);

  if (categoryResult.error) throw categoryResult.error;
  if (productResult.error) throw productResult.error;
  if (priceResult.error) throw priceResult.error;

  return {
    categories: (categoryResult.data ?? []) as PublicCategory[],
    products: (productResult.data ?? []) as PublicProduct[],
    prices: (priceResult.data ?? []) as PublicPrice[],
  };
}

export interface SupplierSubmission {
  name: string;
  marketplaceName?: string;
  externalSupplierRef?: string;
  contactEmail?: string;
  contactUrl?: string;
}

export interface ProductSubmission {
  supplierId: string;
  supplierProductRef: string;
  categoryId: string;
  title: string;
  description?: string;
  currency: string;
  supplierCostMinor: number;
  deliveryCostMinor: number;
}

/**
 * Creates a supplier record in pending_review status.
 * The authenticated user's trusted app_metadata claims are checked by RLS.
 */
export async function submitSupplierForReview(
  client: SupabaseClient,
  countryCode: MarketplaceCountry,
  input: SupplierSubmission,
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new Error("Supplier name is required");

  const { data, error } = await client
    .from("suppliers")
    .insert({
      country_code: countryCode,
      name,
      marketplace_name: input.marketplaceName?.trim() || null,
      external_supplier_ref: input.externalSupplierRef?.trim() || null,
      contact_email: input.contactEmail?.trim() || null,
      contact_url: input.contactUrl?.trim() || null,
      status: "pending_review",
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: data.id as string };
}

/**
 * Submits a product for human review. The browser cannot set approval,
 * stock confirmation, or publication fields through this workflow.
 */
export async function submitProductForReview(
  client: SupabaseClient,
  countryCode: MarketplaceCountry,
  input: ProductSubmission,
): Promise<{ id: string }> {
  if (!input.title.trim()) throw new Error("Product title is required");
  if (!input.supplierId.trim() || !input.supplierProductRef.trim()) {
    throw new Error("Supplier and supplier product reference are required");
  }
  if (!input.categoryId.trim()) throw new Error("Category is required");
  if (!/^[A-Z]{3}$/.test(input.currency)) throw new Error("Currency must be a three-letter uppercase code");
  if (
    !Number.isSafeInteger(input.supplierCostMinor) ||
    !Number.isSafeInteger(input.deliveryCostMinor) ||
    input.supplierCostMinor < 0 ||
    input.deliveryCostMinor < 0
  ) {
    throw new Error("Product costs must be non-negative safe integers");
  }

  const { data, error } = await client
    .from("products")
    .insert({
      country_code: countryCode,
      supplier_id: input.supplierId,
      supplier_product_ref: input.supplierProductRef.trim(),
      category_id: input.categoryId,
      title: input.title.trim(),
      description: input.description?.trim() ?? "",
      currency: input.currency,
      supplier_cost_minor: input.supplierCostMinor,
      delivery_cost_minor: input.deliveryCostMinor,
      review_status: "pending_review",
      availability: "unknown",
      published_at: null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: data.id as string };
}

/**
 * Explicit staff review action. RLS enforces the country and staff role.
 * A product is published only when a reviewer approves it and confirms stock.
 */
export async function reviewProduct(
  client: SupabaseClient,
  productId: string,
  decision: { reviewStatus: ProductReviewStatus; availability: ProductAvailability },
): Promise<void> {
  const publish =
    decision.reviewStatus === "approved" && decision.availability === "in_stock";

  const { error } = await client
    .from("products")
    .update({
      review_status: decision.reviewStatus,
      availability: decision.availability,
      published_at: publish ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", productId);

  if (error) throw error;
}

export { safeProductImageUrl } from "./product-image";

export { filterCatalogProducts } from "./catalogue-browse";
export type { BrowseCategory, BrowseProduct, CatalogueFilters } from "./catalogue-browse";

export { selectEffectiveProductPrices } from "./effective-prices";
export type { EffectivePriceCandidate } from "./effective-prices";

export {
  addCartSelection,
  removeCartSelection,
  sanitizeCartSelections,
  setCartSelectionQuantity,
  MAX_CART_QUANTITY_PER_PRODUCT,
} from "./cart-selection";
export type { CartSelection } from "./cart-selection";


export interface PublicPromotion {
  id: string;
  country_code: MarketplaceCountry;
  product_id: string;
  title: string;
  description: string;
  image_url: string;
  offer_price_minor: number | string;
  original_price_minor: number | string;
  currency: string;
  badge_text: string;
  starts_at: string;
  ends_at: string;
}

/**
 * Reads only storefront-safe promotion columns. RLS additionally limits
 * results to approved offers whose schedule is currently active and whose
 * linked product remains approved, published and in stock.
 */
export async function getPublicPromotions(
  client: SupabaseClient,
  countryCode: MarketplaceCountry,
): Promise<PublicPromotion[]> {
  const { data, error } = await client
    .from("promotions")
    .select(
      "id,country_code,product_id,title,description,image_url,offer_price_minor,original_price_minor,currency,badge_text,starts_at,ends_at",
    )
    .eq("country_code", countryCode)
    .lte("starts_at", new Date().toISOString())
    .gt("ends_at", new Date().toISOString())
    .order("ends_at", { ascending: true });

  if (error) throw error;
  return (data ?? []) as PublicPromotion[];
}

export { buildOrderRequestPayload, getOrderRequestConflictMessage } from "./order-request";
export type { GuestOrderRequestInput } from "./order-request";

export { parseSupplierOfferCsv, summarizeSupplierOfferPreview } from "./supplier-offer-import";
export type { SupplierOfferPreview, SupplierOfferRow } from "./supplier-offer-import";

export { calculateSellingPrice } from "./selling-price";
export type { SellingPriceInput, SellingPriceResult } from "./selling-price";

export { calculateOrderContribution } from "./order-contribution";
export type { OrderContributionInput, OrderContributionResult } from "./order-contribution";
