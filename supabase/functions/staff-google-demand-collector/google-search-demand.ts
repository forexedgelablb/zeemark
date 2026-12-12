export type GoogleDemandLanguage = "ar" | "en" | "fr";

export const GOOGLE_ADS_LANGUAGE_CRITERIA: Record<GoogleDemandLanguage, number> = {
  ar: 1019,
  en: 1000,
  fr: 1002,
};

export interface GoogleDemandContext {
  countryCode: "LB" | "EG";
  languageCode: GoogleDemandLanguage;
  languageCriterionId: number;
  geoTargetResource: string;
  metricWindowStart: string;
  metricWindowEnd: string;
  seedKeywords: string[];
  masterProductId: string | null;
  categoryKey: string | null;
  apiVersion: string;
  requestId: string | null;
}

export interface GoogleDemandObservationRow {
  country_code: "LB" | "EG";
  master_product_id: string | null;
  keyword_text: string;
  normalized_keyword: string;
  category_key: string | null;
  source_provider: "google_ads_keyword_planner";
  metric_type: "average_monthly_searches" | "monthly_search_volume";
  language_code: GoogleDemandLanguage;
  language_criterion_id: number;
  geo_target_resource: string;
  search_network: "GOOGLE_SEARCH";
  average_monthly_searches: number | null;
  monthly_search_volumes: Array<{ year: number; month: string; monthly_searches: number }>;
  trend_index: null;
  metric_window_start: string;
  metric_window_end: string;
  confidence: number;
  verification_status: "estimated";
  source_reference: null;
  metadata: Record<string, unknown>;
}

export function normalizeGoogleKeyword(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function finiteNonNegativeInteger(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function mapMonthlyVolumes(value: unknown): Array<{ year: number; month: string; monthly_searches: number }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    const year = finiteNonNegativeInteger(item.year);
    const monthlySearches = finiteNonNegativeInteger(item.monthlySearches);
    const month = typeof item.month === "string" ? item.month : "";
    if (year === null || monthlySearches === null || !/^(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/.test(month)) return [];
    return [{ year, month, monthly_searches: monthlySearches }];
  });
}

export function mapGoogleKeywordIdea(
  idea: unknown,
  context: GoogleDemandContext,
): GoogleDemandObservationRow | null {
  if (!idea || typeof idea !== "object") return null;
  const item = idea as Record<string, unknown>;
  if (typeof item.text !== "string" || item.text.trim().length < 2) return null;
  const metrics = item.keywordIdeaMetrics;
  if (!metrics || typeof metrics !== "object") return null;
  const metric = metrics as Record<string, unknown>;
  const averageMonthlySearches = finiteNonNegativeInteger(metric.avgMonthlySearches);
  const monthlySearchVolumes = mapMonthlyVolumes(metric.monthlySearchVolumes);
  if (averageMonthlySearches === null && monthlySearchVolumes.length === 0) return null;

  const keywordText = item.text.trim().slice(0, 300);
  const normalizedKeyword = normalizeGoogleKeyword(keywordText);
  const seedMatchesExactly = context.seedKeywords.some(
    (seed) => normalizeGoogleKeyword(seed) === normalizedKeyword,
  );
  const competition = typeof metric.competition === "string" ? metric.competition : null;
  const competitionIndex = finiteNonNegativeInteger(metric.competitionIndex);

  return {
    country_code: context.countryCode,
    // Related keyword ideas are not automatically attributed to the seed product.
    master_product_id: seedMatchesExactly ? context.masterProductId : null,
    keyword_text: keywordText,
    normalized_keyword: normalizedKeyword,
    category_key: context.categoryKey,
    source_provider: "google_ads_keyword_planner",
    metric_type: averageMonthlySearches !== null ? "average_monthly_searches" : "monthly_search_volume",
    language_code: context.languageCode,
    language_criterion_id: context.languageCriterionId,
    geo_target_resource: context.geoTargetResource,
    search_network: "GOOGLE_SEARCH",
    average_monthly_searches: averageMonthlySearches,
    monthly_search_volumes: monthlySearchVolumes,
    trend_index: null,
    metric_window_start: context.metricWindowStart,
    metric_window_end: context.metricWindowEnd,
    confidence: 0.8,
    verification_status: "estimated",
    source_reference: null,
    metadata: {
      competition,
      competition_index: competitionIndex,
      input_seed_keywords: context.seedKeywords,
      api_version: context.apiVersion,
      google_request_id: context.requestId,
    },
  };
}
