# ZEEMARK-LB staff account provisioning

## Current state

The Lebanon storefront has a staff-only sign-in page and a protected `staff-product-costs` Edge Function. The function requires a valid Supabase user session and trusted JWT `app_metadata` claims:

- `country_code: "LB"`
- `role: "catalog_admin"` or `"supplier_manager"`

It intentionally ignores user-editable `user_metadata` for authorization. Public customer registration is not provided on the staff console.

## First staff account — controlled bootstrap

The first staff identity must be selected by the company owners. Do not guess or create an account for an unconfirmed email.

1. The authorized M.E.M. SARL representative selects the work email for the first ZEEMARK-LB administrator.
2. An authorized project administrator invites/creates that user in Supabase Authentication. The user completes the invitation and sets their own password.
3. A trusted Supabase project administrator assigns the claims in **Auth app metadata**, not user metadata:
   - `role = catalog_admin`
   - `country_code = LB`
4. The user signs in at `https://zeemark-lb.onrender.com/admin`.
5. Test the same account against `/admin/suppliers`, `/admin/products` and `/admin/review`, including the staff Edge Function and database RPCs.
6. Test a normal authenticated user with no staff app_metadata and confirm that staff endpoints deny access.
7. Record the authorized role, country, approval owner and provisioning date in the internal access register. Do not store passwords or access tokens.

## Trusted metadata update

Prefer Supabase Auth Admin API or the authenticated Supabase dashboard's supported app-metadata controls. If the project administrator uses the SQL Editor as a controlled bootstrap, first confirm the exact invited email and that it identifies exactly one Auth user. Then merge only the two approved claims into `auth.users.raw_app_meta_data`, preserving existing app metadata:

```sql
update auth.users
set raw_app_meta_data =
  coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('role', 'catalog_admin', 'country_code', 'LB')
where lower(email) = lower('CONFIRMED_WORK_EMAIL')
returning id, email, raw_app_meta_data;
```

The administrator must inspect the returned row and verify exactly one account was updated. Do not use `raw_user_meta_data` for staff authorization. Do not run this statement with a guessed email, and do not expose a service-role key in the browser or in GitHub.

## Access control and operational policy

- Start with one Lebanon `catalog_admin`; grant `supplier_manager` only when a separate supplier-operations user is actually needed.
- Never grant Egypt claims to a Lebanon operator.
- Require MFA where available and use a unique work email.
- Remove/revoke access promptly when a person's role ends.
- Re-test authorization after any role, country or RLS change.
- Supplier approval, product publication, customer refunds, supplier payments and other financial actions remain separate auditable operations with human approval.

## Current blocker

No first trusted Lebanon staff account has been provisioned. The only missing identity input is the owner-approved work email for the initial administrator; do not request passwords or one-time codes in chat.
