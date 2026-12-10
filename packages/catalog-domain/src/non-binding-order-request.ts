export type NonBindingOrderRequestStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "quote_ready"
  | "declined"
  | "withdrawn"
  | "expired";

export type OrderRequestCountryCode = "LB" | "EG";

export interface NonBindingOrderRequest {
  id: string;
  countryCode: OrderRequestCountryCode;
  status: NonBindingOrderRequestStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface NonBindingOrderRequestTransitionContext {
  countryCode: OrderRequestCountryCode;
  now: string;
}

const ALLOWED_TRANSITIONS: Record<
  NonBindingOrderRequestStatus,
  readonly NonBindingOrderRequestStatus[]
> = {
  draft: ["submitted", "withdrawn", "expired"],
  submitted: ["under_review", "withdrawn", "expired"],
  under_review: ["quote_ready", "declined", "withdrawn", "expired"],
  quote_ready: ["withdrawn", "expired"],
  declined: [],
  withdrawn: [],
  expired: [],
};

const VALID_STATUSES = new Set<NonBindingOrderRequestStatus>([
  "draft",
  "submitted",
  "under_review",
  "quote_ready",
  "declined",
  "withdrawn",
  "expired",
]);

function parseTimestamp(value: string, field: string): number {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} timestamp is required`);
  }

  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${field} timestamp is invalid`);
  }

  return parsed;
}

/**
 * Returns whether a transition is part of the non-binding request lifecycle.
 * This lifecycle deliberately has no paid, confirmed, supplier-order or
 * fulfilment states.
 */
export function canTransitionNonBindingOrderRequest(
  current: NonBindingOrderRequestStatus,
  next: NonBindingOrderRequestStatus,
): boolean {
  return VALID_STATUSES.has(current)
    && VALID_STATUSES.has(next)
    && ALLOWED_TRANSITIONS[current].includes(next);
}

/**
 * Transitions a non-binding customer request after validating country scope,
 * timestamps, expiry and the explicit transition graph. This is pure domain
 * logic: it does not persist data, reserve stock, collect payment or create an
 * actual customer/supplier order.
 */
export function transitionNonBindingOrderRequest(
  request: NonBindingOrderRequest,
  nextStatus: NonBindingOrderRequestStatus,
  context: NonBindingOrderRequestTransitionContext,
): NonBindingOrderRequest {
  if (!request.id || request.id.trim() === "") {
    throw new Error("Order request id is required");
  }

  if (request.countryCode !== "LB" && request.countryCode !== "EG") {
    throw new Error("Unsupported order request country");
  }

  if (context.countryCode !== request.countryCode) {
    throw new Error("Order request country does not match caller country");
  }

  if (!VALID_STATUSES.has(request.status) || !VALID_STATUSES.has(nextStatus)) {
    throw new Error("Invalid order request status");
  }

  const createdAt = parseTimestamp(request.createdAt, "Created-at");
  const updatedAt = parseTimestamp(request.updatedAt, "Updated-at");
  const expiresAt = parseTimestamp(request.expiresAt, "Expiry");
  const now = parseTimestamp(context.now, "Current");
  if (updatedAt < createdAt || expiresAt <= createdAt) {
    throw new Error("Order request timestamps are inconsistent");
  }
  if (now < updatedAt) {
    throw new Error("Current timestamp cannot precede the last update");
  }

  if (now >= expiresAt) {
    if (nextStatus !== "expired" || request.status === "expired") {
      throw new Error("Order request has expired");
    }
  } else if (nextStatus === "expired") {
    throw new Error("Order request cannot expire before its expiry timestamp");
  }

  if (!canTransitionNonBindingOrderRequest(request.status, nextStatus)) {
    throw new Error(`Invalid order request transition: ${request.status} -> ${nextStatus}`);
  }

  return {
    ...request,
    status: nextStatus,
    updatedAt: new Date(now).toISOString(),
  };
}
