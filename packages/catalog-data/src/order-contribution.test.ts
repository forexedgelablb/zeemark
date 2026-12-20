import { describe, expect, it } from "vitest";
import { calculateOrderContribution } from "./order-contribution.js";

const complete = {
  currency: "USD",
  merchandiseRevenueMinor: 8000,
  shippingChargedMinor: 400,
  discountsMinor: 500,
  supplierCostMinor: 4000,
  supplierDispatchMinor: 0,
  importDutyTaxMinor: 0,
  packagingHandlingMinor: 100,
  courierCostMinor: 400,
  fixedPaymentFeeMinor: 30,
  paymentFeeBps: 300,
  returnsFailedDeliveryReserveMinor: 150,
  customerAcquisitionCostMinor: 1000,
  targetContributionMarginBps: 2500,
};

describe("ZEEMARK order contribution calculation", () => {
  it("calculates contribution after logistics, payment fees, returns and acquisition cost", () => {
    const result = calculateOrderContribution(complete);

    expect(result.calculable).toBe(true);
    expect(result.netRevenueMinor).toBe(7500);
    expect(result.shippingRecoveryMinor).toBe(400);
    expect(result.netCourierCostMinor).toBe(0);
    expect(result.estimatedPaymentFeeMinor).toBe(267);
    expect(result.contributionBeforeCacMinor).toBe(2983);
    expect(result.breakEvenCacMinor).toBe(2983);
    expect(result.customerAcquisitionCostMinor).toBe(1000);
    expect(result.contributionProfitMinor).toBe(1983);
    expect(result.contributionMarginBps).toBe(2644);
    expect(result.meetsTargetContributionMargin).toBe(true);
    expect(result.isContributionPositive).toBe(true);
  });

  it("blocks calculation when any required order cost or revenue input is missing", () => {
    const result = calculateOrderContribution({
      ...complete,
      courierCostMinor: null,
    });

    expect(result.calculable).toBe(false);
    expect(result.contributionProfitMinor).toBeNull();
    expect(result.blockers).toContain("Courier cost is missing.");
  });

  it("rejects negative costs, invalid currency and unsafe integer amounts", () => {
    expect(() => calculateOrderContribution({ ...complete, currency: "usd" })).toThrow("Currency");
    expect(() => calculateOrderContribution({ ...complete, supplierCostMinor: -1 })).toThrow("non-negative");
    expect(() => calculateOrderContribution({ ...complete, merchandiseRevenueMinor: Number.MAX_SAFE_INTEGER + 1 })).toThrow("safe integer");
  });

  it("rejects discounts greater than merchandise revenue", () => {
    expect(() => calculateOrderContribution({
      ...complete,
      discountsMinor: 9000,
    })).toThrow("Discounts cannot exceed");
  });

  it("applies the percentage payment fee to the net amount actually charged", () => {
    const result = calculateOrderContribution({
      ...complete,
      merchandiseRevenueMinor: 10000,
      shippingChargedMinor: 500,
      discountsMinor: 1500,
      paymentFeeBps: 200,
    });

    expect(result.netRevenueMinor).toBe(8500);
    expect(result.shippingRecoveryMinor).toBe(400);
    expect(result.netCourierCostMinor).toBe(0);
    expect(result.estimatedPaymentFeeMinor).toBe(210);
  });

  it("flags a basket that is positive before marketing but loses money after acquisition cost", () => {
    const result = calculateOrderContribution({
      ...complete,
      customerAcquisitionCostMinor: 4000,
    });

    expect(result.contributionBeforeCacMinor).toBe(2983);
    expect(result.contributionProfitMinor).toBe(-1017);
    expect(result.isContributionPositive).toBe(false);
    expect(result.meetsTargetContributionMargin).toBe(false);
  });
  it("does not count customer-paid delivery as merchandise profit under the asset-light model", () => {
    const result = calculateOrderContribution({
      ...complete,
      merchandiseRevenueMinor: 2800,
      discountsMinor: 0,
      supplierCostMinor: 1500,
      shippingChargedMinor: 600,
      courierCostMinor: 600,
      packagingHandlingMinor: 0,
      fixedPaymentFeeMinor: 0,
      paymentFeeBps: 0,
      returnsFailedDeliveryReserveMinor: 0,
      customerAcquisitionCostMinor: 0,
    });
    expect(result.netRevenueMinor).toBe(2800);
    expect(result.netCourierCostMinor).toBe(0);
    expect(result.contributionProfitMinor).toBe(1300);
    expect(result.contributionMarginBps).toBe(4642);
  });

  it("includes payment fees on prepaid shipping even when the customer covers the courier cost", () => {
    const result = calculateOrderContribution({
      ...complete,
      merchandiseRevenueMinor: 2800,
      discountsMinor: 0,
      supplierCostMinor: 1500,
      shippingChargedMinor: 600,
      courierCostMinor: 600,
      packagingHandlingMinor: 0,
      fixedPaymentFeeMinor: 25,
      paymentFeeBps: 300,
      returnsFailedDeliveryReserveMinor: 0,
      customerAcquisitionCostMinor: 0,
    });
    expect(result.netCourierCostMinor).toBe(0);
    expect(result.estimatedPaymentFeeMinor).toBe(127);
    expect(result.contributionProfitMinor).toBe(1173);
  });

  it("blocks contribution when refusal exposure or packaging responsibility is unresolved", () => {
    const result = calculateOrderContribution({
      ...complete,
      shippingChargedMinor: 600,
      courierCostMinor: 600,
      packagingHandlingMinor: null,
      returnsFailedDeliveryReserveMinor: null,
    });
    expect(result.calculable).toBe(false);
    expect(result.contributionProfitMinor).toBeNull();
    expect(result.meetsTargetContributionMargin).toBe(false);
    expect(result.blockers).toContain("Packaging and handling cost is missing.");
    expect(result.blockers).toContain("Returns and failed-delivery reserve is missing.");
  });

});
