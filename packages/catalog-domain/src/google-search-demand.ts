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
  source_reference: string | null;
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

export interface GoogleKeywordPlannerCsvContext {
  countryCode: "LB" | "EG";
  languageCode: GoogleDemandLanguage;
  geoTargetResource: string;
  metricWindowStart: string;
  metricWindowEnd: string;
  categoryKey?: string | null;
  fileName?: string | null;
}

export interface GoogleKeywordPlannerCsvResult {
  rows: GoogleDemandObservationRow[];
  total_data_rows: number;
  rejected_rows: number;
}

function parseCsvRecords(input: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((value) => value.trim() !== "")) records.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("CSV contains malformed quoting");
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    if (row.some((value) => value.trim() !== "")) records.push(row);
  }
  return records;
}

function normalizeHeader(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
}

function parseExactSearchCount(value: string): number | null {
  const normalized = value.trim().replace(/\u00a0/g, " ");
  if (!normalized || /[–—-]|\b(?:k|m)\b/i.test(normalized)) return null;
  const grouped = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized);
  if (!grouped) return null;
  const parsed = Number(normalized.replace(/,/g, ""));
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function parseGoogleKeywordPlannerCsv(
  csv: string,
  context: GoogleKeywordPlannerCsvContext,
): GoogleKeywordPlannerCsvResult {
  if (typeof csv !== "string" || !csv.trim()) throw new Error("CSV file is empty");
  if (new TextEncoder().encode(csv).length > 1_000_000) throw new Error("CSV exceeds the 1 MB limit");

  const records = parseCsvRecords(csv.replace(/^\uFEFF/, ""));
  if (records.length < 2) throw new Error("CSV must contain a header and at least one data row");
  if (records.length > 1001) throw new Error("CSV exceeds the 1,000-row limit");

  const headers = records[0].map(normalizeHeader);
  const keywordIndex = headers.indexOf("keyword");
  const averageIndex = headers.findIndex((header) =>
    header === "avgmonthlysearches" || header === "averagemonthlysearches"
  );
  if (keywordIndex < 0 || averageIndex < 0) {
    throw new Error("CSV must contain Keyword and Avg. monthly searches columns");
  }

  if (!/^geoTargetConstants\/\d+$/.test(context.geoTargetResource)) {
    throw new Error("A verified Google geo target resource is required");
  }
  const validDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  if (!validDate(context.metricWindowStart) ||
      !validDate(context.metricWindowEnd) ||
      context.metricWindowStart > context.metricWindowEnd) {
    throw new Error("A valid reporting period is required");
  }

  const rows: GoogleDemandObservationRow[] = [];
  let rejectedRows = 0;
  for (const record of records.slice(1)) {
    const keyword = (record[keywordIndex] ?? "").trim();
    const count = parseExactSearchCount(record[averageIndex] ?? "");
    if (keyword.length < 2 || keyword.length > 300 || count === null) {
      rejectedRows++;
      continue;
    }
    const keywordText = keyword;
    rows.push({
      country_code: context.countryCode,
      master_product_id: null,
      keyword_text: keywordText,
      normalized_keyword: normalizeGoogleKeyword(keywordText),
      category_key: context.categoryKey?.trim().slice(0, 80) || null,
      source_provider: "google_ads_keyword_planner",
      metric_type: "average_monthly_searches",
      language_code: context.languageCode,
      language_criterion_id: GOOGLE_ADS_LANGUAGE_CRITERIA[context.languageCode],
      geo_target_resource: context.geoTargetResource,
      search_network: "GOOGLE_SEARCH",
      average_monthly_searches: count,
      monthly_search_volumes: [],
      trend_index: null,
      metric_window_start: context.metricWindowStart,
      metric_window_end: context.metricWindowEnd,
      confidence: 0.75,
      verification_status: "estimated",
      source_reference: context.fileName?.slice(0, 255) ?? null,
      metadata: {
        import_method: "staff_keyword_planner_csv",
        source_file_name: context.fileName?.slice(0, 255) ?? null,
        exact_volume_only: true,
        rounded_ranges_rejected: true,
      },
    });
  }

  return {
    rows,
    total_data_rows: records.length - 1,
    rejected_rows: rejectedRows,
  };
}


/**
 * A request may state a geo target, but only a server-side country-specific
 * configuration can authorize it. This prevents a staff user from importing
 * another country's search evidence into their own country partition.
 */
export function isCountryGeoTargetConfigured(
  countryCode: "LB" | "EG",
  requestedResource: string,
  configuredResource: string,
): boolean {
  const validResource = /^geoTargetConstants\\/\\d+$/;
  return validResource.test(requestedResource) &&
    validResource.test(configuredResource) &&
    requestedResource === configuredResource &&
    (countryCode === "LB" || countryCode === "EG");
}
