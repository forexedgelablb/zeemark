import { withSupabase } from "npm:@supabase/server";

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

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // app_metadata is written by trusted server/admin processes. Never use
  // user_metadata or request-body values to decide staff access.
  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARKT catalogue staff access required" }, 403);
  }

  // @supabase/server supplies a server-only admin client. Its secret key
  // never enters browser code or the response.
  const admin = ctx.supabaseAdmin;
  const { data: products, error: productsError } = await admin
    .from("products")
    .select(
      "id,country_code,supplier_id,supplier_product_ref,title,currency,supplier_cost_minor,delivery_cost_minor,review_status,availability,published_at,created_at",
    )
    .eq("country_code", country)
    .order("created_at", { ascending: false });

  if (productsError) {
    console.error("Staff product query failed", productsError);
    return json({ error: "Unable to load catalogue records" }, 500);
  }

  const productRows = products ?? [];
  const productIds = productRows.map((product) => product.id);
  const supplierIds = [...new Set(productRows.map((product) => product.supplier_id))];
  const [supplierResult, priceResult] = await Promise.all([
    supplierIds.length
      ? admin
          .from("suppliers")
          .select("id,name,status,marketplace_name,external_supplier_ref,contact_email,contact_url")
          .eq("country_code", country)
          .in("id", supplierIds)
      : Promise.resolve({ data: [], error: null }),
    productIds.length
      ? admin
          .from("product_price_rules")
          .select("id,product_id,markup_basis_points,platform_fee_basis_points,customer_price_minor,currency,effective_from,created_at")
          .eq("country_code", country)
          .in("product_id", productIds)
          .order("effective_from", { ascending: false })
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (supplierResult.error || priceResult.error) {
    console.error("Staff supplier or price query failed", supplierResult.error ?? priceResult.error);
    return json({ error: "Unable to load supplier and pricing details" }, 500);
  }

  const suppliersById = new Map(
    (supplierResult.data ?? []).map((supplier) => [supplier.id, supplier]),
  );
  const latestPriceByProduct = new Map<string, unknown>();
  for (const price of priceResult.data ?? []) {
    if (!latestPriceByProduct.has(price.product_id)) {
      latestPriceByProduct.set(price.product_id, price);
    }
  }

  const records = productRows.map((product) => ({
    ...product,
    supplier: suppliersById.get(product.supplier_id) ?? null,
    latest_price: latestPriceByProduct.get(product.id) ?? null,
  }));

  return json({ country, records });
});

Deno.serve(async (req: Request) => {
  // Browser preflight requests do not carry the user's session token.
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
