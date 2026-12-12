# Google Keyword Planner CSV import

The staff-only `staff-google-demand-csv-import` Edge Function imports historical Google Keyword Planner search-volume evidence when the Google Ads API connection is not configured.

## Export the evidence

1. Open Google Ads and go to **Tools → Planning → Keyword Planner**.
2. Choose **Discover new keywords** and enter the ZEEMARK seed terms for one language only.
3. Set the location to the country being researched (Lebanon for the current launch).
4. Set the language explicitly to Arabic, English, or French. Run and export each language separately.
5. Keep the Search Network setting on Google Search and record the date range shown in Keyword Planner.
6. Download the keyword ideas CSV. Do not mix forecasts with historical search metrics.

Google documents Keyword Planner as a source of keyword ideas and estimated search volume. Its historical average depends on the selected date range, location, and Search Network. These values are estimates of searches, not purchases or proof of product demand.

## Import rules

- The staff JWT determines the country. The request cannot override it.
- Staff must explicitly provide the language, geo-target resource, and reporting start/end dates.
- The CSV must contain `Keyword` and `Avg. monthly searches` columns.
- Only exact non-negative integer values are imported. Blank cells and rounded ranges such as `1K–10K` are rejected, not converted into guessed numbers.
- Imports are limited to 1 MB and 1,000 data rows. Repeated keywords for the same country, language, geo target, and reporting period are skipped.
- Imported rows are marked `estimated`, use the Google Search network, and remain unlinked to master products until reviewed. They are decision-support evidence only.
- Arabic, English, and French rows remain separate. Do not add their volumes together.

## Staff function request

Invoke `staff-google-demand-csv-import` with a valid staff session and JSON body:

```json
{
  "csv": "<the complete UTF-8 CSV text>",
  "file_name": "Keyword ideas - Lebanon - Arabic.csv",
  "language_code": "ar",
  "geo_target_resource": "geoTargetConstants/<verified-lebanon-target-id>",
  "metric_window_start": "2025-12-01",
  "metric_window_end": "2026-11-30",
  "category_key": "cosmetics"
}
```

The geo target and date window must match the settings used for the export. The example dates and target placeholder are illustrative; never submit them without checking the actual report. Keep the function JWT-protected and never put service-role credentials in a browser or client request.
