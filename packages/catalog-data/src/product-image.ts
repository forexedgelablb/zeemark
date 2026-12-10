/**
 * Accept only explicit HTTPS image URLs from reviewed catalogue records.
 * This prevents insecure mixed-content requests and non-web URL schemes.
 */
export function safeProductImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (!candidate || candidate.length > 2_048) return null;

  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
