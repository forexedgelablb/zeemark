import { describe, expect, it } from "vitest";
import { evaluatePromotion } from "../src/promotions.js";

const validPromotion = {
  originalPriceMinor: 3000,
  offerPriceMinor: 2400,
  supplierOfferCostMinor: 1200,
  deliveryCostMinor: 300,
  platformFeeBasisPoints: 500,
  minimumProfitMinor: 500,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2026-12-10T00:00:00.000Z",
};

describe("evaluatePromotion", () => {
  it("calculates the discount and net contribution after platform fees", () => {
    expect(evaluatePromotion(validPromotion, new Date("2026-12-05T10:00:00.000Z"))).toEqual({
      discountBasisPoints: 2000,
      platformFeeMinor: 120,
      projectedProfitMinor: 780,
      isWithinSchedule: true,
      meetsMinimumProfit: true,
      canPublish: true,
    });
  });

  it("rejects an offer price that is not lower than the regular price", () => {
    expect(() => evaluatePromotion({ ...validPromotion, offerPriceMinor: 3000 }))
      .toThrow("Offer price must be lower than the regular price");
  });

  it("does not approve a promotion below the minimum profit floor", () => {
    const result = evaluatePromotion(
      { ...validPromotion, minimumProfitMinor: 900 },
      new Date("2026-12-05T10:00:00.000Z"),
    );
    expect(result.meetsMinimumProfit).toBe(false);
    expect(result.canPublish).toBe(false);
  });

  it("does not treat a future or expired offer as publishable", () => {
    const future = evaluatePromotion(validPromotion, new Date("2026-11-30T23:59:59.000Z"));
    const expired = evaluatePromotion(validPromotion, new Date("2026-12-10T00:00:00.000Z"));
    expect(future.isWithinSchedule).toBe(false);
    expect(future.canPublish).toBe(false);
    expect(expired.isWithinSchedule).toBe(false);
    expect(expired.canPublish).toBe(false);
  });

  it("rejects invalid schedules and fee rates", () => {
    expect(() => evaluatePromotion({ ...validPromotion, endsAt: validPromotion.startsAt }))
      .toThrow("Promotion end must be after its start");
    expect(() => evaluatePromotion({ ...validPromotion, platformFeeBasisPoints: 10000 }))
      .toThrow("Platform fee must be below 10000 basis points");
  });
});
