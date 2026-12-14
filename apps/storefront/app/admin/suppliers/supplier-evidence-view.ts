export function formatSupplierEvidenceValue(value: unknown): string {
  if (value === null || value === undefined) return "Not recorded";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);

  try {
    return JSON.stringify(value);
  } catch {
    return "Value unavailable";
  }
}

export function safeSupplierEvidenceUrl(value: string | null | undefined): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function formatSupplierEvidenceTimestamp(value: string | null | undefined): string {
  if (!value) return "Timestamp unavailable";
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? "Timestamp unavailable"
    : timestamp.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}
