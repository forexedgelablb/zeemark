import { describe, expect, it } from "vitest";
import { safeProductImageUrl } from "../src/product-image.js";

describe("safeProductImageUrl", () => {
  it("keeps a valid HTTPS image URL", () => {
    expect(safeProductImageUrl("https://cdn.example.com/item.jpg")).toBe(
      "https://cdn.example.com/item.jpg",
    );
  });

  it("trims whitespace around a valid HTTPS URL", () => {
    expect(safeProductImageUrl("  https://cdn.example.com/item.webp  ")).toBe(
      "https://cdn.example.com/item.webp",
    );
  });

  it("rejects insecure HTTP image URLs", () => {
    expect(safeProductImageUrl("http://cdn.example.com/item.jpg")).toBeNull();
  });

  it("rejects non-HTTP schemes and malformed values", () => {
    expect(safeProductImageUrl("javascript:alert(1)")).toBeNull();
    expect(safeProductImageUrl("not a url")).toBeNull();
    expect(safeProductImageUrl(null)).toBeNull();
  });

  it("rejects URLs containing embedded credentials", () => {
    expect(safeProductImageUrl("https://user:pass@cdn.example.com/item.jpg")).toBeNull();
  });
});
