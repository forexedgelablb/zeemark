import { withSupabase } from "npm:@supabase/server";
import { parseSupplierEvidenceQuery } from "./supplier-evidence-query.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

const trackedFields = [
  "supplier_type",
  "source_marketplace",
  "website_url",
  "contact_email",
  "contact_url",
  "country_of_origin",
  "business_registration",
  "ships_to_lebanon",
  "supports_dropshipping",
  "minimum_order_quantity",
  "estimated_dispatch_days",
  "shipping_methods",
  "payment_terms",
  "return_policy",
  "dispatch_location",
  "delivery_tracking",
  "payment_beneficiary",
  "quality_certifications",
  "image_rights",
] as const;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  // Country and role are read only from signed app_metadata claims.
  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARK supplier evidence staff access required" }, 403);
  }

  let filters;
  try {
    filters = parseSupplierEvidenceQuery(new URL(req.url));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Invalid query" }, 400);
  }

  const admin = ctx.supabaseAdmin;
  let suppliersQuery = admin
    .from("suppliers")
    .select("id,name,status")
    .eq("country_code", country)
    .order("name", { ascending: true })
    .limit(filters.limit);
  if (filters.supplierId) suppliersQuery = suppliersQuery.eq("id", filters.supplierId);

  const { data: suppliers, error: suppliersError } = await suppliersQuery;
  if (suppliersError) {
    console.error("Supplier evidence supplier query failed", suppliersError);
    return json({ error: "Unable to load supplier evidence queue" }, 500);
  }

  const supplierRows = suppliers ?? [];
  const supplierIds = supplierRows.map((supplier) => supplier.id);
  if (supplierIds.length === 0) {
    return json({
      country,
      count: 0,
      suppliers: [],
      evidence: [],
      review_events: [],
      tracked_fields: trackedFields,
    });
  }

  const [observationsResult, reviewsResult] = await Promise.all([
    admin
      .from("supplier_evidence_observations")
      .select("id,country_code,supplier_id,capture_run_id,field_key,raw_value,normalized_value,source_url,source_reference,evidence_class,observed_at,captured_at,confidence,confidence_method,evidence_fingerprint,expires_at,created_at")
      .eq("country_code", country)
      .in("supplier_id", supplierIds)
      .order("observed_at", { ascending: false })
      .limit(1000),
    admin
      .from("supplier_evidence_review_events")
      .select("id,country_code,supplier_id,evidence_observation_id,decision,reviewed_by,reviewed_at,notes,supersedes_review_event_id,created_at")
      .eq("country_code", country)
      .in("supplier_id", supplierIds)
      .order("reviewed_at", { ascending: false })
      .limit(1000),
  ]);

  if (observationsResult.error || reviewsResult.error) {
    console.error(
      "Supplier evidence ledger query failed",
      observationsResult.error ?? reviewsResult.error,
    );
    return json({ error: "Unable to load supplier evidence history" }, 500);
  }

  const observations = observationsResult.data ?? [];
  const reviews = reviewsResult.data ?? [];
  const supplierNames = new Map(supplierRows.map((supplier) => [supplier.id, supplier.name]));
  const latestReviewByObservation = new Map<string, (typeof reviews)[number]>();
  for (const review of reviews) {
    if (!latestReviewByObservation.has(review.evidence_observation_id)) {
      latestReviewByObservation.set(review.evidence_observation_id, review);
    }
  }

  const evidence = observations.map((observation) => ({
    ...observation,
    supplier_name: supplierNames.get(observation.supplier_id) ?? "Supplier not found",
    latest_review: latestReviewByObservation.get(observation.id) ?? null,
  }));

  const observedFieldsBySupplier = new Map<string, Set<string>>();
  for (const observation of observations) {
    const fields = observedFieldsBySupplier.get(observation.supplier_id) ?? new Set<string>();
    fields.add(observation.field_key);
    observedFieldsBySupplier.set(observation.supplier_id, fields);
  }

  const supplierSummaries = supplierRows.map((supplier) => {
    const observedFields = observedFieldsBySupplier.get(supplier.id) ?? new Set<string>();
    return {
      ...supplier,
      returned_observation_count: observations.filter((item) => item.supplier_id === supplier.id).length,
      fields_with_observations_in_response: trackedFields.filter((field) => observedFields.has(field)),
    };
  });

  return json({
    country,
    count: supplierSummaries.length,
    suppliers: supplierSummaries,
    evidence,
    review_events: reviews,
    tracked_fields: trackedFields,
    evidence_history_truncated: observations.length === 1000 || reviews.length === 1000,
    read_only: true,
  });
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
