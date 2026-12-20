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

const allowedStatuses = new Set([
  "payment_pending", "paid", "awaiting_supplier_confirmation",
  "partially_accepted", "accepted", "fulfilling", "fulfilled",
  "cancelled", "refund_required", "partially_refunded", "refunded",
]);

const handleStaffRequest = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const claims = ctx.jwtClaims ?? {};
  const metadata = (claims.app_metadata ?? {}) as Record<string, unknown>;
  const country = metadata.country_code;
  const role = metadata.role;
  if ((country !== "LB" && country !== "EG") ||
      (role !== "catalog_admin" && role !== "supplier_manager")) {
    return json({ error: "ZEEMARK order operations access required" }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid request body" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }

  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  const nextStatus = typeof body.status === "string" ? body.status : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return json({ error: "A valid order ID is required" }, 400);
  }
  if (!allowedStatuses.has(nextStatus)) return json({ error: "Unsupported order status" }, 400);
  if (note.length < 5 || note.length > 1000) {
    return json({ error: "Enter an internal note of 5 to 1000 characters" }, 400);
  }
  const actorId = typeof claims.sub === "string" ? claims.sub : "";
  if (!actorId) return json({ error: "Staff identity could not be verified" }, 401);

  const { data, error } = await ctx.supabaseAdmin.rpc("record_staff_order_status", {
    p_country_code: country,
    p_order_id: orderId,
    p_actor_id: actorId,
    p_new_status: nextStatus,
    p_note: note,
  });
  if (error) {
    const message = error.message.includes("not allowed")
      ? "That order status change is not allowed."
      : error.message.includes("not found")
      ? "The order could not be found in your country."
      : error.message.includes("note")
      ? "Enter a valid internal note."
      : "Unable to update this order. Refresh and try again.";
    return json({ error: message }, 400);
  }
  return json({ result: data });
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await handleStaffRequest(req);
});
