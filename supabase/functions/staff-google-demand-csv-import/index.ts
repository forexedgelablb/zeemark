import { withSupabase } from "npm:@supabase/server";
import {
  isCountryGeoTargetConfigured,
  parseGoogleKeywordPlannerCsv,
  type GoogleDemandLanguage,
} from "../../../packages/catalog-domain/src/google-search-demand.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const LANGUAGES = new Set<GoogleDemandLanguage>(["ar", "en", "fr"]);

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARK catalogue staff access required" }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return json({ error: "Request body must be valid JSON" }, 400);
  }

  if (typeof body.csv !== "string") return json({ error: "csv must contain the exported CSV text" }, 400);
  if (typeof body.language_code !== "string" || !LANGUAGES.has(body.language_code as GoogleDemandLanguage)) {
    return json({ error: "language_code must be ar, en or fr" }, 400);
  }
  const configuredGeoTarget = Deno.env.get(country === "LB"
    ? "GOOGLE_ADS_LB_GEO_TARGET_RESOURCE"
    : "GOOGLE_ADS_EG_GEO_TARGET_RESOURCE") ?? "";
  if (!configuredGeoTarget) {
    return json({
      error: "google_geo_target_not_configured",
      message: "The server has no verified Google country target configured for this staff account. Import is disabled until an administrator configures it.",
      stored_observations: 0,
    }, 503);
  }
  if (
    typeof body.geo_target_resource !== "string" ||
    !isCountryGeoTargetConfigured(country, body.geo_target_resource, configuredGeoTarget)
  ) {
    return json({
      error: "google_geo_target_country_mismatch",
      message: "The selected Google geo target does not match the server-verified target for your country.",
      stored_observations: 0,
    }, 400);
  }

  let parsed;
  try {
    parsed = parseGoogleKeywordPlannerCsv(body.csv, {
      countryCode: country,
      languageCode: body.language_code as GoogleDemandLanguage,
      geoTargetResource: body.geo_target_resource,
      metricWindowStart: typeof body.metric_window_start === "string" ? body.metric_window_start : "",
      metricWindowEnd: typeof body.metric_window_end === "string" ? body.metric_window_end : "",
      categoryKey: typeof body.category_key === "string" ? body.category_key : null,
      fileName: typeof body.file_name === "string" ? body.file_name : null,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Invalid Keyword Planner CSV" }, 400);
  }

  if (parsed.rows.length === 0) {
    return json({
      country,
      total_data_rows: parsed.total_data_rows,
      rejected_rows: parsed.rejected_rows,
      stored_observations: 0,
      message: "No exact numeric search-volume rows were found. Rounded ranges and blank values are not imported.",
    }, 200);
  }

  const admin = ctx.supabaseAdmin;
  const first = parsed.rows[0];
  const { data: existing, error: existingError } = await admin
    .from("google_search_demand_observations")
    .select("normalized_keyword")
    .eq("country_code", country)
    .eq("source_provider", "google_ads_keyword_planner")
    .eq("language_code", first.language_code)
    .eq("geo_target_resource", first.geo_target_resource)
    .eq("metric_window_start", first.metric_window_start)
    .eq("metric_window_end", first.metric_window_end)
    .in("normalized_keyword", parsed.rows.map((row) => row.normalized_keyword))
    .limit(1000);

  if (existingError) {
    console.error("Google demand CSV duplicate check failed", existingError);
    return json({ error: "Unable to check existing Google Search observations" }, 500);
  }

  const existingKeywords = new Set((existing ?? []).map((row) => row.normalized_keyword));
  const seen = new Set<string>();
  const newRows = parsed.rows.filter((row) => {
    if (existingKeywords.has(row.normalized_keyword) || seen.has(row.normalized_keyword)) return false;
    seen.add(row.normalized_keyword);
    return true;
  });
  const duplicateRows = parsed.rows.length - newRows.length;

  if (newRows.length === 0) {
    return json({
      country,
      total_data_rows: parsed.total_data_rows,
      rejected_rows: parsed.rejected_rows,
      duplicate_rows: duplicateRows,
      stored_observations: 0,
      message: "All valid keywords already exist for this country, language, geo target and reporting period.",
    });
  }

  const { data: inserted, error: insertError } = await admin
    .from("google_search_demand_observations")
    .insert(newRows)
    .select("id");

  if (insertError) {
    console.error("Google demand CSV persistence failed", {
      country,
      rows: newRows.length,
      error: insertError.message,
    });
    return json({ error: "Unable to store Google Search CSV evidence" }, 500);
  }

  return json({
    country,
    language_code: first.language_code,
    geo_target_resource: first.geo_target_resource,
    search_network: "GOOGLE_SEARCH",
    metric_window_start: first.metric_window_start,
    metric_window_end: first.metric_window_end,
    total_data_rows: parsed.total_data_rows,
    rejected_rows: parsed.rejected_rows,
    duplicate_rows: duplicateRows,
    stored_observations: inserted?.length ?? newRows.length,
    product_linked_observations: 0,
    decision_support_only: true,
  }, 201);
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
