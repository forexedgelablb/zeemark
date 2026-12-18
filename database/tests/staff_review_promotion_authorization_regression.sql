-- Regression tests for public.staff_review_promotion(uuid, text).
-- A valid staff claim must pass authorization and reach the missing-resource
-- check (P0002). Missing/invalid role or wrong country must fail first (42501).
set role authenticated;

do $$
declare
  v_case record;
  v_actual_state text;
begin
  perform set_config(
    'request.jwt.claim.sub',
    '11111111-1111-4111-8111-111111111111',
    false
  );

  for v_case in
    select *
    from (values
      (
        'LB user with no app_metadata.role',
        '{"sub":"11111111-1111-4111-8111-111111111111","app_metadata":{"country_code":"LB"}}'::jsonb,
        '42501'
      ),
      (
        'catalog_admin in LB',
        '{"sub":"11111111-1111-4111-8111-111111111111","app_metadata":{"country_code":"LB","role":"catalog_admin"}}'::jsonb,
        'P0002'
      ),
      (
        'supplier_manager in LB',
        '{"sub":"11111111-1111-4111-8111-111111111111","app_metadata":{"country_code":"LB","role":"supplier_manager"}}'::jsonb,
        'P0002'
      ),
      (
        'invalid staff role in LB',
        '{"sub":"11111111-1111-4111-8111-111111111111","app_metadata":{"country_code":"LB","role":"customer"}}'::jsonb,
        '42501'
      ),
      (
        'catalog_admin with an EG country claim',
        '{"sub":"11111111-1111-4111-8111-111111111111","app_metadata":{"country_code":"EG","role":"catalog_admin"}}'::jsonb,
        '42501'
      )
    ) as cases(case_name, claims, expected_sqlstate)
  loop
    perform set_config('request.jwt.claims', v_case.claims::text, false);

    begin
      perform *
        from public.staff_review_promotion(
          '22222222-2222-4222-8222-222222222222'::uuid,
          'rejected'
        );
      raise exception
        'Expected SQLSTATE % for %, but the RPC returned',
        v_case.expected_sqlstate,
        v_case.case_name
        using errcode = 'P0001';
    exception
      when others then
        get stacked diagnostics v_actual_state = returned_sqlstate;
        if v_actual_state <> v_case.expected_sqlstate then
          raise exception
            'Case "%" expected SQLSTATE %, received %',
            v_case.case_name,
            v_case.expected_sqlstate,
            v_actual_state;
        end if;
    end;
  end loop;
end;
$$;

reset role;
