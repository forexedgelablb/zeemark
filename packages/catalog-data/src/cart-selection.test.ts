import { describe, expect, it } from "vitest";
import {
  addCartSelection,
  removeCartSelection,
  sanitizeCartSelections,
  setCartSelectionQuantity,
} from "./cart-selection.js";

describe("ZEEMARK customer cart selections", () => {
  it("adds a product and starts its quantity at one", () => {
    expect(addCartSelection([], "product-1")).toEqual([
      { productId: "product-1", quantity: 1 },
    ]);
  });

  it("increments an existing product instead of creating a duplicate line", () => {
    expect(addCartSelection([{ productId: "product-1", quantity: 2 }], "product-1"))
      .toEqual([{ productId: "product-1", quantity: 3 }]);
  });

  it("caps quantities at ten", () => {
    expect(addCartSelection([{ productId: "product-1", quantity: 10 }], "product-1"))
      .toEqual([{ productId: "product-1", quantity: 10 }]);
    expect(setCartSelectionQuantity([{ productId: "product-1", quantity: 2 }], "product-1", 11))
      .toEqual([{ productId: "product-1", quantity: 2 }]);
  });

  it("removes a product selection", () => {
    expect(removeCartSelection([
      { productId: "product-1", quantity: 2 },
      { productId: "product-2", quantity: 1 },
    ], "product-1")).toEqual([{ productId: "product-2", quantity: 1 }]);
  });

  it("removes a line when its quantity is set to zero", () => {
    expect(setCartSelectionQuantity([{ productId: "product-1", quantity: 2 }], "product-1", 0))
      .toEqual([]);
  });

  it("discards malformed, duplicate and no-longer-published product selections", () => {
    const raw = [
      { productId: "product-1", quantity: 2 },
      { productId: "product-1", quantity: 3 },
      { productId: "removed-product", quantity: 1 },
      { productId: "product-2", quantity: 99 },
      { productId: "", quantity: 1 },
      null,
    ];
    expect(sanitizeCartSelections(raw, ["product-1", "product-2"])).toEqual([
      { productId: "product-1", quantity: 2 },
    ]);
  });

  it("never mutates the supplied cart array", () => {
    const original = [{ productId: "product-1", quantity: 1 }];
    const next = addCartSelection(original, "product-2");
    expect(original).toEqual([{ productId: "product-1", quantity: 1 }]);
    expect(next).toHaveLength(2);
  });
});
