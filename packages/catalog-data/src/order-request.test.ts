import { describe, expect, it } from "vitest";
import { buildOrderRequestPayload, getOrderRequestConflictMessage } from "./order-request.js";

const validInput = {
  countryCode: "LB" as const,
  customer: { name: "Jane Doe", email: "jane@example.com", phone: "+961 70 123 456" },
  shippingAddress: { line1: "Main Street 12", city: "Beirut", area: "Hamra" },
  lines: [{ productId: "11111111-1111-4111-8111-111111111111", quantity: 2 }],
};

describe("guest order request payload", () => {
  it("normalizes valid customer and delivery details", () => {
    expect(buildOrderRequestPayload(validInput)).toEqual({
      ...validInput,
      customer: { name: "Jane Doe", email: "jane@example.com", phone: "+961 70 123 456" },
      shippingAddress: { line1: "Main Street 12", city: "Beirut", area: "Hamra" },
    });
  });

  it("rejects invalid email addresses", () => {
    expect(() => buildOrderRequestPayload({
      ...validInput, customer: { ...validInput.customer, email: "not-an-email" },
    })).toThrow("valid email");
  });

  it("rejects empty delivery address", () => {
    expect(() => buildOrderRequestPayload({
      ...validInput, shippingAddress: { line1: "", city: "" },
    })).toThrow("delivery address");
  });

  it("rejects duplicate product lines", () => {
    expect(() => buildOrderRequestPayload({
      ...validInput, lines: [...validInput.lines, ...validInput.lines],
    })).toThrow("duplicate");
  });

  it("rejects quantities outside the cart limit", () => {
    expect(() => buildOrderRequestPayload({
      ...validInput, lines: [{ ...validInput.lines[0], quantity: 11 }],
    })).toThrow("quantity");
  });

  it("rejects mixed country codes and malformed product IDs", () => {
    expect(() => buildOrderRequestPayload({ ...validInput, countryCode: "US" as never })).toThrow("country");
    expect(() => buildOrderRequestPayload({
      ...validInput, lines: [{ productId: "bad-id", quantity: 1 }],
    })).toThrow("product");
  });
});

describe("guest order idempotency conflict guidance", () => {
  const expected = "This request key was already used for a different order. Check your earlier request before submitting another.";
  const error = (status: number, body: string) => ({
    context: new Response(body, { status, headers: { "content-type": "application/json" } }),
  });

  it("returns fixed safe guidance only for the explicit 409 order conflict", async () => {
    expect(await getOrderRequestConflictMessage(error(409, JSON.stringify({
      code: "ORDER_REQUEST_CONFLICT", error: "untrusted detail",
    })))).toBe(expected);
  });

  it("does not classify unrelated HTTP conflicts", async () => {
    expect(await getOrderRequestConflictMessage(error(409, JSON.stringify({ error: "Out of stock" })))).toBeNull();
  });

  it("does not accept the conflict code on a non-409 response", async () => {
    expect(await getOrderRequestConflictMessage(error(500, JSON.stringify({ code: "ORDER_REQUEST_CONFLICT" })))).toBeNull();
  });

  it("falls back safely for malformed responses and network errors", async () => {
    expect(await getOrderRequestConflictMessage(error(409, "<html>bad</html>"))).toBeNull();
    expect(await getOrderRequestConflictMessage(new Error("Network unavailable"))).toBeNull();
  });
});
