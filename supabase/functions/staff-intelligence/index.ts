import { withSupabase } from "npm:@supabase/server";
import { parseIntelligenceQuery } from "./intelligence-query.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  // Trusted app_metadata only. Never use user_metadata or query/body values
  // to determine the caller's role or country.
  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARK intelligence staff access required" }, 403);
  }

  let filters;
  try {
    filters = parseIntelligenceQuery(new URL(req.url));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Invalid query" }, 400);
  }

  const admin = ctx.supabaseAdmin;
  const { data: importSuppliers, error: importSuppliersError } = await admin
    .from("suppliers")
    .select("id,name,status")
    .eq("country_code", country)
    .in("status", ["pending_review", "approved"])
    .order("name", { ascending: true })
    .limit(200);

  if (importSuppliersError) {
    console.error("Intelligence supplier selector query failed", importSuppliersError);
    return json({ error: "Unable to load supplier list" }, 500);
  }

  const [candidateRowsResult, importBatchesResult] = await Promise.all([
    admin
      .from("supplier_catalogue_import_rows")
      .select("id,batch_id,supplier_id,source_row_number,supplier_sku,title,category,description,currency,supplier_cost_minor,minimum_order_quantity,stock_status,reported_units_sold,sales_window_days,source_url,image_url,duplicate_fingerprint,evidence_status,review_status,created_at")
      .eq("country_code", country)
      .eq("review_status", "pending_review")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("supplier_catalogue_import_batches")
      .select("id,supplier_id,source_filename,status,total_rows,accepted_rows,rejected_rows,created_at,completed_at")
      .eq("country_code", country)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (candidateRowsResult.error || importBatchesResult.error) {
    console.error("Supplier catalogue review queue query failed", candidateRowsResult.error ?? importBatchesResult.error);
    return json({ error: "Unable to load supplier catalogue review queue" }, 500);
  }

  const supplierNamesById = new Map((importSuppliers ?? []).map((supplier) => [supplier.id, supplier.name]));
  const catalogueCandidates = (candidateRowsResult.data ?? []).map((candidate) => ({
    ...candidate,
    supplier_name: supplierNamesById.get(candidate.supplier_id) ?? "Supplier not found",
  }));
  let scoresQuery = admin
    .from("product_opportunity_scores")
    .select("id,country_code,product_id,model_version,opportunity_score,confidence,decision,component_scores,blockers,calculated_at")
    .eq("country_code", country)
    .order("calculated_at", { ascending: false })
    .limit(1000);

  const { data: scoreRows, error: scoreError } = await scoresQuery;
  if (scoreError) {
    console.error("Intelligence score query failed", scoreError);
    return json({ error: "Unable to load intelligence scores" }, 500);
  }

  // Score history is append-only. Keep only the newest calculation per offer.
  const latestScoreByProduct = new Map<string, (typeof scoreRows)[number]>();
  for (const score of scoreRows ?? []) {
    if (!latestScoreByProduct.has(score.product_id)) {
      latestScoreByProduct.set(score.product_id, score);
    }
  }
  const latestScores = [...latestScoreByProduct.values()]
    .filter((score) => !filters.decision || score.decision === filters.decision)
    .slice(0, filters.limit);
  const productIds = latestScores.map((score) => score.product_id);
  if (productIds.length === 0) return json({ country, records: [], count: 0, suppliers: importSuppliers ?? [], catalogue_candidates: catalogueCandidates, import_batches: importBatchesResult.data ?? [] });

  const { data: products, error: productsError } = await admin
    .from("products")
    .select("id,country_code,master_product_id,supplier_id,supplier_product_ref,title,currency,supplier_cost_minor,delivery_cost_minor,review_status,availability")
    .eq("country_code", country)
    .in("id", productIds);

  if (productsError) {
    console.error("Intelligence product query failed", productsError);
    return json({ error: "Unable to load intelligence product details" }, 500);
  }

  const productRows = products ?? [];
  const supplierIds = [...new Set(productRows.map((product) => product.supplier_id))];
  const masterProductIds = [...new Set(
    productRows
      .map((product) => product.master_product_id)
      .filter((id): id is string => typeof id === "string"),
  )];

  const [suppliersResult, snapshotsResult, demandResult, googleDemandResult] = await Promise.all([
    supplierIds.length
      ? admin
          .from("suppliers")
          .select("id,name,status,minimum_order_quantity,ships_to_lebanon,supports_dropshipping,last_verified_at")
          .eq("country_code", country)
          .in("id", supplierIds)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("supplier_offer_snapshots")
      .select("id,product_id,source_kind,verification_status,observed_at,currency,supplier_cost_minor,shipping_cost_minor,stock_status,units_sold,sales_window_days,confidence,evidence_url,evidence_reference")
      .eq("country_code", country)
      .in("product_id", productIds)
      .order("observed_at", { ascending: false })
      .limit(1000),
    masterProductIds.length
      ? admin
          .from("product_demand_signals")
          .select("id,master_product_id,signal_type,source_name,verification_status,raw_value,normalized_score,observed_at,window_start,window_end,confidence,evidence_url,evidence_reference")
          .eq("country_code", country)
          .in("master_product_id", masterProductIds)
          .order("observed_at", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
    masterProductIds.length
      ? admin
          .from("google_search_demand_observations")
          .select("id,master_product_id,keyword_text,source_provider,metric_type,language_code,geo_target_resource,search_network,average_monthly_searches,monthly_search_volumes,trend_index,metric_window_start,metric_window_end,confidence,verification_status,observed_at,source_reference")
          .eq("country_code", country)
          .in("master_product_id", masterProductIds)
          .order("observed_at", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (suppliersResult.error || snapshotsResult.error || demandResult.error || googleDemandResult.error) {
    console.error(
      "Intelligence evidence query failed",
      suppliersResult.error ?? snapshotsResult.error ?? demandResult.error ?? googleDemandResult.error,
    );
    return json({ error: "Unable to load intelligence evidence" }, 500);
  }

  const suppliersById = new Map(
    (suppliersResult.data ?? []).map((supplier) => [supplier.id, supplier]),
  );
  const latestSnapshotByProduct = new Map<string, (typeof snapshotsResult.data)[number]>();
  for (const snapshot of snapshotsResult.data ?? []) {
    if (!latestSnapshotByProduct.has(snapshot.product_id)) {
      latestSnapshotByProduct.set(snapshot.product_id, snapshot);
    }
  }
  const demandByMasterProduct = new Map<string, unknown[]>();
  for (const signal of demandResult.data ?? []) {
    const existing = demandByMasterProduct.get(signal.master_product_id) ?? [];
    existing.push(signal);
    demandByMasterProduct.set(signal.master_product_id, existing);
  }
  const googleDemandByMasterProduct = new Map<string, unknown[]>();
  for (const observation of googleDemandResult.data ?? []) {
    const existing = googleDemandByMasterProduct.get(observation.master_product_id) ?? [];
    existing.push(observation);
    googleDemandByMasterProduct.set(observation.master_product_id, existing);
  }
  const productsById = new Map(productRows.map((product) => [product.id, product]));

  const records = latestScores.flatMap((score) => {
    const product = productsById.get(score.product_id);
    if (!product) return [];
    return [{
      ...score,
      product,
      supplier: suppliersById.get(product.supplier_id) ?? null,
      latest_supplier_evidence: latestSnapshotByProduct.get(product.id) ?? null,
      market_demand_evidence: product.master_product_id
        ? demandByMasterProduct.get(product.master_product_id) ?? []
        : [],
      google_search_demand_evidence: product.master_product_id
        ? googleDemandByMasterProduct.get(product.master_product_id) ?? []
        : [],
    }];
  });

  return json({ country, count: records.length, records, suppliers: importSuppliers ?? [], catalogue_candidates: catalogueCandidates, import_batches: importBatchesResult.data ?? [] });
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
