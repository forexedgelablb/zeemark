import { createClient } from "npm:@supabase/supabase-js@2";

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

function getKeyFromJsonEnv(name: string): string | undefined {
  const raw = Deno.env.get(name);
  if (!raw) return undefined;
  try {
    const keys = JSON.parse(raw) as Record<string, string>;
    return keys.default;
  } catch {
    return undefined;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey =
    getKeyFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS") ??
    Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey =
    getKeyFromJsonEnv("SUPABASE_SECRET_KEYS") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");

  if (!supabaseUrl || !publishableKey || !secretKey) {
    console.error("ZEEMARKT staff API is missing required Supabase environment values");
    return json({ error: "Staff service is not configured" }, 503);
  }
  if (!authorization?.startsWith("Bearer ")) {
    return json({ error: "Authentication required" }, 401);
  }

  // Validate the user's token with Supabase Auth; never trust client-supplied
  // role or country values and never use user_metadata for authorization.
  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json({ error: "Invalid or expired session" }, 401);
  }

  const country = userData.user.app_metadata?.country_code;
  const role = userData.user.app_metadata?.role;
  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "supplier_manager")
  ) {
    return json({ error: "ZEEMARKT catalogue staff access required" }, 403);
  }

  // The secret key exists only in this server-side function. It is never
  // returned to, or embedded in, the browser.
  const admin = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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
  const latestPriceByProduct = new Map<string, (typeof priceResult.data extends (infer T)[] | null ? T : never)>();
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
