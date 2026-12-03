import { describe, expect, it } from "vitest";
import { formatMinorCurrency } from "../src/index.js";

describe("formatMinorCurrency", () => {
  it("formats Lebanese pounds without dividing by one hundred", () => {
    const expected = new Intl.NumberFormat("en-LB", {
      style: "currency",
      currency: "LBP",
    }).format(125000);

    expect(formatMinorCurrency(125000, "LBP", "en-LB")).toBe(expected);
  });

  it("formats US dollars using two fractional digits", () => {
    const expected = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(125.5);

    expect(formatMinorCurrency(12550, "USD", "en-US")).toBe(expected);
  });

  it("accepts bigint values returned as decimal strings by Postgres", () => {
    const expected = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(125.5);

    expect(formatMinorCurrency("12550", "USD", "en-US")).toBe(expected);
  });

  it("rejects amounts outside JavaScript's safe integer range", () => {
    expect(() => formatMinorCurrency("9007199254740992", "USD")).toThrow(
      "Price amount exceeds the safe integer range",
    );
  });
});
