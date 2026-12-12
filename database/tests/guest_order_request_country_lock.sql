-- Regression test: the guest order RPC must enforce the country pinned to this database.
-- Run after 0004_zeemarkt_lb_database_country_lock.sql and 0022_guest_order_request_country_lock.sql.
-- This test is read-only: the expected country-lock rejection occurs before any insert.
do $$
declare
  v_definition text := pg_get_functiondef(
    'public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb)'::regprocedure
  );
begin
  if position('private.zeemarkt_marketplace_country()' in v_definition) = 0 then
    raise exception 'FAIL: guest order RPC must call the private country-lock helper';
  end if;
  if position('pg_advisory_xact_lock' in v_definition) = 0 then
    raise exception 'FAIL: guest order RPC must retain idempotency concurrency protection';
  end if;
  if position('v_snapshots' in v_definition) = 0 then
    raise exception 'FAIL: guest order RPC must retain transaction-consistent item snapshots';
  end if;

  begin
    perform public.create_guest_order_request(
      'EG',
      'Test Customer',
      'test@example.com',
      '+961000000',
      '{"line1":"Test Street","city":"Beirut"}'::jsonb,
      'country-lock-test-0001',
      '[]'::jsonb
    );
    raise exception 'FAIL: the Lebanon database accepted an Egypt order request';
  exception when others then
    if sqlerrm not like '%Marketplace country does not match this database%' then
      raise;
    end if;
  end;
end;
$$;
