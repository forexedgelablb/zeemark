import {
  GOOGLE_ADS_LANGUAGE_CRITERIA,
  normalizeGoogleKeyword,
  type GoogleDemandLanguage,
  type GoogleDemandObservationRow,
} from "./google-search-demand.ts";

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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(context.metricWindowStart) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(context.metricWindowEnd) ||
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
