import { describe, expect, it } from "vitest";
import { hasCountryStaffAccess } from "./access";

describe("hasCountryStaffAccess", () => {
  it("allows a trusted Lebanon catalogue administrator", () => {
    expect(hasCountryStaffAccess({
      sub: "user-1",
      app_metadata: { role: "catalog_admin", country_code: "LB" },
    }, "LB")).toBe(true);
  });

  it("allows a trusted Lebanon supplier manager", () => {
    expect(hasCountryStaffAccess({
      sub: "user-2",
      app_metadata: { role: "supplier_manager", country_code: "LB" },
    }, "LB")).toBe(true);
  });

  it("rejects a missing identity or app metadata", () => {
    expect(hasCountryStaffAccess(null, "LB")).toBe(false);
    expect(hasCountryStaffAccess({ sub: "user-3" }, "LB")).toBe(false);
  });

  it("rejects customer accounts and unknown roles", () => {
    expect(hasCountryStaffAccess({
      sub: "user-4",
      app_metadata: { role: "customer", country_code: "LB" },
    }, "LB")).toBe(false);
  });

  it("does not trust user-editable user_metadata for staff access", () => {\n    expect(hasCountryStaffAccess({\n      sub: "user-6",\n      user_metadata: { role: "catalog_admin", country_code: "LB" },\n    }, "LB")).toBe(false);\n  });\n\n  it("rejects staff assigned to another country", () => {
    expect(hasCountryStaffAccess({
      sub: "user-5",
      app_metadata: { role: "catalog_admin", country_code: "EG" },
    }, "LB")).toBe(false);
  });
});
