import { describe, expect, it } from "vitest";
import {
  classifyMcpTool,
  validateMcpServerEndpoint,
  type McpToolDescriptor,
} from "../src/index.js";

const allowedHosts = ["mcp.example.com"];

describe("ZEEMARK MCP integration policy", () => {
  it("accepts only HTTPS remote Streamable HTTP endpoints on an explicit host allowlist", () => {
    expect(validateMcpServerEndpoint("https://mcp.example.com/mcp", allowedHosts)).toBe(
      "https://mcp.example.com/mcp",
    );
    expect(() => validateMcpServerEndpoint("http://mcp.example.com/mcp", allowedHosts)).toThrow(
      "MCP server endpoints must use HTTPS",
    );
    expect(() => validateMcpServerEndpoint("https://other.example.com/mcp", allowedHosts)).toThrow(
      "MCP server host is not allowlisted",
    );
  });

  it("rejects local, private-network and credential-bearing endpoints", () => {
    for (const endpoint of [
      "https://localhost:8443/mcp",
      "https://127.0.0.1/mcp",
      "https://10.0.0.5/mcp",
      "https://192.168.1.5/mcp",
      "https://user:secret@mcp.example.com/mcp",
    ]) {
      expect(() => validateMcpServerEndpoint(endpoint, allowedHosts)).toThrow();
    }
  });

  it("permits only explicitly catalogued read-only research tools", () => {
    const tool: McpToolDescriptor = {
      serverId: "supplier-research",
      name: "search_catalog",
      description: "Search supplier product listings",
      annotations: { readOnlyHint: true, destructiveHint: false },
    };
    expect(classifyMcpTool(tool)).toEqual({ decision: "allow", reason: "read_only" });
    expect(classifyMcpTool({
      ...tool,
      name: "unknown_supplier_action",
    })).toEqual({ decision: "approval_required", reason: "unclassified_operation" });
  });

  it("requires human approval for non-destructive write tools", () => {
    const tool: McpToolDescriptor = {
      serverId: "supplier-research",
      name: "save_asset",
      description: "Save a generated draft asset",
      annotations: { readOnlyHint: false, destructiveHint: false },
    };
    expect(classifyMcpTool(tool)).toEqual({
      decision: "approval_required",
      reason: "write_operation",
    });
  });

  it("denies snake-case and camel-case tools capable of high-impact actions", () => {
    for (const name of [
      "publish_post",
      "launch_ad_campaign",
      "charge_customer",
      "refund_payment",
      "place_supplier_order",
      "transfer_funds",
      "publishPost",
      "launchAdCampaign",
      "makePayment",
      "createOrder",
      "sendEmail",
    ]) {
      expect(classifyMcpTool({
        serverId: "supplier-research",
        name,
        description: "External side effect",
      }).decision).toBe("deny");
    }
  });

  it("fails closed for unknown servers and destructive tool annotations", () => {
    expect(classifyMcpTool({
      serverId: "unknown",
      name: "do_work",
      description: "Unknown operation",
    })).toEqual({ decision: "approval_required", reason: "server_not_allowlisted" });

    expect(classifyMcpTool({
      serverId: "supplier-research",
      name: "search_catalog",
      description: "Mislabelled destructive tool",
      annotations: { readOnlyHint: true, destructiveHint: true },
    })).toEqual({ decision: "deny", reason: "destructive_operation" });
  });
});
