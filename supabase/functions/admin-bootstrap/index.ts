import { canClaimFirstAdmin } from "../_shared/admin-bootstrap.ts";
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

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Supabase server configuration is unavailable");
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bootstrapTable = "zeemark_first_admin_bootstrap";

async function listLebanonAdmins() {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  return data.users.filter((user) =>
    user.app_metadata?.country_code === "LB" &&
    (user.app_metadata?.role === "catalog_admin" || user.app_metadata?.role === "supplier_manager")
  );
}

async function requestInvitation() {
  const { data: state, error: readError } = await admin
    .from(bootstrapTable).select("admin_email,invite_requested_at,claimed_user_id,claimed_at")
    .eq("singleton", true).single();
  if (readError || !state) return json({ error: "Administrator setup is not available." }, 503);
  if (state.claimed_at) return json({ message: "The first administrator has already been configured." }, 200);
  if (state.invite_requested_at) {
    return json({ message: "The setup invitation has already been requested. Check the designated ZEEMARK email inbox." }, 200);
  }

  const existingAdmins = await listLebanonAdmins();
  if (existingAdmins.length > 0) {
    return json({ message: "A ZEEMARK Lebanon administrator already exists." }, 200);
  }

  const requestedAt = new Date().toISOString();
  const { data: claimedRow, error: claimError } = await admin
    .from(bootstrapTable)
    .update({ invite_requested_at: requestedAt })
    .eq("singleton", true)
    .is("invite_requested_at", null)
    .is("claimed_at", null)
    .select("admin_email")
    .maybeSingle();
  if (claimError) return json({ error: "Unable to start administrator setup. Try again later." }, 503);
  if (!claimedRow) return json({ message: "The setup invitation has already been requested. Check the designated ZEEMARK email inbox." }, 200);

  const redirectTo = "https://zeemark-lb.onrender.com/admin/setup";
  let invitation = await admin.auth.admin.inviteUserByEmail(claimedRow.admin_email, { redirectTo });
  if (invitation.error && /redirect|allow.?list/i.test(invitation.error.message)) {
    invitation = await admin.auth.admin.inviteUserByEmail(claimedRow.admin_email);
  }
  if (invitation.error) {
    await admin.from(bootstrapTable).update({ invite_requested_at: null }).eq("singleton", true).is("claimed_at", null);
    console.error("First admin invitation failed", invitation.error.message);
    return json({ error: "The invitation email could not be sent. Administrator setup remains available to retry." }, 503);
  }
  return json({ message: "A secure administrator invitation has been sent to the designated ZEEMARK email address. Open that email, accept the invitation, then return to /admin/setup." });
}

async function claimInvitation(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Accept the invitation and sign in before completing setup." }, 401);

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user?.id || !user.email || !user.email_confirmed_at) {
    return json({ error: "Confirm the invitation email before completing administrator setup." }, 401);
  }

  const { data: state, error: readError } = await admin
    .from(bootstrapTable).select("admin_email,invite_requested_at,claimed_user_id,claimed_at")
    .eq("singleton", true).single();
  if (readError || !state || !state.invite_requested_at) {
    return json({ error: "No administrator invitation is pending." }, 403);
  }

  const existingAdmins = await listLebanonAdmins();
  const otherAdmin = existingAdmins.find((existing) => existing.id !== user.id);
  const eligible = canClaimFirstAdmin({
    email: user.email,
    allowedEmail: state.admin_email,
    emailConfirmed: Boolean(user.email_confirmed_at),
    invitationRequested: Boolean(state.invite_requested_at),
    userId: user.id,
    alreadyClaimedBy: state.claimed_user_id,
    existingAdminUserId: otherAdmin?.id ?? null,
  });
  if (!eligible) {
    return json({ error: "This invitation is not eligible for administrator activation. Check the invited email and invitation status." }, 403);
  }

  const appMetadata = {
    ...(user.app_metadata ?? {}),
    country_code: "LB",
    role: "catalog_admin",
  };
  const { error: updateUserError } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: appMetadata,
  });
  if (updateUserError) {
    console.error("First admin role assignment failed", updateUserError.message);
    return json({ error: "The administrator role could not be assigned. Please retry setup." }, 503);
  }

  const { data: claimed, error: claimError } = await admin
    .from(bootstrapTable)
    .update({ claimed_user_id: user.id, claimed_at: new Date().toISOString() })
    .eq("singleton", true)
    .is("claimed_at", null)
    .select("claimed_user_id")
    .maybeSingle();
  if (claimError) return json({ error: "The administrator role was assigned, but setup confirmation failed. Refresh and retry." }, 503);
  if (!claimed && state.claimed_user_id !== user.id) {
    return json({ error: "The first administrator invitation has already been claimed." }, 409);
  }

  return json({ message: "ZEEMARK Lebanon administrator access is now active. Refresh your session and open the operations console." });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }

  if (body.action === "invite") return await requestInvitation();
  if (body.action === "claim") return await claimInvitation(req);
  return json({ error: "Unsupported setup action" }, 400);
});
