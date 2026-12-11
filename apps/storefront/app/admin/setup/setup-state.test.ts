import { describe, expect, it } from "vitest";
import { resolveAdminSetupState } from "./setup-state";

describe("resolveAdminSetupState", () => {
  it("shows the password form when a recovery event arrives", () => {
    expect(resolveAdminSetupState(false, true)).toBe("password");
  });

  it("does not let a late empty session check override a recovery event", () => {
    expect(resolveAdminSetupState(false, true)).toBe("password");
  });

  it("shows the password form for an existing authenticated invitation session", () => {
    expect(resolveAdminSetupState(true, false)).toBe("password");
  });

  it("shows invitation sign-in when there is no recovery event or session", () => {
    expect(resolveAdminSetupState(false, false)).toBe("invite");
  });
});
