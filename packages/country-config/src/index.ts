import lebanon from "../../../country-config/lebanon/config.json";
import egypt from "../../../country-config/egypt/config.json";

export type CountryCode = "LB" | "EG";
export type DeploymentStatus = "planned" | "development" | "pilot" | "live";

export interface CountryConfig {
  countryCode: CountryCode;
  marketplaceName: "ZEEMARKT-LB" | "ZEEMARKT-EGY";
  supportedCurrencies: string[];
  defaultCurrency: string;
  locale: string;
  deploymentStatus: DeploymentStatus;
}

const COUNTRY_CONFIGS: Record<CountryCode, CountryConfig> = {
  LB: lebanon as CountryConfig,
  EG: egypt as CountryConfig,
};

export function loadCountryConfig(
  countryCode: string,
  override?: CountryConfig,
): CountryConfig {
  if (countryCode !== "LB" && countryCode !== "EG") {
    throw new Error(`Unsupported country code: ${countryCode}`);
  }

  const config = override ?? COUNTRY_CONFIGS[countryCode];

  if (config.countryCode !== countryCode) {
    throw new Error("Configuration country code does not match requested country code");
  }

  const expectedMarketplace = countryCode === "LB" ? "ZEEMARKT-LB" : "ZEEMARKT-EGY";
  if (config.marketplaceName !== expectedMarketplace) {
    throw new Error("Marketplace identity does not match country code");
  }

  if (
    !Array.isArray(config.supportedCurrencies) ||
    config.supportedCurrencies.length === 0 ||
    config.supportedCurrencies.some((currency) => typeof currency !== "string" || currency.trim() === "")
  ) {
    throw new Error("At least one valid supported currency is required");
  }

  if (!config.supportedCurrencies.includes(config.defaultCurrency)) {
    throw new Error("Default currency must be included in supported currencies");
  }

  if (!config.locale.trim()) {
    throw new Error("Locale is required");
  }

  return {
    ...config,
    supportedCurrencies: [...config.supportedCurrencies],
  };
}
