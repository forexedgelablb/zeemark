import { withSupabase } from "npm:@supabase/server";
import {
  GOOGLE_ADS_LANGUAGE_CRITERIA,
  mapGoogleKeywordIdea,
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LANGUAGES = new Set<GoogleDemandLanguage>(["ar", "en", "fr"]);
const MONTHS = [
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
];

function getLastTwelveCompleteMonths(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  return {
    start: { year: start.getUTCFullYear(), month: MONTHS[start.getUTCMonth()] },
    end: { year: end.getUTCFullYear(), month: MONTHS[end.getUTCMonth()] },
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

async function getGoogleAccessToken(clientId: string, clientSecret: string, refreshToken: string) {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new Error("google_oauth_failed");
  }
  const payload = await response.json() as { access_token?: unknown };
  if (typeof payload.access_token !== "string" || !payload.access_token) {
    throw new Error("google_oauth_invalid_response");
  }
  return payload.access_token;
}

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

  const rawKeywords = body.keywords;
  if (!Array.isArray(rawKeywords) || rawKeywords.length < 1 || rawKeywords.length > 20) {
    return json({ error: "Provide between 1 and 20 seed keywords" }, 400);
  }
  const keywords = [...new Set(rawKeywords
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length >= 2 && value.length <= 300))];
  if (keywords.length !== rawKeywords.length || keywords.length === 0) {
    return json({ error: "Every seed keyword must be a unique string between 2 and 300 characters" }, 400);
  }

  const languageCode = body.language_code;
  if (typeof languageCode !== "string" || !LANGUAGES.has(languageCode as GoogleDemandLanguage)) {
    return json({ error: "language_code must be ar, en or fr" }, 400);
  }
  const language = languageCode as GoogleDemandLanguage;

  const categoryKey = typeof body.category_key === "string"
    ? body.category_key.trim().slice(0, 80) || null
    : null;
  const masterProductId = body.master_product_id === undefined || body.master_product_id === null
    ? null
    : body.master_product_id;
  if (masterProductId !== null && (typeof masterProductId !== "string" || !UUID_PATTERN.test(masterProductId))) {
    return json({ error: "master_product_id must be a valid UUID" }, 400);
  }

  const customerId = (Deno.env.get("GOOGLE_ADS_CUSTOMER_ID") ?? "").replace(/-/g, "");
  const clientId = Deno.env.get("GOOGLE_ADS_OAUTH_CLIENT_ID") ?? "";
  const clientSecret = Deno.env.get("GOOGLE_ADS_OAUTH_CLIENT_SECRET") ?? "";
  const refreshToken = Deno.env.get("GOOGLE_ADS_REFRESH_TOKEN") ?? "";
  const geoTargetResource = Deno.env.get(country === "LB"
    ? "GOOGLE_ADS_LB_GEO_TARGET_RESOURCE"
    : "GOOGLE_ADS_EG_GEO_TARGET_RESOURCE") ?? "";
  const apiVersion = Deno.env.get("GOOGLE_ADS_API_VERSION") ?? "v26";
  const missingConfiguration = [
    ["GOOGLE_ADS_CUSTOMER_ID", /^\d{10}$/.test(customerId)],
    ["GOOGLE_ADS_OAUTH_CLIENT_ID", Boolean(clientId)],
    ["GOOGLE_ADS_OAUTH_CLIENT_SECRET", Boolean(clientSecret)],
    ["GOOGLE_ADS_REFRESH_TOKEN", Boolean(refreshToken)],
    [country === "LB" ? "GOOGLE_ADS_LB_GEO_TARGET_RESOURCE" : "GOOGLE_ADS_EG_GEO_TARGET_RESOURCE", /^geoTargetConstants\/\d+$/.test(geoTargetResource)],
  ].filter(([, configured]) => !configured).map(([name]) => name);

  if (missingConfiguration.length) {
    return json({
      error: "google_ads_not_configured",
      message: "Google Ads collection is safely disabled until the server-side connection is configured.",
      missing_configuration: missingConfiguration,
      stored_observations: 0,
    }, 503);
  }
  if (!/^v\d+$/.test(apiVersion)) {
    return json({ error: "Invalid GOOGLE_ADS_API_VERSION server configuration" }, 500);
  }

  const admin = ctx.supabaseAdmin;
  if (typeof masterProductId === "string") {
    const { data: masterProduct, error: masterProductError } = await admin
      .from("master_products")
      .select("id")
      .eq("id", masterProductId)
      .maybeSingle();
    if (masterProductError) {
      console.error("Google demand master-product validation failed", masterProductError);
      return json({ error: "Unable to validate master product" }, 500);
    }
    if (!masterProduct) return json({ error: "Master product not found" }, 404);
  }

  const window = getLastTwelveCompleteMonths();
  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(clientId, clientSecret, refreshToken);
  } catch (error) {
    console.error("Google Ads OAuth token refresh failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "google_oauth_failed", stored_observations: 0 }, 502);
  }

  const requestBody = {
    keywordSeed: { keywords },
    geoTargetConstants: [geoTargetResource],
    language: `languageConstants/${GOOGLE_ADS_LANGUAGE_CRITERIA[language]}`,
    keywordPlanNetwork: "GOOGLE_SEARCH",
    includeAdultKeywords: false,
    historicalMetricsOptions: { yearMonthRange: { start: window.start, end: window.end } },
    pageSize: 1000,
  };

  const loginCustomerId = (Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID") ?? "").replace(/-/g, "");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };
  // Developer tokens were sunset in September 2026; do not send the obsolete header.
  if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;

  let googleResponse: Response;
  try {
    googleResponse = await fetch(
      `https://googleads.googleapis.com/${apiVersion}/customers/${customerId}:generateKeywordIdeas`,
      { method: "POST", headers, body: JSON.stringify(requestBody) },
    );
  } catch {
    return json({ error: "google_ads_unreachable", stored_observations: 0 }, 502);
  }

  const googleRequestId = googleResponse.headers.get("request-id")
    ?? googleResponse.headers.get("google-ads-request-id");
  if (!googleResponse.ok) {
    // Do not expose raw provider error payloads or any credentials to staff clients.
    console.error("Google Ads keyword request rejected", {
      status: googleResponse.status,
      requestId: googleRequestId,
      country,
      apiVersion,
    });
    return json({
      error: "google_ads_request_rejected",
      message: "Google Ads rejected the keyword request. Check the Google Cloud project's API access and keyword-research permission.",
      provider_status: googleResponse.status,
      request_id: googleRequestId,
      stored_observations: 0,
    }, 502);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await googleResponse.json() as Record<string, unknown>;
  } catch {
    return json({ error: "google_ads_invalid_response", stored_observations: 0 }, 502);
  }
  const ideas = Array.isArray(payload.results) ? payload.results : [];
  const context = {
    countryCode: country,
    languageCode: language,
    languageCriterionId: GOOGLE_ADS_LANGUAGE_CRITERIA[language],
    geoTargetResource,
    metricWindowStart: window.startDate,
    metricWindowEnd: window.endDate,
    seedKeywords: keywords,
    masterProductId: masterProductId as string | null,
    categoryKey,
    apiVersion,
    requestId: googleRequestId,
  } as const;
  const rows = ideas
    .map((idea) => mapGoogleKeywordIdea(idea, context))
    .filter((row) => row !== null);

  if (rows.length === 0) {
    return json({
      country,
      language_code: language,
      metric_window_start: window.startDate,
      metric_window_end: window.endDate,
      returned_keyword_ideas: ideas.length,
      stored_observations: 0,
      message: "Google returned no usable historical search-volume metrics; no placeholder values were stored.",
    });
  }

  const { data: inserted, error: insertError } = await admin
    .from("google_search_demand_observations")
    .insert(rows)
    .select("id");

  if (insertError) {
    console.error("Google demand evidence persistence failed", {
      country,
      requestId: googleRequestId,
      error: insertError.message,
    });
    return json({ error: "Unable to store Google Search evidence", stored_observations: 0 }, 500);
  }

  return json({
    country,
    language_code: language,
    geo_target_resource: geoTargetResource,
    search_network: "GOOGLE_SEARCH",
    metric_window_start: window.startDate,
    metric_window_end: window.endDate,
    returned_keyword_ideas: ideas.length,
    stored_observations: inserted?.length ?? rows.length,
    product_linked_observations: rows.filter((row) => row.master_product_id !== null).length,
    related_keywords_left_unlinked: rows.filter((row) => row.master_product_id === null).length,
    request_id: googleRequestId,
    decision_support_only: true,
  }, 201);
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
