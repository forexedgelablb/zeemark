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
  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;
  if ((country !== "LB" && country !== "EG") ||
      (role !== "catalog_admin" && role !== "supplier_manager")) {
    return json({ error: "ZEEMARKT order operations access required" }, 403);
  }

  const { data, error } = await ctx.supabaseAdmin
    .from("orders")
    .select("id,order_reference,country_code,status,currency,subtotal_minor,shipping_minor,discount_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,created_at,order_items(id,product_title_snapshot,quantity,currency,retail_unit_price_minor,supplier_unit_cost_minor,delivery_cost_minor,supplier_id),order_status_events(id,previous_status,new_status,note,created_at,actor_id)")
    .eq("country_code", country)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Staff order query failed", error);
    return json({ error: "Unable to load order requests" }, 500);
  }
  return json({ country, records: data ?? [] });
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
