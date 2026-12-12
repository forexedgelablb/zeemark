export type SupplierCatalogueStock = "in_stock" | "out_of_stock" | "unknown";

export interface SupplierCatalogueRow {
  sourceRowNumber: number;
  supplierSku: string;
  title: string;
  category: string;
  description: string;
  currency: string;
  supplierCostMinor: number;
  minimumOrderQuantity: number | null;
  stock: SupplierCatalogueStock;
  reportedUnitsSold: number | null;
  salesWindowDays: number | null;
  sourceUrl: string | null;
  imageUrl: string | null;
  /** Candidate matching key only; never an instruction to merge products. */
  duplicateFingerprint: string;
  reviewStatus: "pending_review";
  evidenceStatus: "reported" | "observed";
}

export interface SupplierCatalogueParseResult {
  rows: SupplierCatalogueRow[];
  rejected: Array<{ rowNumber: number; reason: string }>;
}

const HEADER_ALIASES: Record<string, string[]> = {
  supplierSku: ["supplier_sku", "sku", "product_id", "item_id", "seller_sku"],
  title: ["title", "product_name", "name", "item_name"],
  category: ["category", "category_name", "product_category"],
  description: ["description", "product_description", "details"],
  currency: ["currency", "price_currency"],
  supplierCost: ["supplier_cost", "unit_price", "price", "cost", "wholesale_price"],
  minimumOrderQuantity: ["moq", "minimum_order_quantity", "min_order_qty"],
  stock: ["stock", "availability", "stock_status"],
  unitsSold: ["units_sold", "orders", "orders_count", "sales", "sold"],
  salesWindowDays: ["sales_window_days", "sales_period_days", "period_days"],
  sourceUrl: ["source_url", "product_url", "url", "link"],
  imageUrl: ["image_url", "image", "photo_url", "picture_url"],
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseCsvLine(line: string, rowNumber: number): string[] {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      cells.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error(`Row ${rowNumber}: unclosed quoted CSV field`);
  cells.push(value.trim());
  return cells;
}

function parseOptionalInteger(value: string | undefined, label: string): number | null {
  if (value === undefined || value.trim() === "") return null;
  if (!/^\d+$/.test(value.trim())) throw new Error(`${label} must be a whole number`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${label} is too large`);
  return parsed;
}

function parseMoneyMinor(value: string): number {
  const normalized = value.trim().replace(/[$€£,\s]/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("supplier_cost must be a non-negative amount with up to 2 decimals");
  }
  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("supplier_cost is too large");
  return minor;
}

function parseStock(value: string | undefined): SupplierCatalogueStock {
  const normalized = (value ?? "").trim().toLowerCase();
  if (["in_stock", "instock", "available", "yes", "true"].includes(normalized)) return "in_stock";
  if (["out_of_stock", "outofstock", "unavailable", "no", "false"].includes(normalized)) return "out_of_stock";
  return "unknown";
}

function normalizeUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function fingerprint(category: string, title: string): string {
  const normalize = (value: string) => value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return `${normalize(category)}::${normalize(title)}`;
}

/**
 * Parses a supplier-provided CSV into unapproved catalogue candidates.
 * It records supplier-reported sales as reported evidence only. It does not
 * approve suppliers, assert live stock, verify MOQ, merge duplicates, or publish.
 */
export function parseSupplierCatalogueCsv(csv: string): SupplierCatalogueParseResult {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/)
    .map((line, index) => ({ line, rowNumber: index + 1 }))
    .filter((entry) => entry.line.trim() !== "");
  if (lines.length < 2) throw new Error("CSV must include a header and at least one product row");

  const headers = parseCsvLine(lines[0].line, lines[0].rowNumber).map(normalizeHeader);
  const columnIndexes = new Map<string, number>();
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const index = headers.findIndex((header) => aliases.includes(header));
    if (index >= 0) columnIndexes.set(field, index);
  }
  for (const required of ["supplierSku", "title", "category", "currency", "supplierCost"]) {
    if (!columnIndexes.has(required)) throw new Error(`CSV is missing required column: ${required}`);
  }

  const rejected: SupplierCatalogueParseResult["rejected"] = [];
  const rows: SupplierCatalogueRow[] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const rowNumber = lines[index].rowNumber;
    try {
      const cells = parseCsvLine(lines[index].line, rowNumber);
      const get = (field: string) => {
        const column = columnIndexes.get(field);
        return column === undefined ? undefined : cells[column] ?? "";
      };
      const supplierSku = get("supplierSku")?.trim() ?? "";
      const title = get("title")?.trim() ?? "";
      const category = get("category")?.trim() ?? "";
      if (!supplierSku || !title || !category) {
        throw new Error("supplier_sku, title and category are required");
      }
      if (supplierSku.length > 180) throw new Error("supplier_sku must be 180 characters or fewer");
      if (title.length > 300) throw new Error("title must be 300 characters or fewer");
      if (category.length > 180) throw new Error("category must be 180 characters or fewer");
      if ((get("description") ?? "").length > 8000) throw new Error("description must be 8000 characters or fewer");
      const currency = (get("currency") ?? "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error("currency must be a 3-letter ISO code");

      const minimumOrderQuantity = parseOptionalInteger(get("minimumOrderQuantity"), "moq");
      if (minimumOrderQuantity !== null && minimumOrderQuantity < 1) {
        throw new Error("moq must be at least 1; use blank when unknown");
      }
      const reportedUnitsSold = parseOptionalInteger(get("unitsSold"), "units_sold");
      const salesWindowDays = parseOptionalInteger(get("salesWindowDays"), "sales_window_days");
      if ((reportedUnitsSold === null) !== (salesWindowDays === null)) {
        throw new Error("units_sold and sales_window_days must be supplied together");
      }
      if (salesWindowDays !== null && salesWindowDays < 1) {
        throw new Error("sales_window_days must be greater than zero");
      }

      rows.push({
        sourceRowNumber: rowNumber,
        supplierSku,
        title,
        category,
        description: get("description") ?? "",
        currency,
        supplierCostMinor: parseMoneyMinor(get("supplierCost") ?? ""),
        minimumOrderQuantity,
        stock: parseStock(get("stock")),
        reportedUnitsSold,
        salesWindowDays,
        sourceUrl: normalizeUrl(get("sourceUrl")),
        imageUrl: normalizeUrl(get("imageUrl")),
        duplicateFingerprint: fingerprint(category, title),
        reviewStatus: "pending_review",
        evidenceStatus: reportedUnitsSold === null ? "observed" : "reported",
      });
    } catch (error) {
      rejected.push({
        rowNumber,
        reason: error instanceof Error ? error.message : "Invalid supplier catalogue row",
      });
    }
  }
  return { rows, rejected };
}
