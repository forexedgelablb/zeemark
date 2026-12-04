import { describe, expect, it } from "vitest";
import {
  canDispatchSupplierOrder,
  canReleaseSupplierSettlement,
  calculateSupplierPayableMinor,
} from "../src/order-workflow.js";

describe("ZEEMARK supplier order workflow", () => {
  const dispatch = {
    paymentStatus: "captured" as const,
    supplierStatus: "approved" as const,
    paymentTermsStatus: "approved" as const,
    shipsToCountry: true,
    supportsDropshipping: true,
    stockConfirmed: true,
  };

  it("does not route an order until customer funds are captured", () => {
    expect(canDispatchSupplierOrder({ ...dispatch, paymentStatus: "pending" })).toBe(false);
  });

  it("requires approved written supplier settlement terms", () => {
    expect(canDispatchSupplierOrder({ ...dispatch, paymentTermsStatus: "pending_review" })).toBe(false);
  });

  it("requires an approved supplier, confirmed stock and direct fulfilment capability", () => {
    expect(canDispatchSupplierOrder({ ...dispatch, stockConfirmed: false })).toBe(false);
    expect(canDispatchSupplierOrder({ ...dispatch, supplierStatus: "paused" })).toBe(false);
    expect(canDispatchSupplierOrder({ ...dispatch, supportsDropshipping: false })).toBe(false);
  });

  it("releases a supplier payable only after customer funds clear and supplier accepts", () => {
    expect(canReleaseSupplierSettlement({
      paymentStatus: "captured",
      supplierOrderStatus: "accepted",
      paymentTermsStatus: "approved",
      fundsCleared: true,
    })).toBe(true);
    expect(canReleaseSupplierSettlement({
      paymentStatus: "pending",
      supplierOrderStatus: "accepted",
      paymentTermsStatus: "approved",
      fundsCleared: true,
    })).toBe(false);
    expect(canReleaseSupplierSettlement({
      paymentStatus: "captured",
      supplierOrderStatus: "pending_confirmation",
      paymentTermsStatus: "approved",
      fundsCleared: true,
    })).toBe(false);
    expect(canReleaseSupplierSettlement({
      paymentStatus: "captured",
      supplierOrderStatus: "accepted",
      paymentTermsStatus: "approved",
      fundsCleared: false,
    })).toBe(false);
  });

  it("calculates supplier payable in integer minor units", () => {
    expect(calculateSupplierPayableMinor({
      quantity: 3,
      supplierUnitCostMinor: 850,
      supplierShippingMinor: 200,
    })).toBe(2750);
  });

  it("rejects unsafe or invalid payable inputs", () => {
    expect(() => calculateSupplierPayableMinor({
      quantity: 0,
      supplierUnitCostMinor: 100,
      supplierShippingMinor: 0,
    })).toThrow();
    expect(() => calculateSupplierPayableMinor({
      quantity: 2,
      supplierUnitCostMinor: Number.MAX_SAFE_INTEGER,
      supplierShippingMinor: 1,
    })).toThrow();
  });
});
