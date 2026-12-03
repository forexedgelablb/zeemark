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
- [x] CI run #25 passed all steps on commit `e9bfe77` (December 3, 2026)
- [x] Next.js 16.4.6 storefront application scaffold
- [x] Responsive ZEEMARK Lebanon landing page
- [x] Static export configuration for the storefront
- [x] Catalog-domain workspace package
- [x] Supplier product onboarding and review-state validation
- [x] Publishing gate: a product must be approved and confirmed in stock
- [x] Retail price calculation for landed cost, markup, platform fee, and projected net profit
- [x] Catalog database migrations 0001-0005 committed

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

## Catalog access controls

- Row-level security is enabled for suppliers, categories, products, and product price rules.
- Public catalogue reads are limited to active categories and products that are approved, confirmed in stock, and published.
- Supplier records and draft catalogue records are staff-only.
- Staff policies require trusted JWT app_metadata claims for country and role; user-editable metadata is not used for authorization.
- Staff roles currently scoped are `catalog_admin` and `supplier_manager`.
- The Lebanon database is pinned to country code `LB` by a private-schema security-definer function and singleton marketplace setting.
- This prevents Egypt country records from being read or written through the Lebanon database policies.
- Normal staff deletion is not provided; records should be paused or archived.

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
- Verified tables: suppliers, categories, products, product_price_rules, and marketplace_settings.
- RLS is enabled on all five tables.
- Marketplace country setting verified as `LB`.
- All five tables currently contain zero catalogue records; marketplace_settings contains the single LB setting row.
- Supabase security, performance, and health checks returned no warning-level findings after the country-lock function was moved into the private schema.
- This is a development database, not a production-ready customer/order/payment database.

## Storefront and deployment status

- The ZEEMARK-LB landing page is implemented and the static production build passed CI run #25.
- The page currently presents the marketplace concept and category previews only. It is not connected to product persistence, customer accounts, cart, checkout, or live supplier feeds.
- Render workspace access is connected, but its current service list contains no ZEEMARK deployment.
- The previous Render creation attempt was rejected because Render could not fetch the private `forexedgelablb/zeemarkt` repository through the currently connected Git provider authorization. No ZEEMARK site was created.
- Do not modify existing Render services or databases belonging to other projects.

## Not yet done

- [ ] Test public and staff row-level security with anon/authenticated test sessions and trusted LB staff claims
- [ ] Implement database-backed product/category/supplier APIs and admin catalogue management
- [ ] Seed reviewed LB categories and verified supplier/product records
- [ ] Resolve Render's GitHub provider authorization for `forexedgelablb/zeemarkt`
- [ ] Deploy the static ZEEMARK-LB storefront
- [ ] Authentication, customer accounts, and admin roles
- [ ] Supplier integrations and supplier availability refresh
- [ ] Cart, checkout, order lifecycle, payment orchestration, and refunds
- [ ] Shipping, delivery, returns, and customer notifications
- [ ] 9Router support automation with human approval for financial or supplier-side actions
- [ ] Production hosting, domain, monitoring, and security review
- [ ] Provision a separate Egypt database and deployment only when the Egypt rollout begins

## Next implementation sequence

1. Connect the storefront and admin application to the ZEEMARK-LB database using least-privilege keys.
2. Implement supplier, product, category, and product-review persistence and test row-level security.
3. Build the admin catalogue and supplier operations screens.
4. Populate a small pilot catalogue with verified suppliers and confirmed stock.
5. Resolve Render GitHub access and deploy the static storefront.
6. Design and validate Lebanon payment and delivery flows before connecting providers.
7. Add 9Router support automation with human approval for financial or supplier-side actions.
8. Pilot ZEEMARK-LB before preparing ZEEMARK-EGY as an independent deployment.
