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

  it("fails closed on malformed dispatch capability flags", () => {
    expect(canDispatchSupplierOrder(dispatch)).toBe(true);
    for (const key of ["shipsToCountry", "supportsDropshipping", "stockConfirmed"] as const) {
      for (const value of [undefined, null, 0, 1, "true", "false", "", {}, []]) {
        expect(canDispatchSupplierOrder({ ...dispatch, [key]: value } as unknown as typeof dispatch)).toBe(false);
      }
    }
  });

  it("requires delivery, cleared funds and approved terms before settlement", () => {
    const delivered = {
      paymentStatus: "captured" as const,
      supplierOrderStatus: "delivered" as const,
      paymentTermsStatus: "approved" as const,
      fundsCleared: true,
    };
    expect(canReleaseSupplierSettlement(delivered)).toBe(true);
    for (const supplierOrderStatus of ["pending_confirmation", "accepted", "processing", "shipped", "rejected", "cancelled", "exception"] as const) {
      expect(canReleaseSupplierSettlement({ ...delivered, supplierOrderStatus })).toBe(false);
    }
    expect(canReleaseSupplierSettlement({ ...delivered, paymentStatus: "pending" })).toBe(false);
    expect(canReleaseSupplierSettlement({ ...delivered, fundsCleared: false })).toBe(false);
    expect(canReleaseSupplierSettlement({ ...delivered, paymentTermsStatus: "suspended" })).toBe(false);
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
