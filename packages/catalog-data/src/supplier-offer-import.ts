export type SupplierOfferRow = Record<string, string>;

export type SupplierOfferPreview = {
  rowNumber: number;
  supplier: string;
  title: string;
  sku: string;
  variant: string;
  currency: string;
  supplierUnitCost: number | null;
  landedCostEstimate: number | null;
  status: "candidate" | "needs_clarification" | "blocked";
  issues: string[];
  duplicateOf: number | null;
};

const requiredHeaders = [
  "country_code", "supplier_name", "supplier_reference", "source_type",
  "source_url", "captured_at_utc", "evidence_reference", "product_title",
  "supplier_sku", "variant", "currency", "supplier_unit_cost",
  "minimum_order_quantity", "one_piece_confirmed", "stock_status",
  "stock_checked_at_utc", "ships_to_lebanon", "image_rights_status",
  "compliance_status",
] as const;

const costFields = [
  "supplier_unit_cost", "international_freight", "customs_duties",
  "packaging_cost", "handling_cost", "local_delivery_cost",
  "payment_fee", "returns_reserve",
] as const;

function parseCsvRecords(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function normalize(value: string | undefined): string {
  return (value ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function parseAmount(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const amount = Number(value.trim());
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function isTrue(value: string | undefined): boolean {
  return ["true", "yes", "1", "confirmed"].includes(normalize(value));
}

export function parseSupplierOfferCsv(input: string, expectedCountry: "LB" | "EG"): SupplierOfferPreview[] {
  if (!input.trim()) throw new Error("The CSV file is empty.");
  const records = parseCsvRecords(input.replace(/^\uFEFF/, ""));
  if (records.length < 2) throw new Error("The CSV must contain a header and at least one offer row.");

  const headers = records[0].map((header) => header.trim());
  if (new Set(headers).size !== headers.length) throw new Error("CSV contains duplicate column names.");
  const missingHeaders = requiredHeaders.filter((header) => !headers.includes(header));
  if (missingHeaders.length) throw new Error(`Missing required columns: ${missingHeaders.join(", ")}.`);

  const seen = new Map<string, number>();
  return records.slice(1).map((values, index) => {
    if (values.length !== headers.length) {
      return {
        rowNumber: index + 2, supplier: "", title: "", sku: "", variant: "",
        currency: "", supplierUnitCost: null, landedCostEstimate: null,
        status: "needs_clarification", issues: ["Column count does not match the CSV header."],
        duplicateOf: null,
      };
    }
    const row: SupplierOfferRow = Object.fromEntries(headers.map((header, column) => [header, values[column].trim()]));
    const issues: string[] = [];
    const supplier = row.supplier_name ?? "";
    const title = row.product_title ?? "";
    const sku = row.supplier_sku ?? "";
    const variant = row.variant ?? "";
    const currency = row.currency ?? "";
    const unitCost = parseAmount(row.supplier_unit_cost);

    if (row.country_code !== expectedCountry) issues.push(`Country mismatch: expected ${expectedCountry}.`);
    for (const field of ["supplier_name", "supplier_reference", "source_type", "source_url", "captured_at_utc", "evidence_reference", "product_title", "variant", "currency"]) {
      if (!row[field]?.trim()) issues.push(`Missing ${field.replaceAll("_", " ")}.`);
    }
    if (!/^https?:\/\//i.test(row.source_url ?? "")) issues.push("Source URL must be an HTTP(S) URL.");
    if (!row.captured_at_utc || !Number.isFinite(Date.parse(row.captured_at_utc))) issues.push("Capture timestamp is missing or invalid.");
    if (!/^[A-Z]{3}$/.test(currency)) issues.push("Currency must be a three-letter uppercase ISO code.");
    if (unitCost === null || unitCost <= 0) issues.push("Supplier unit cost must be a positive number.");
    const moq = Number(row.minimum_order_quantity);
    if (!Number.isInteger(moq) || moq < 1) issues.push("Minimum order quantity must be a positive whole number.");
    if (moq !== 1 || !isTrue(row.one_piece_confirmed)) issues.push("One-piece acceptance is not confirmed (MOQ 1 plus explicit confirmation required).");
    if (normalize(row.stock_status) !== "in_stock" || !row.stock_checked_at_utc || !Number.isFinite(Date.parse(row.stock_checked_at_utc))) {
      issues.push("Current stock evidence is missing or not confirmed in stock.");
    }
    if (!isTrue(row.ships_to_lebanon) && expectedCountry === "LB") issues.push("Shipping to Lebanon is not confirmed.");
    if (!isTrue(row.ships_to_lebanon) && expectedCountry === "EG") issues.push("Shipping to Egypt is not confirmed.");
    if (normalize(row.image_rights_status) !== "approved" && normalize(row.image_rights_status) !== "verified") issues.push("Commercial image rights are not verified.");
    if (["blocked", "not_applicable", "unknown", ""].includes(normalize(row.compliance_status))) issues.push("Category compliance remains unverified or blocked.");

    const amounts = costFields.map((field) => parseAmount(row[field]));
    const landedCostEstimate = amounts.every((amount) => amount !== null)
      ? (amounts as number[]).reduce((total, amount) => total + amount, 0)
      : null;

    const identity = sku && normalize(supplier)
      ? `sku:${normalize(supplier)}:${normalize(sku)}:${normalize(variant)}`
      : `title:${normalize(title)}:${normalize(variant)}`;
    const duplicateOf = seen.get(identity) ?? null;
    if (duplicateOf !== null) issues.push(`Possible duplicate of CSV row ${duplicateOf}.`);
    else if (identity !== "title::") seen.set(identity, index + 2);

    const hardBlock = issues.some((issue) =>
      issue.startsWith("Country mismatch") ||
      issue.startsWith("One-piece") ||
      issue.startsWith("Current stock") ||
      issue.startsWith("Shipping to") ||
      issue.startsWith("Commercial image") ||
      issue.startsWith("Category compliance"),
    );
    const status = hardBlock ? "blocked" : issues.length ? "needs_clarification" : "candidate";
    return { rowNumber: index + 2, supplier, title, sku, variant, currency, supplierUnitCost: unitCost, landedCostEstimate, status, issues, duplicateOf };
  });
}

export function summarizeSupplierOfferPreview(rows: SupplierOfferPreview[]) {
  return {
    total: rows.length,
    candidates: rows.filter((row) => row.status === "candidate").length,
    needsClarification: rows.filter((row) => row.status === "needs_clarification").length,
    blocked: rows.filter((row) => row.status === "blocked").length,
    duplicates: rows.filter((row) => row.duplicateOf !== null).length,
  };
}
