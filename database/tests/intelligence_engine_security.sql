-- ZEEMARK Intelligence Engine security contract.
-- Run after 0022_intelligence_engine_data_foundation.sql against an isolated
-- ZEEMARK database. Browser roles must not read internal intelligence records.
do $$
declare
  v_table text;
  v_tables text[] := array[
    'public.master_products',
    'public.supplier_offer_snapshots',
    'public.product_demand_signals',
    'public.product_opportunity_scores',
    'public.product_decision_events',
    'public.supplier_catalogue_import_batches',
    'public.supplier_catalogue_import_rows'
  ];
begin
  foreach v_table in array v_tables loop
    if not exists (
      select 1
      from pg_class c
      where c.oid = v_table::regclass
        and c.relrowsecurity
    ) then
      raise exception 'FAIL: RLS is not enabled on %', v_table;
    end if;

    if has_table_privilege('anon', v_table, 'SELECT')
       or has_table_privilege('authenticated', v_table, 'SELECT')
       or has_table_privilege('anon', v_table, 'INSERT')
       or has_table_privilege('authenticated', v_table, 'INSERT')
       or has_table_privilege('anon', v_table, 'UPDATE')
       or has_table_privilege('authenticated', v_table, 'UPDATE')
       or has_table_privilege('anon', v_table, 'DELETE')
       or has_table_privilege('authenticated', v_table, 'DELETE') then
      raise exception 'FAIL: browser role has direct access to internal intelligence table %', v_table;
    end if;

    if not has_table_privilege('service_role', v_table, 'SELECT') then
      raise exception 'FAIL: server role cannot read intelligence table %', v_table;
    end if;
  end loop;

  if has_column_privilege('anon', 'public.products', 'master_product_id', 'SELECT')
     or has_column_privilege('authenticated', 'public.products', 'master_product_id', 'SELECT') then
    raise exception 'FAIL: browser role can read internal master-product linkage';
  end if;

  if not has_table_privilege('service_role', 'public.supplier_catalogue_import_batches', 'INSERT')
     or not has_table_privilege('service_role', 'public.supplier_catalogue_import_batches', 'UPDATE')
     or not has_table_privilege('service_role', 'public.supplier_catalogue_import_rows', 'INSERT')
     or has_table_privilege('service_role', 'public.supplier_catalogue_import_rows', 'UPDATE')
     or has_table_privilege('service_role', 'public.supplier_catalogue_import_rows', 'DELETE') then
    raise exception 'FAIL: supplier catalogue import access is not restricted';
  end if;

  if not has_table_privilege('service_role', 'public.master_products', 'INSERT')
     or not has_table_privilege('service_role', 'public.master_products', 'UPDATE')
     or has_table_privilege('service_role', 'public.master_products', 'DELETE')
     or has_table_privilege('service_role', 'public.master_products', 'TRUNCATE') then
    raise exception 'FAIL: canonical product write permissions are not restricted';
  end if;

  if not has_table_privilege('service_role', 'public.supplier_offer_snapshots', 'INSERT')
     or not has_table_privilege('service_role', 'public.product_demand_signals', 'INSERT')
     or not has_table_privilege('service_role', 'public.product_opportunity_scores', 'INSERT')
     or not has_table_privilege('service_role', 'public.product_decision_events', 'INSERT')
     or has_table_privilege('service_role', 'public.supplier_offer_snapshots', 'UPDATE')
     or has_table_privilege('service_role', 'public.supplier_offer_snapshots', 'DELETE')
     or has_table_privilege('service_role', 'public.supplier_offer_snapshots', 'TRUNCATE')
     or has_table_privilege('service_role', 'public.product_demand_signals', 'UPDATE')
     or has_table_privilege('service_role', 'public.product_demand_signals', 'DELETE')
     or has_table_privilege('service_role', 'public.product_opportunity_scores', 'UPDATE')
     or has_table_privilege('service_role', 'public.product_opportunity_scores', 'DELETE')
     or has_table_privilege('service_role', 'public.product_decision_events', 'UPDATE')
     or has_table_privilege('service_role', 'public.product_decision_events', 'DELETE') then
    raise exception 'FAIL: append-only intelligence evidence can be rewritten';
  end if;
end;
$$;
