import { describe, expect, it } from "vitest";
import { authorizeAgentToolCall, type AgentSessionContext } from "../src/index";

const lebanonSession: AgentSessionContext = {
  actorId: "staff-operator-1",
  countryCode: "LB",
  allowedScopes: ["supplier.research.read", "catalog.public.read"],
};

describe("read-only agent tool authorization", () => {
  it("allows a granted read when actor and country match the authenticated session", () => {
    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: "staff-operator-1",
        countryCode: "LB",
        scope: "supplier.research.read",
      }),
    ).toEqual({ allowed: true });
  });

  it("rejects a model-requested country that differs from the authenticated session", () => {
    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: "staff-operator-1",
        countryCode: "EG",
        scope: "supplier.research.read",
      }),
    ).toEqual({ allowed: false, reason: "country_mismatch" });
  });

  it("rejects a different actor even when the requested scope is granted", () => {
    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: "untrusted-model-actor",
        countryCode: "LB",
        scope: "supplier.research.read",
      }),
    ).toEqual({ allowed: false, reason: "actor_mismatch" });
  });

  it("rejects unsupported scopes and supported scopes that were not granted", () => {
    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: "staff-operator-1",
        countryCode: "LB",
        scope: "catalog.private.costs.read",
      }),
    ).toEqual({ allowed: false, reason: "scope_not_supported" });

    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: "staff-operator-1",
        countryCode: "LB",
        scope: "country.config.read",
      }),
    ).toEqual({ allowed: false, reason: "scope_not_granted" });
  });

  it("rejects a forged session containing mutation scopes", () => {
    const forgedSession = {
      ...lebanonSession,
      allowedScopes: ["supplier.approve", "payment.refund", "supplier.research.read"],
    } as unknown as AgentSessionContext;

    expect(
      authorizeAgentToolCall(forgedSession, {
        actorId: "staff-operator-1",
        countryCode: "LB",
        scope: "supplier.approve",
      }),
    ).toEqual({ allowed: false, reason: "invalid_session" });

    expect(
      authorizeAgentToolCall(forgedSession, {
        actorId: "staff-operator-1",
        countryCode: "LB",
        scope: "supplier.research.read",
      }),
    ).toEqual({ allowed: false, reason: "invalid_session" });
  });

  it("rejects malformed country and actor context", () => {
    expect(
      authorizeAgentToolCall(
        { ...lebanonSession, countryCode: "AE" } as unknown as AgentSessionContext,
        { actorId: "staff-operator-1", countryCode: "LB", scope: "supplier.research.read" },
      ),
    ).toEqual({ allowed: false, reason: "invalid_session" });

    expect(
      authorizeAgentToolCall(lebanonSession, {
        actorId: " ",
        countryCode: "LB",
        scope: "supplier.research.read",
      }),
    ).toEqual({ allowed: false, reason: "invalid_request" });
  });
});
