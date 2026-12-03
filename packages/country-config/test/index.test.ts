import { describe, expect, it } from "vitest";
import { loadCountryConfig, type CountryConfig } from "../src/index.js";

describe("country configuration", () => {
  it("loads ZEEMARKT-LB with USD and LBP support", () => {
    const config = loadCountryConfig("LB");

    expect(config.countryCode).toBe("LB");
    expect(config.marketplaceName).toBe("ZEEMARKT-LB");
    expect(config.supportedCurrencies).toEqual(["USD", "LBP"]);
    expect(config.defaultCurrency).toBe("USD");
  });

  it("loads ZEEMARKT-EGY independently with EGP", () => {
    const config = loadCountryConfig("EG");

    expect(config.countryCode).toBe("EG");
    expect(config.marketplaceName).toBe("ZEEMARKT-EGY");
    expect(config.supportedCurrencies).toEqual(["EGP"]);
    expect(config.defaultCurrency).toBe("EGP");
  });

  it("rejects unknown country deployments", () => {
    expect(() => loadCountryConfig("AE")).toThrow("Unsupported country code");
  });

  it("rejects a configuration whose marketplace identity does not match its country", () => {
    const invalid: CountryConfig = {
      countryCode: "LB",
      marketplaceName: "ZEEMARKT-EGY",
      supportedCurrencies: ["USD", "LBP"],
      defaultCurrency: "USD",
      locale: "en-LB",
      deploymentStatus: "planned",
    };

    expect(() => loadCountryConfig("LB", invalid)).toThrow(
      "Marketplace identity does not match country code",
    );
  });

  it("rejects a default currency that is not supported", () => {
    const invalid: CountryConfig = {
      countryCode: "EG",
      marketplaceName: "ZEEMARKT-EGY",
      supportedCurrencies: ["EGP"],
      defaultCurrency: "USD",
      locale: "en-EG",
      deploymentStatus: "planned",
    };

    expect(() => loadCountryConfig("EG", invalid)).toThrow(
      "Default currency must be included in supported currencies",
    );
  });
});
