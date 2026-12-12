-- Optimize staff RLS policies by evaluating JWT and identity helpers once per statement.
-- Authorization predicates and country isolation remain unchanged.
alter policy media_campaign_approvals_staff_insert
  on public.media_campaign_approvals
  with check (
    country_code = (select private.zeemarkt_marketplace_country())
    and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
    and reviewer_id = (select auth.uid())
  );

alter policy media_campaign_events_staff_insert
  on public.media_campaign_events
  with check (
    country_code = (select private.zeemarkt_marketplace_country())
    and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
    and actor_id = (select auth.uid())
  );

alter policy media_campaigns_staff_insert
  on public.media_campaigns
  with check (
    country_code = (select private.zeemarkt_marketplace_country())
    and country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
    and created_by = (select auth.uid())
    and status = 'draft'
  );

alter policy promotions_staff_insert
  on public.promotions
  with check (
    country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
    and status = 'pending_review'
    and created_by = (select auth.uid())
  );

alter policy promotions_staff_select
  on public.promotions
  using (
    country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
  );

alter policy promotions_staff_update
  on public.promotions
  using (
    country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
  )
  with check (
    country_code::text = ((select auth.jwt()) -> 'app_metadata' ->> 'country_code')
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = any (array['catalog_admin', 'supplier_manager'])
  );
