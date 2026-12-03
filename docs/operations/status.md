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
- [x] Initial country-scoped supplier, category, product, and pricing-rule SQL migration authored
- [x] Follow-up catalog row-level security migration authored (not yet applied to a database)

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

## Catalog access controls authored

- Row-level security is enabled in the second migration for suppliers, categories, products, and price rules.
- Public catalogue reads are limited to active categories and products that are approved, confirmed in stock, and published.
- Supplier records and draft catalogue records are staff-only.
- Staff policies require trusted JWT app_metadata claims for country and role; user-editable metadata is not used for authorization.
- Staff roles currently scoped in the migration are `catalog_admin` and `supplier_manager`.
- Normal staff deletion is not provided; records should be paused or archived.
- These policies still require application against a ZEEMARK database and live role-based tests before they can be considered verified.

## Storefront and deployment status

- The ZEEMARK-LB landing page is implemented and the static production build passes CI.
- The page currently presents the marketplace concept and category previews only. It is not connected to product persistence, customer accounts, cart, checkout, or live supplier feeds.
- Render workspace access is connected, but its current service list contains no ZEEMARK deployment.
- The previous Render creation attempt was rejected because Render could not fetch the private `forexedgelablb/zeemarkt` repository through the currently connected Git provider authorization. No ZEEMARK site was created.
- Do not modify existing Render services or databases belonging to other projects.

## Database status and safety boundary

- Supabase connector access is now available.
- The connected Supabase account currently exposes one organization, `charbel oneissy`, and one project, `imperial-elite-drago-db`.
- That project belongs to Imperial Elite and is explicitly out of scope. Do not apply ZEEMARK migrations to it, alter it, or use it as a shared database.
- No ZEEMARK Supabase project or country database has been created.
- A ZEEMARK-specific Supabase organization/project choice is still required before provisioning. Check quoted cost and obtain approval before any nonzero-cost creation.
- The existing Render Free Postgres instance is assigned to another project and must not be reused. Render Free Postgres also expires after 30 days. Do not create paid infrastructure without explicit approval.

## Not yet done

- [ ] Select or create a ZEEMARK-specific Supabase organization and provision the Lebanon development database after cost review
- [ ] Apply and verify migrations 0001 and 0002 against the ZEEMARK-LB database
- [ ] Test public and staff row-level security with separate anon/authenticated roles
- [ ] Provision an independent Egypt database only when its rollout begins
- [ ] Resolve Render's GitHub provider authorization for `forexedgelablb/zeemarkt`
- [ ] Deploy the static ZEEMARK-LB storefront
- [ ] Authentication, customer accounts, and admin roles
- [ ] Product/category persistence and admin catalogue management
- [ ] Supplier integrations and supplier availability refresh
- [ ] Cart, checkout, order lifecycle, payment orchestration, and refunds
- [ ] Shipping, delivery, returns, and customer notifications
- [ ] 9Router AI integration and approval-gated support workflows
- [ ] Production hosting, domain, monitoring, and security review
- [ ] Egypt deployment

## Next implementation sequence

1. Secure a ZEEMARK-only database boundary and apply the catalog migrations.
2. Implement supplier, product, category, and product-review persistence.
3. Build the admin catalogue and supplier operations screens.
4. Add customer accounts, cart, and order lifecycle.
5. Design and validate Lebanon payment and delivery flows before connecting providers.
6. Add 9Router support automation with human approval for financial or supplier-side actions.
7. Pilot ZEEMARK-LB with verified suppliers and real operational policies.
8. Prepare ZEEMARK-EGY as a separate deployment after the Lebanon pilot is validated.
