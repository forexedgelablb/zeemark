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

const handleMediaStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // Only trusted app_metadata is accepted; user-editable metadata and request
  // bodies never determine staff privileges.
  const appMetadata = (ctx.jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const country = appMetadata.country_code;
  const role = appMetadata.role;

  if (
    (country !== "LB" && country !== "EG") ||
    (role !== "catalog_admin" && role !== "media_manager")
  ) {
    return json({ error: "ZEEMARK media staff access required" }, 403);
  }

  // This endpoint intentionally returns no catalogue, supplier, or financial data.
  return json({ country, access: "media_campaigns" });
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleMediaStaffRequest(req);
});
