import { describe, expect, it } from "vitest";
import { buildOrderRequestPayload } from "./order-request.js";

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
