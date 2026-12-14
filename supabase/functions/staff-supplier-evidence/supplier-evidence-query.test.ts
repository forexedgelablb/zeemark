import { assertEquals, assertThrows } from "jsr:@std/assert";
import { parseSupplierEvidenceQuery } from "./supplier-evidence-query.ts";

Deno.test("supplier evidence query defaults to bounded read-only page", () => {
  assertEquals(parseSupplierEvidenceQuery(new URL("https://local.test")), {
    supplierId: null,
    limit: 50,
  });
});

Deno.test("supplier evidence query accepts a valid supplier id and clamps limit", () => {
  assertEquals(parseSupplierEvidenceQuery(new URL(
    "https://local.test?supplier_id=11111111-1111-4111-8111-111111111111&limit=999",
  )), {
    supplierId: "11111111-1111-4111-8111-111111111111",
    limit: 100,
  });
});

Deno.test("supplier evidence query rejects malformed ids and limits", () => {
  assertThrows(() => parseSupplierEvidenceQuery(new URL("https://local.test?supplier_id=not-a-uuid")));
  assertThrows(() => parseSupplierEvidenceQuery(new URL("https://local.test?limit=-1")));
  assertThrows(() => parseSupplierEvidenceQuery(new URL("https://local.test?limit=abc")));
});
