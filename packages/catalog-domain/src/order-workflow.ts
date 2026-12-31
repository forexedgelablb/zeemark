export type CustomerPaymentStatus = "pending" | "authorized" | "captured" | "failed" | "voided";
export type SupplierApprovalStatus = "approved" | "pending_review" | "paused" | "rejected";
export type SupplierOrderStatus =
  | "pending_confirmation"
  | "accepted"
  | "rejected"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "exception";
export type SupplierTermsStatus = "approved" | "pending_review" | "suspended" | "rejected";

export interface SupplierDispatchGate {
  paymentStatus: CustomerPaymentStatus;
  supplierStatus: SupplierApprovalStatus;
  paymentTermsStatus: SupplierTermsStatus;
  shipsToCountry: boolean;
  supportsDropshipping: boolean;
  stockConfirmed: boolean;
}

// A malformed or inherited runtime payload must not authorize a financial action.
function hasOwnGateFields(input: unknown, keys: readonly string[]): boolean {
  return input !== null && typeof input === "object" && !Array.isArray(input)
    && keys.every(key => Object.prototype.hasOwnProperty.call(input, key));
}

export function canDispatchSupplierOrder(input: SupplierDispatchGate): boolean {
  if (!hasOwnGateFields(input, ["paymentStatus", "supplierStatus", "paymentTermsStatus",
    "shipsToCountry", "supportsDropshipping", "stockConfirmed"])) return false;
  return input.paymentStatus === "captured"
    && input.supplierStatus === "approved"
    && input.paymentTermsStatus === "approved"
    && input.shipsToCountry === true
    && input.supportsDropshipping === true
    && input.stockConfirmed === true;
}

export interface SupplierSettlementGate {
  paymentStatus: CustomerPaymentStatus;
  supplierOrderStatus: SupplierOrderStatus;
  paymentTermsStatus: SupplierTermsStatus;
  fundsCleared: boolean;
}

export function canReleaseSupplierSettlement(input: SupplierSettlementGate): boolean {
  if (!hasOwnGateFields(input, ["paymentStatus", "supplierOrderStatus", "paymentTermsStatus",
    "fundsCleared"])) return false;
  return input.paymentStatus === "captured"
    && input.fundsCleared === true
    && input.supplierOrderStatus === "delivered"
    && input.paymentTermsStatus === "approved";
}

export interface SupplierPayableInput {
  quantity: number;
  supplierUnitCostMinor: number;
  supplierShippingMinor: number;
}

export function calculateSupplierPayableMinor(input: SupplierPayableInput): number {
  const { quantity, supplierUnitCostMinor, supplierShippingMinor } = input;
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new Error("Quantity must be an integer between 1 and 100");
  }
  if (!Number.isSafeInteger(supplierUnitCostMinor) || supplierUnitCostMinor <= 0) {
    throw new Error("Supplier unit cost must be a positive safe integer");
  }
  if (!Number.isSafeInteger(supplierShippingMinor) || supplierShippingMinor < 0) {
    throw new Error("Supplier shipping must be a non-negative safe integer");
  }
  const total = quantity * supplierUnitCostMinor + supplierShippingMinor;
  if (!Number.isSafeInteger(total)) {
    throw new Error("Supplier payable exceeds the safe integer range");
  }
  return total;
}

export type CustomerOrderStatus =
  | "awaiting_payment"
  | "payment_pending"
  | "paid"
  | "awaiting_supplier_confirmation"
  | "partially_accepted"
  | "accepted"
  | "fulfilling"
  | "fulfilled"
  | "cancelled"
  | "refund_required"
  | "partially_refunded"
  | "refunded";

const customerOrderTransitions: Record<CustomerOrderStatus, readonly CustomerOrderStatus[]> = {
  awaiting_payment: [],
  payment_pending: [],
  paid: [],
  awaiting_supplier_confirmation: ["partially_accepted", "accepted", "cancelled"],
  partially_accepted: ["accepted", "cancelled", "refund_required"],
  accepted: ["fulfilling", "cancelled"],
  fulfilling: ["fulfilled", "refund_required"],
  fulfilled: ["refund_required", "partially_refunded"],
  cancelled: [],
  refund_required: [],
  partially_refunded: [],
  refunded: [],
};

export function canTransitionCustomerOrder(
  current: CustomerOrderStatus,
  next: CustomerOrderStatus,
): boolean {
  if (typeof current !== "string" || typeof next !== "string"
    || !Object.prototype.hasOwnProperty.call(customerOrderTransitions, current)) {
    return false;
  }
  return customerOrderTransitions[current].includes(next);
}
