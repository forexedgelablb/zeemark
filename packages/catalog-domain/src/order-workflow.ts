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

export function canDispatchSupplierOrder(input: SupplierDispatchGate): boolean {
  return input.paymentStatus === "captured"
    && input.supplierStatus === "approved"
    && input.paymentTermsStatus === "approved"
    && input.shipsToCountry
    && input.supportsDropshipping
    && input.stockConfirmed;
}

export interface SupplierSettlementGate {
  paymentStatus: CustomerPaymentStatus;
  supplierOrderStatus: SupplierOrderStatus;
  paymentTermsStatus: SupplierTermsStatus;
  fundsCleared: boolean;
}

export function canReleaseSupplierSettlement(input: SupplierSettlementGate): boolean {
  return input.paymentStatus === "captured"
    && input.fundsCleared
    && (input.supplierOrderStatus === "accepted"
      || input.supplierOrderStatus === "processing"
      || input.supplierOrderStatus === "shipped"
      || input.supplierOrderStatus === "delivered")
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
  awaiting_payment: ["payment_pending", "cancelled"],
  payment_pending: ["paid", "cancelled"],
  paid: ["awaiting_supplier_confirmation", "refund_required"],
  awaiting_supplier_confirmation: ["partially_accepted", "accepted", "cancelled"],
  partially_accepted: ["accepted", "cancelled", "refund_required"],
  accepted: ["fulfilling", "cancelled"],
  fulfilling: ["fulfilled", "refund_required"],
  fulfilled: ["refund_required", "partially_refunded"],
  cancelled: ["refund_required", "refunded"],
  refund_required: ["partially_refunded", "refunded"],
  partially_refunded: ["refunded"],
  refunded: [],
};

export function canTransitionCustomerOrder(
  current: CustomerOrderStatus,
  next: CustomerOrderStatus,
): boolean {
  return customerOrderTransitions[current]?.includes(next) ?? false;
}
