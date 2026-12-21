-- Regression test: staff RLS policies should evaluate JWT/identity helpers once per statement.
-- This is a read-only catalog test and does not mutate production data.
do $$
declare
  v_policy record;
  v_expr text;
  v_expected text[] := array[
    'media_campaign_approvals_staff_insert',
    'media_campaign_events_staff_insert',
    'media_campaigns_staff_insert',
    'promotions_staff_insert',
    'promotions_staff_select',
    'promotions_staff_update'
  ];
  v_seen text[] := '{}';
begin
  for v_policy in
    select policyname, coalesce(qual, '') || ' ' || coalesce(with_check, '') as expression
      from pg_policies
     where schemaname = 'public'
       and policyname = any(v_expected)
  loop
    v_seen := array_append(v_seen, v_policy.policyname);
    v_expr := upper(v_policy.expression);
    if position('SELECT AUTH.JWT()' in v_expr) = 0 then
      raise exception 'FAIL: policy % must wrap auth.jwt() in a scalar SELECT', v_policy.policyname;
    end if;
  end loop;

  if cardinality(v_seen) <> cardinality(v_expected) then
    raise exception 'FAIL: expected % staff policies, found %', cardinality(v_expected), cardinality(v_seen);
  end if;

  foreach v_expr in array array[
    'media_campaign_approvals_staff_insert',
    'media_campaign_events_staff_insert',
    'media_campaigns_staff_insert',
    'promotions_staff_insert'
  ]
  loop
    if not exists (
      select 1 from pg_policies
       where schemaname = 'public'
         and policyname = v_expr
         and position('SELECT AUTH.UID()' in upper(coalesce(qual, '') || ' ' || coalesce(with_check, ''))) > 0
    ) then
      raise exception 'FAIL: policy % must wrap auth.uid() in a scalar SELECT', v_expr;
    end if;
  end loop;
end;
$$;
