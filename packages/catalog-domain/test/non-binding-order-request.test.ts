import { describe, expect, it } from "vitest";
import {
  canTransitionNonBindingOrderRequest,
  transitionNonBindingOrderRequest,
} from "../src/non-binding-order-request.js";

describe("ZEEMARK non-binding customer order requests", () => {
  const request = {
    id: "req-lb-001",
    countryCode: "LB" as const,
    status: "draft" as const,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    expiresAt: "2026-12-11T10:00:00.000Z",
  };

  it("allows a draft request to be submitted without creating an order", () => {
    expect(canTransitionNonBindingOrderRequest("draft", "submitted")).toBe(true);
    expect(transitionNonBindingOrderRequest(request, "submitted", {
      countryCode: "LB",
      now: "2026-12-10T10:05:00.000Z",
    })).toEqual({
      ...request,
      status: "submitted",
      updatedAt: "2026-12-10T10:05:00.000Z",
    });
  });

  it("allows only the documented non-binding review path", () => {
    expect(canTransitionNonBindingOrderRequest("submitted", "under_review")).toBe(true);
    expect(canTransitionNonBindingOrderRequest("under_review", "quote_ready")).toBe(true);
    expect(canTransitionNonBindingOrderRequest("quote_ready", "submitted")).toBe(false);
    expect(canTransitionNonBindingOrderRequest("draft", "quote_ready")).toBe(false);
    expect(canTransitionNonBindingOrderRequest("declined", "submitted")).toBe(false);
  });

  it("rejects cross-country transitions", () => {
    expect(() => transitionNonBindingOrderRequest(request, "submitted", {
      countryCode: "EG",
      now: "2026-12-10T10:05:00.000Z",
    })).toThrow(/country/i);
  });

  it("expires a request at or after its expiry time", () => {
    expect(() => transitionNonBindingOrderRequest(request, "submitted", {
      countryCode: "LB",
      now: "2026-12-11T10:00:00.000Z",
    })).toThrow(/expired/i);
    expect(transitionNonBindingOrderRequest(
      { ...request, status: "submitted" as const },
      "expired",
      { countryCode: "LB", now: "2026-12-11T10:00:00.000Z" },
    ).status).toBe("expired");
  });

  it("does not allow a request to become a paid or confirmed order", () => {
    expect(canTransitionNonBindingOrderRequest("quote_ready", "paid" as never)).toBe(false);
    expect(canTransitionNonBindingOrderRequest("quote_ready", "confirmed" as never)).toBe(false);
  });

  it("rejects invalid timestamps and terminal-state changes", () => {
    expect(() => transitionNonBindingOrderRequest(request, "submitted", {
      countryCode: "LB",
      now: "not-a-date",
    })).toThrow(/timestamp/i);
    expect(() => transitionNonBindingOrderRequest(
      { ...request, status: "withdrawn" },
      "submitted",
      { countryCode: "LB", now: "2026-12-10T10:05:00.000Z" },
    )).toThrow(/transition/i);
  });
});
