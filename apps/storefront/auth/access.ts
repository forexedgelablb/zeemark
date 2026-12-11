export type MarketplaceCountry = "LB" | "EG";

type StaffClaims = {
  sub?: unknown;
  app_metadata?: {
    role?: unknown;
    country_code?: unknown;
  } | null;
};

/**
 * Authorization is based only on Supabase-managed app_metadata.
 * user_metadata is editable by the user and must never grant staff access.
 */
export function hasCountryStaffAccess(
  claims: unknown,
  countryCode: MarketplaceCountry,
): boolean {
  if (!claims || typeof claims !== "object") return false;

  const candidate = claims as StaffClaims;
  const role = candidate.app_metadata?.role;
  const assignedCountry = candidate.app_metadata?.country_code;

  return (
    typeof candidate.sub === "string" &&
    candidate.sub.length > 0 &&
    (role === "catalog_admin" || role === "supplier_manager") &&
    assignedCountry === countryCode
  );
}
