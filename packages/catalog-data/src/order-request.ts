import type { MarketplaceCountry, CartSelection } from "./index.js";

export interface GuestOrderRequestInput {
  countryCode: MarketplaceCountry;
  customer: { name: string; email: string; phone: string };
  shippingAddress: { line1: string; city: string; area?: string; line2?: string; notes?: string };
  lines: CartSelection[];
}

export function buildOrderRequestPayload(input: GuestOrderRequestInput): GuestOrderRequestInput {
  if (input.countryCode !== "LB" && input.countryCode !== "EG") {
    throw new Error("Unsupported marketplace country");
  }
  const name = input.customer.name.trim();
  const email = input.customer.email.trim().toLowerCase();
  const phone = input.customer.phone.trim();
  if (name.length < 2 || name.length > 120) throw new Error("Enter your full name");
  if (email.length > 254 || !/^[^\s@]+@[^\\s@]+\.[^\\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address");
  }
  if (phone.length < 6 || phone.length > 40) throw new Error("Enter a valid phone number");

  const line1 = input.shippingAddress.line1.trim();
  const city = input.shippingAddress.city.trim();
  if (line1.length < 3 || city.length < 2) throw new Error("Enter a delivery address and city");

  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 20) {
    throw new Error("Your cart must contain between 1 and 20 products");
  }
  const seen = new Set<string>();
  const lines = input.lines.map((line) => {
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(line.productId)) {
      throw new Error("Invalid product selection");
    }
    if (seen.has(line.productId)) throw new Error("Your cart contains a duplicate product");
    seen.add(line.productId);
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 10) {
      throw new Error("Product quantity must be between 1 and 10");
    }
    return { productId: line.productId, quantity: line.quantity };
  });

  return {
    countryCode: input.countryCode,
    customer: { name, email, phone },
    shippingAddress: {
      line1,
      city,
      ...(input.shippingAddress.area?.trim() ? { area: input.shippingAddress.area.trim() } : {}),
      ...(input.shippingAddress.line2?.trim() ? { line2: input.shippingAddress.line2.trim() } : {}),
      ...(input.shippingAddress.notes?.trim() ? { notes: input.shippingAddress.notes.trim() } : {}),
    },
    lines,
  };
}

/** Recognize only the explicit order-key conflict response. Never rotate the
 * request key or automatically retry: a previous request may already exist. */
export async function getOrderRequestConflictMessage(error: unknown): Promise<string | null> {
  if (!error || typeof error !== "object" || !("context" in error)) return null;
  const response = error.context;
  if (!(response instanceof Response) || response.status !== 409) return null;
  try {
    const body: unknown = await response.clone().json();
    if (body && typeof body === "object" && "code" in body && body.code === "ORDER_REQUEST_CONFLICT") {
      return "This request key was already used for a different order. Check your earlier request before submitting another.";
    }
  } catch {
    // Non-JSON or already-consumed response: keep the existing generic fallback.
  }
  return null;
}
