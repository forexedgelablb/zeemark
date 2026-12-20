-- Re-check current trusted Auth app metadata at the database boundary.
-- Forward-only: preserve 0020, its audit table, transition rules and service-role ACL.
-- No payment, supplier order, or existing data changes are initiated here.
create or replace function public.record_staff_order_status(
  p_country_code text,
  p_order_id uuid,
  p_actor_id uuid,
  p_new_status text,
  p_note text
) returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_country char(2);
  v_previous text;
  v_allowed boolean := false;
begin
  if p_country_code not in ('LB','EG') then
    raise exception 'Unsupported marketplace';
  end if;
  v_country := p_country_code::char(2);

  if p_actor_id is null or not exists(
    select 1 from auth.users
    where id=p_actor_id
      and raw_app_meta_data->>'role' in ('catalog_admin','supplier_manager')
      and raw_app_meta_data->>'country_code'=p_country_code
  ) then
    raise exception 'Staff actor not allowed for this marketplace' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_note,''))) < 5 or length(btrim(p_note)) > 1000 then
    raise exception 'Enter an internal note of 5 to 1000 characters';
  end if;

  select status into v_previous
    from public.orders
    where country_code=v_country and id=p_order_id
    for update;
  if not found then raise exception 'Order not found'; end if;

  v_allowed := case v_previous
    when 'awaiting_supplier_confirmation' then p_new_status in ('partially_accepted','accepted','cancelled')
    when 'partially_accepted' then p_new_status in ('accepted','cancelled')
    when 'accepted' then p_new_status in ('fulfilling','cancelled')
    when 'fulfilling' then p_new_status = 'fulfilled'
    else false
  end;

  if not v_allowed then
    raise exception 'Order status transition is not allowed';
  end if;

  update public.orders
    set status=p_new_status, updated_at=now()
    where country_code=v_country and id=p_order_id;

  insert into public.order_status_events(
    country_code,order_id,actor_id,previous_status,new_status,note
  ) values (
    v_country,p_order_id,p_actor_id,v_previous,p_new_status,btrim(p_note)
  );

  return jsonb_build_object(
    'order_id',p_order_id,
    'country_code',v_country,
    'previous_status',v_previous,
    'new_status',p_new_status
  );
end;
$$;

revoke all on function public.record_staff_order_status(text,uuid,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.record_staff_order_status(text,uuid,uuid,text,text)
  to service_role;
