import { withSupabase } from "npm:@supabase/server";
import { parseSupplierCatalogueCsv } from "../../../packages/catalog-domain/src/supplier-catalogue-intake.ts";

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

const MAX_CSV_BYTES = 1_000_000;
const MAX_ROWS = 1_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARK supplier-management staff access required" }, 403);
  }

  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_CSV_BYTES + 20_000) {
    return json({ error: "Catalogue upload exceeds the 1 MB limit" }, 413);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return json({ error: "Request body must be valid JSON" }, 400);
  }

  const supplierId = body.supplier_id;
  const csv = body.csv;
  const sourceFilename = typeof body.source_filename === "string"
    ? body.source_filename.trim().replace(/[\\/\\r\\n]/g, "_").slice(0, 180)
    : "supplier-catalogue.csv";

  if (typeof supplierId !== "string" || !UUID_PATTERN.test(supplierId)) {
    return json({ error: "A valid supplier_id is required" }, 400);
  }
  if (typeof csv !== "string" || new TextEncoder().encode(csv).byteLength > MAX_CSV_BYTES) {
    return json({ error: "CSV content is required and must not exceed 1 MB" }, 413);
  }

  let parsed;
  try {
    parsed = parseSupplierCatalogueCsv(csv);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unable to parse catalogue CSV" }, 400);
  }

  const totalRows = parsed.rows.length + parsed.rejected.length;
  if (totalRows > MAX_ROWS) {
    return json({ error: `Catalogue contains more than the ${MAX_ROWS}-row limit` }, 413);
  }
  if (totalRows === 0) return json({ error: "Catalogue contains no product rows" }, 400);

  const admin = ctx.supabaseAdmin;
  const { data: supplier, error: supplierError } = await admin
    .from("suppliers")
    .select("id,country_code,name,status")
    .eq("id", supplierId)
    .eq("country_code", country)
    .maybeSingle();

  if (supplierError) {
    console.error("Supplier catalogue supplier lookup failed", supplierError);
    return json({ error: "Unable to verify supplier" }, 500);
  }
  if (!supplier || (supplier.status !== "pending_review" && supplier.status !== "approved")) {
    return json({ error: "Supplier must exist in this country and be pending review or approved" }, 404);
  }

  const actorId = typeof ctx.jwtClaims?.sub === "string" ? ctx.jwtClaims.sub : null;
  const { data: batch, error: batchError } = await admin
    .from("supplier_catalogue_import_batches")
    .insert({
      country_code: country,
      supplier_id: supplier.id,
      uploaded_by: actorId,
      source_filename: sourceFilename || "supplier-catalogue.csv",
      status: "received",
      total_rows: totalRows,
      accepted_rows: parsed.rows.length,
      rejected_rows: parsed.rejected.length,
      rejection_details: parsed.rejected,
    })
    .select("id")
    .single();

  if (batchError || !batch) {
    console.error("Supplier catalogue batch creation failed", batchError);
    return json({ error: "Unable to create catalogue import record" }, 500);
  }

  const rows = parsed.rows.map((row) => ({
    batch_id: batch.id,
    country_code: country,
    supplier_id: supplier.id,
    source_row_number: row.sourceRowNumber,
    supplier_sku: row.supplierSku,
    title: row.title,
    category: row.category,
    description: row.description,
    currency: row.currency,
    supplier_cost_minor: row.supplierCostMinor,
    minimum_order_quantity: row.minimumOrderQuantity,
    stock_status: row.stock,
    reported_units_sold: row.reportedUnitsSold,
    sales_window_days: row.salesWindowDays,
    source_url: row.sourceUrl,
    image_url: row.imageUrl,
    duplicate_fingerprint: row.duplicateFingerprint,
    evidence_status: row.evidenceStatus,
    review_status: "pending_review",
  }));

  for (let offset = 0; offset < rows.length; offset += 200) {
    const { error } = await admin
      .from("supplier_catalogue_import_rows")
      .insert(rows.slice(offset, offset + 200));
    if (error) {
      console.error("Supplier catalogue row persistence failed", { batchId: batch.id, error });
      await admin
        .from("supplier_catalogue_import_batches")
        .update({ status: "failed", completed_at: new Date().toISOString() })
        .eq("id", batch.id);
      return json({ error: "Catalogue batch was recorded but its product rows could not be stored. Contact an administrator with the batch ID.", batch_id: batch.id }, 500);
    }
  }

  const { error: completeError } = await admin
    .from("supplier_catalogue_import_batches")
    .update({ status: "stored", completed_at: new Date().toISOString() })
    .eq("id", batch.id);

  if (completeError) {
    console.error("Supplier catalogue batch completion update failed", completeError);
    return json({ error: "Catalogue rows were stored but batch completion could not be recorded", batch_id: batch.id }, 500);
  }

  return json({
    batch_id: batch.id,
    supplier: { id: supplier.id, name: supplier.name, status: supplier.status },
    country,
    total_rows: totalRows,
    accepted_rows: rows.length,
    rejected_rows: parsed.rejected.length,
    review_status: "pending_review",
    published_products_created: 0,
    rejected: parsed.rejected,
  }, 201);
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
