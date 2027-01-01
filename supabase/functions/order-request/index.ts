import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  try {
    const body = await req.json();
    if (body?.website) return json(200, { accepted: true });
    const country = body?.countryCode;
    const name = typeof body?.customer?.name === "string" ? body.customer.name.trim() : "";
    const email = typeof body?.customer?.email === "string" ? body.customer.email.trim() : "";
    const phone = typeof body?.customer?.phone === "string" ? body.customer.phone.trim() : "";
    const address = body?.shippingAddress;
    const lines = body?.lines;
    const idempotencyKey = req.headers.get("idempotency-key") ?? body?.idempotencyKey;
    if (!["LB", "EG"].includes(country)) return json(400, { error: "Unsupported marketplace." });
    if (name.length < 2 || name.length > 120) return json(400, { error: "Enter your full name." });
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "Enter a valid email address." });
    if (phone.length < 6 || phone.length > 40) return json(400, { error: "Enter a valid phone number." });
    if (!address || typeof address !== "object" || Array.isArray(address)) return json(400, { error: "Enter your delivery address." });
    if (!Array.isArray(lines) || lines.length < 1 || lines.length > 20) return json(400, { error: "Your cart must contain between 1 and 20 products." });
    if (typeof idempotencyKey !== "string" || !/^[A-Za-z0-9-]{16,80}$/.test(idempotencyKey)) return json(400, { error: "Please refresh your cart and try again." });
    const normalizedLines = lines.map((line: Record<string, unknown>) => ({ productId: line?.productId, quantity: line?.quantity }));
    if (normalizedLines.some((line: { productId: unknown; quantity: unknown }) =>
      typeof line.productId !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(line.productId) ||
      !Number.isInteger(line.quantity) || Number(line.quantity) < 1 || Number(line.quantity) > 10
    )) return json(400, { error: "One or more cart items are invalid. Please review your cart." });
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) {
      console.error("Order request function is missing its server configuration.");
      return json(503, { error: "Order requests are temporarily unavailable." });
    }
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.rpc("create_guest_order_request", {
      p_country_code: country, p_customer_name: name, p_customer_email: email,
      p_customer_phone: phone, p_shipping_address: address,
      p_idempotency_key: idempotencyKey, p_lines: normalizedLines,
    });
    if (error) {
      const message = error.message ?? "";
      if (error.code === "P0001" && message === "Marketplace country does not match this database") {
        return json(400, { error: "This order cannot be placed in the selected marketplace.", code: "MARKETPLACE_COUNTRY_MISMATCH" });
      }
      if (error.code === "22023" && message === "Request key already used for a different order request") {
        return json(409, { error: "This request key was already used for a different order. Check your earlier request before submitting another.", code: "ORDER_REQUEST_CONFLICT" });
      }
      if (message.includes("no longer available")) return json(409, { error: "A product in your cart is no longer available. Please refresh the catalogue." });
      if (message.includes("different currencies")) return json(400, { error: "Please place separate requests for products in different currencies." });
      if (message.includes("Enter ") || message.includes("Invalid") || message.includes("must") || message.includes("greater") || message.includes("needs review")) return json(400, { error: message });
      console.error("Order request could not be saved:", message);
      return json(500, { error: "We could not save your request. Please try again." });
    }
    return json(201, { order: data });
  } catch (error) {
    console.error("Invalid order request:", error);
    return json(400, { error: "Please check your details and try again." });
  }
});
