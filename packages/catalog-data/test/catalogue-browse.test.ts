import { describe, expect, it } from "vitest";
import { filterCatalogProducts } from "../src/catalogue-browse.js";

const categories = [
  { id: "cat-fashion", slug: "fashion", name: "Fashion" },
  { id: "cat-jewelry", slug: "jewelry-bijouterie", name: "Jewelry & Bijouterie" },
];

const products = [
  { id: "p1", category_id: "cat-fashion", title: "Linen Shirt", description: "Light summer shirt" },
  { id: "p2", category_id: "cat-jewelry", title: "Silver Hoop Earrings", description: "Stainless steel finish" },
  { id: "p3", category_id: "cat-fashion", title: "Canvas Tote", description: "Everyday carry bag" },
];

describe("filterCatalogProducts", () => {
  it("returns every product when no filters are selected", () => {
    expect(filterCatalogProducts(products, categories, {})).toEqual(products);
  });

  it("filters by the selected category slug", () => {
    expect(
      filterCatalogProducts(products, categories, { categorySlug: "jewelry-bijouterie" }).map((p) => p.id),
    ).toEqual(["p2"]);
  });

  it("returns no products for an unknown category slug", () => {
    expect(filterCatalogProducts(products, categories, { categorySlug: "not-a-category" })).toEqual([]);
  });

  it("searches product titles and descriptions without case sensitivity", () => {
    expect(filterCatalogProducts(products, categories, { query: "  STAINLESS " }).map((p) => p.id)).toEqual(["p2"]);
  });

  it("combines category and text filters", () => {
    expect(
      filterCatalogProducts(products, categories, { categorySlug: "fashion", query: "shirt" }).map((p) => p.id),
    ).toEqual(["p1"]);
  });
});
