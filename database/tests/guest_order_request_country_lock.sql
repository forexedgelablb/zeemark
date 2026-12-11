-- Regression test: the guest order RPC must enforce the country pinned to this database.
-- Run after 0004_zeemarkt_lb_database_country_lock.sql and 0018_guest_order_request_atomic_submission.sql.
-- This test is read-only: the expected country-lock rejection occurs before any insert.
do $$
begin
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
