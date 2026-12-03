# ZEEMARKT Project Status

Last updated: 2026-12-03

## Confirmed decisions

- [x] Main repository: `forexedgelablb/zeemarkt`
- [x] One shared software platform
- [x] Two independent country marketplaces: ZEEMARK-LB and ZEEMARK-EGY
- [x] Lebanon is the first implementation target
- [x] Egypt is a later rollout
- [x] No physical inventory ownership in the initial business model
- [x] Human approval required for sensitive financial actions
- [x] No paid infrastructure or financial commitments without explicit approval
- [x] ZEEMARK uses the existing Supabase organization `charbel oneissy`, with a separate ZEEMARK project
- [x] Imperial Elite Supabase project and all Imperial Elite resources are strictly out of scope

## Verified repository foundation

- [x] Root project manifest, pnpm workspace, and Turborepo pipeline
- [x] Separate Lebanon and Egypt country configuration files
- [x] Country configuration contract and validation tests
- [x] GitHub Actions CI for typecheck, tests, and application builds
- [x] CI runs #28-#33 passed the catalog security and database status changes
- [x] CI run #43 passed typecheck, tests, and application build for the catalog data layer and storefront catalogue page
- [x] CI run #50 passed typecheck, tests, and application build after currency-aware price formatting was added
- [x] Next.js storefront scaffold and responsive ZEEMARK Lebanon landing page
- [x] Static export configuration for the storefront
- [x] Catalog-domain workspace package with product onboarding validation and pricing calculations
- [x] Supplier product onboarding defaults to pending review
- [x] Product publication requires approval and confirmed in-stock availability
- [x] Supabase catalog data-access package with safe public reads and staff-gated supplier/product submission and review functions
- [x] Lebanon catalogue page wired to the public Supabase data-access layer; it shows an empty-state until reviewed products are published
- [x] Currency display uses ISO currency fraction digits, including zero-decimal LBP and two-decimal USD/EGP; bigint string values are handled safely

## Country configuration behavior

- Lebanon supports USD and LBP; USD is a provisional default only.
- Egypt supports EGP.
- Country identity, marketplace identity, supported currencies, default currency, and locale are validated.
- Production databases, credentials, payment accounts, and customer records must remain country-separated.

## Catalog and pricing behavior

- Supplier cost and delivery cost are represented as integer minor currency units.
- Markup is applied to landed cost.
- Platform fee is grossed up in the customer price estimate.
- Tax, FX, discounts, returns, and provider-specific payment charges are not yet included.
- Imported products must pass review before publication; availability must be confirmed as in stock.

## Supabase database status

- Supabase project created in the existing organization `charbel oneissy`:
  - Project: `zeemarkt-lb-dev`
  - Project ref: `oyplifwgdduxzlqzharj`
  - Region: `eu-central-1`
  - Status: `ACTIVE_HEALTHY`
- This is a separate project from `imperial-elite-drago-db`. No ZEEMARK migration or operation was run against the Imperial Elite project.
- Applied and recorded migrations:
  1. `catalog_foundation`
  2. `catalog_row_level_security`
  3. `catalog_rls_policy_optimization`
  4. `zeemarkt_lb_database_country_lock`
  5. `move_country_lock_function_private`
  6. `public_catalog_column_permissions`
- Verified tables: suppliers, categories, products, product_price_rules, and marketplace_settings.
- RLS is enabled on all five tables. The database is pinned to country code `LB`.
- Public privilege checks confirmed:
  - anonymous users can read public product titles and customer retail prices
  - anonymous users cannot read supplier costs, markup basis points, or supplier records
  - authenticated users also cannot read supplier cost columns through the catalogue API
  - supplier records remain accessible only through authenticated sessions that pass staff RLS policies
- Supabase security, performance, and health checks returned no warning-level findings after the public column permissions migration.
- Six active Lebanon top-level categories have been seeded: Fashion, Jewelry & Bijouterie, Beauty & Personal Care, Home & Living, Accessories, and Tech & Gadgets.
- Supplier and product tables remain empty until supplier verification and product review begin; marketplace_settings contains the single LB setting row.
- An anon-role database check confirmed that the six active categories are publicly readable and no products are currently visible.
- This is a development database, not a production-ready customer/order/payment database.

## Storefront and deployment status

- The ZEEMARK-LB landing page and a database-backed catalogue page are implemented.
- The catalogue page uses only the Supabase anon key and customer-safe data-access methods. The service-role key is never used in browser code.
- The live catalogue page requires the public Supabase URL and anon key to be configured in the Lebanon deployment. These values have not yet been added to a hosting environment.
- Product catalogue, customer accounts, cart, checkout, orders, and live supplier feeds are not yet implemented end-to-end.
- Render workspace access is connected, but its current service list contains no ZEEMARK deployment.
- The previous Render creation attempt was rejected because Render could not fetch the private `forexedgelablb/zeemarkt` repository through the currently connected Git provider authorization. No ZEEMARK site was created.
- Do not modify existing Render services or databases belonging to other projects.

## Not yet done

- [ ] Create and configure the ZEEMARK staff authentication flow and assign trusted LB staff app_metadata claims
- [ ] Build the supplier and catalogue admin screens on top of the staff-gated data layer
- [ ] Run anon and authenticated RLS tests using real test sessions and trusted LB staff claims
- [ ] Seed reviewed LB categories and verified supplier/product records
- [ ] Configure public Supabase URL and anon key in the Lebanon hosting environment
- [ ] Resolve Render GitHub authorization for `forexedgelablb/zeemarkt` and deploy the storefront
- [ ] Supplier integrations and supplier availability refresh
- [ ] Customer accounts, cart, checkout, order lifecycle, payment orchestration, and refunds
- [ ] Shipping, delivery, returns, and customer notifications
- [ ] 9Router support automation with human approval for financial or supplier-side actions
- [ ] Production hosting, domain, monitoring, backup, and security review
- [ ] Provision an independent Egypt database and deployment only when the Egypt rollout begins

## Next implementation sequence

1. Build staff authentication and role provisioning without exposing service-role credentials.
2. Build the supplier, category, product intake, and product-review admin screens.
3. Test staff and public access boundaries using real sessions against the LB database.
4. Seed the first approved categories and verified supplier records.
5. Configure the Lebanon public database settings and deploy the static storefront.
6. Design and validate Lebanon payment and delivery flows before connecting providers.
7. Add 9Router support automation with human approval for financial or supplier-side actions.
8. Pilot ZEEMARK-LB before preparing ZEEMARK-EGY as an independent deployment.
