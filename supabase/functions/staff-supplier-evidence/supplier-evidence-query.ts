export interface SupplierEvidenceQuery {
  supplierId: string | null;
  limit: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseSupplierEvidenceQuery(url: URL): SupplierEvidenceQuery {
  const rawSupplierId = url.searchParams.get("supplier_id");
  if (rawSupplierId !== null && !UUID.test(rawSupplierId)) {
    throw new Error("supplier_id must be a UUID");
  }

  const rawLimit = url.searchParams.get("limit");
  let limit = 50;
  if (rawLimit !== null) {
    if (!/^\d+$/.test(rawLimit)) throw new Error("limit must be an integer");
    limit = Math.min(100, Math.max(1, Number(rawLimit)));
  }

  return { supplierId: rawSupplierId, limit };
}
