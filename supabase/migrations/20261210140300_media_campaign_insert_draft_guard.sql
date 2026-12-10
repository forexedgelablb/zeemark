-- Preserve draft-only creation while the integrated Media Agency rolls out.
drop policy if exists media_campaigns_staff_insert on public.media_campaigns;

create policy media_campaigns_staff_insert on public.media_campaigns
for insert to authenticated
with check (
  country_code = private.zeemarkt_marketplace_country()
  and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
  and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('catalog_admin', 'supplier_manager')
  and created_by = auth.uid()
  and status = 'draft'
);
