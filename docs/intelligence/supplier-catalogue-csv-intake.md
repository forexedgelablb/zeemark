# ZEEMARK supplier catalogue CSV intake

This CSV format is the first supported bulk intake format for supplier catalogue discovery. It creates **unapproved review candidates only**.

## Required columns

| Column | Meaning | Example |
|---|---|---|
| `sku` | Supplier's own SKU or item ID | `BR-001` |
| `title` | Product title as supplied | `316L stainless steel bracelet` |
| `category` | Supplier category | `Jewelry` |
| `currency` | ISO currency code | `USD` |
| `supplier_cost` | Supplier unit price, up to 2 decimals | `4.25` |

## Optional columns

| Column | Meaning |
|---|---|
| `description` | Supplier-provided description |
| `moq` | Minimum order quantity; leave blank if unknown |
| `stock` | `in_stock`, `out_of_stock`, or blank/unknown |
| `units_sold` | Supplier-reported sales units |
| `sales_window_days` | Period covering the reported sales |
| `product_url` | Source product page |
| `image_url` | Image source URL; rights still require verification |

## Example CSV

```csv
sku,title,category,currency,supplier_cost,moq,stock,units_sold,sales_window_days,product_url,image_url
BR-001,"316L stainless steel bracelet",Jewelry,USD,4.25,1,in_stock,240,30,https://supplier.example/products/br-001,https://supplier.example/images/br-001.jpg
NK-002,"Gold-tone chain necklace",Jewelry,USD,3.10,5,unknown,80,30,https://supplier.example/products/nk-002,
```

## Intake rules

- Supplier sales are labelled **reported**, never verified merely because they appear in a supplier CSV.
- A supplier's MOQ is retained as supplied. MOQ 5 is not treated as eligible for ZEEMARK's one-piece offer requirement.
- Missing stock remains unknown; it is not assumed to be in stock.
- URLs must be HTTP or HTTPS. An invalid URL is omitted for review rather than trusted.
- Repeated category/title combinations receive a duplicate-candidate fingerprint. Rows are not automatically merged.
- Every accepted row remains `pending_review`. CSV import does not approve a supplier, verify product claims, grant image rights, clear regulatory requirements, set a selling price, or publish a listing.
- Rejected rows include their source row number and validation reason.

The next stage must attach the intake batch to a known supplier identity, store source provenance, and require staff review before any offer or demand evidence is persisted to production.
