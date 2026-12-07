# ZEEMARK-LB staff account provisioning

## Current state

The Lebanon storefront has a staff-only sign-in page and a protected `staff-product-costs` Edge Function. The function requires a valid Supabase user session and trusted JWT `app_metadata` claims:

- `country_code: "LB"`
- `role: "catalog_admin"` or `"supplier_manager"`

It intentionally ignores user-editable `user_metadata` for authorization. Public customer registration is not provided on the staff console.

## First staff account — controlled bootstrap

The founder has identified proposed primary and secondary Lebanon administrator work emails. The addresses are intentionally not recorded in this public repository. The authorized M.E.M. SARL representative must confirm the appointments and access scope before provisioning.

1. Confirm the proposed primary administrator with the authorized M.E.M. SARL representative.
2. Restore dashboard access to the existing Supabase project in the **charbel oneissy** organization. The connected database tools can access the project, but the currently signed-in dashboard identity reports that it does not have access to the project. An organization owner must grant the appropriate organization/project membership, or the administrator must sign in with an identity that already has access.
3. An authorized project administrator invites/creates the confirmed user in Supabase Authentication. The user completes the invitation and sets their own password.
4. A trusted Supabase project administrator assigns the claims in **Auth app metadata**, not user metadata:
   - `role = catalog_admin`
   - `country_code = LB`
5. The user signs in at `https://zeemark-lb.onrender.com/admin`.
6. Test the same account against `/admin/suppliers`, `/admin/products` and `/admin/review`, including the staff Edge Function and database RPCs.
7. Test a normal authenticated user with no staff app_metadata and confirm that staff endpoints deny access.
8. After the primary account is verified, confirm whether the secondary administrator should receive the same `catalog_admin` role. Record the authorized role, country, approval owner and provisioning date in the internal access register. Do not store passwords or access tokens.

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

The proposed administrator emails have been identified, but no Auth users have been created or invited; the project was verified to contain zero Auth users on 8 December 2026. Provisioning is blocked by dashboard organization/project access: the browser session currently in use cannot access the existing project under the **charbel oneissy** organization, even though the connected Supabase database tools can access it. The organization owner/project administrator must resolve that membership/access mismatch. No password or one-time code is needed in chat.
