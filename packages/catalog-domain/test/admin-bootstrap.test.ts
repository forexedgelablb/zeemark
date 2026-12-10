import { describe, expect, it } from "vitest";
import { canClaimFirstAdmin } from "../../../supabase/functions/_shared/admin-bootstrap.ts";

describe("first administrator bootstrap", () => {
  const eligible = {
    email: "forexedgelablb@gmail.com",
    allowedEmail: "forexedgelablb@gmail.com",
    emailConfirmed: true,
    invitationRequested: true,
    userId: "user-1",
    alreadyClaimedBy: null,
    existingAdminUserId: null,
  };

  it("allows only the confirmed, pre-authorized email after an invitation", () => {
    expect(canClaimFirstAdmin(eligible)).toBe(true);
    expect(canClaimFirstAdmin({ ...eligible, emailConfirmed: false })).toBe(false);
    expect(canClaimFirstAdmin({ ...eligible, invitationRequested: false })).toBe(false);
    expect(canClaimFirstAdmin({ ...eligible, email: "attacker@example.com" })).toBe(false);
  });

  it("normalizes email casing and surrounding whitespace", () => {
    expect(canClaimFirstAdmin({ ...eligible, email: "  FOREXEDGE LABLB@gmail.com ".replace(" ", "") })).toBe(true);
  });

  it("does not allow another user to take a claimed bootstrap", () => {
    expect(canClaimFirstAdmin({ ...eligible, alreadyClaimedBy: "user-2" })).toBe(false);
    expect(canClaimFirstAdmin({ ...eligible, existingAdminUserId: "user-2" })).toBe(false);
  });

  it("is idempotent for the same first administrator", () => {
    expect(canClaimFirstAdmin({ ...eligible, alreadyClaimedBy: "user-1", existingAdminUserId: "user-1" })).toBe(true);
  });
});
