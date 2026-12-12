# ZEEMARK supplier catalogue CSV template

Use [supplier-catalogue-template.csv](./supplier-catalogue-template.csv) when preparing a supplier catalogue for the ZEEMARK staff intake queue.

## Required columns

| Column | Meaning | Example format |
|---|---|---|
| `supplier_sku` | Supplier's own SKU or product identifier | `SKU-001` |
| `title` | Supplier's product title | `Stainless steel water bottle` |
| `category` | Supplier category; ZEEMARK staff may normalize it later | `Home & kitchen` |
| `currency` | Three-letter ISO currency code | `USD`, `EUR`, `LBP` |
| `supplier_cost` | Unit supplier price in that currency, major units, up to 2 decimals | `4.50` |

## Optional columns

- `description`: supplier-provided product details.
- `moq`: minimum order quantity. Enter `1` only when the supplier explicitly confirms one-piece ordering. Leave blank when unknown.
- `stock`: `in_stock`, `out_of_stock`, or blank/unknown. This is supplier-reported and is not independently verified by import.
- `units_sold` and `sales_window_days`: include both or leave both blank. These are supplier-reported figures, not Lebanese demand.
- `source_url`: direct product listing URL.
- `image_url`: direct image URL, if the supplier permits ZEEMARK to use it. A URL does not grant image rights.

## Intake rules

- Save as UTF-8 CSV. Keep one product per row and quote fields containing commas.
- Maximum upload: 1 MB and 1,000 product rows.
- Costs are parsed as major currency units and stored internally in minor units. Do not pre-convert or multiply by 100.
- Use the supplier's actual currency. Do not convert prices to USD unless the supplier quote is in USD.
- Do not guess stock, MOQ, shipping, delivery time, returns, image rights, or sales. Leave unknown optional values blank.
- The intake parser accepts common aliases such as `sku`, `product_name`, `price`, `wholesale_price`, `minimum_order_quantity`, and `product_url`.
- Imported rows enter a staff-only pending-review queue. Import does not approve the supplier, verify the offer, create a live product, set a retail price, or publish anything.
- Supplier sales are stored as reported evidence only. They must never be presented as independent Lebanon demand.
- Every offer still needs separate qualification: MOQ 1, Lebanon shipping, stock, landed cost, supplier reliability, returns, delivery SLA, and image usage rights.

## Suggested workflow

1. Select the supplier record in ZEEMARK Staff Intelligence.
2. Upload the completed CSV.
3. Inspect accepted and rejected rows and resolve source-data errors.
4. Review duplicates and open each source URL.
5. Verify the commercial and fulfilment conditions before any offer is considered for a product decision.

This template is a data-transfer format, not a supplier agreement or approval.
