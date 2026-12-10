import { describe, expect, it } from "vitest";
import { canTransitionCustomerOrder } from "../src/order-workflow.js";

describe("customer order status transitions", () => {
  it("allows supplier confirmation to be recorded only from the waiting state", () => {
    expect(canTransitionCustomerOrder("awaiting_supplier_confirmation", "accepted")).toBe(true);
    expect(canTransitionCustomerOrder("awaiting_supplier_confirmation", "partially_accepted")).toBe(true);
  });

  it("allows fulfilment only after supplier acceptance", () => {
    expect(canTransitionCustomerOrder("accepted", "fulfilling")).toBe(true);
    expect(canTransitionCustomerOrder("awaiting_supplier_confirmation", "fulfilling")).toBe(false);
  });

  it("allows delivery completion only after fulfilment starts", () => {
    expect(canTransitionCustomerOrder("fulfilling", "fulfilled")).toBe(true);
    expect(canTransitionCustomerOrder("accepted", "fulfilled")).toBe(false);
  });

  it("allows cancellation only before fulfilment starts", () => {
    expect(canTransitionCustomerOrder("awaiting_supplier_confirmation", "cancelled")).toBe(true);
    expect(canTransitionCustomerOrder("accepted", "cancelled")).toBe(true);
    expect(canTransitionCustomerOrder("fulfilling", "cancelled")).toBe(false);
  });

  it("rejects repeated, backward, and unknown transitions", () => {
    expect(canTransitionCustomerOrder("fulfilled", "fulfilling")).toBe(false);
    expect(canTransitionCustomerOrder("cancelled", "cancelled")).toBe(false);
    expect(canTransitionCustomerOrder("awaiting_payment", "accepted")).toBe(false);
  });
});
