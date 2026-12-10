-- Audited staff-only customer order status changes. No payment or supplier order is initiated here.
create table if not exists public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null check (country_code in ('LB','EG')),
  order_id uuid not null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  previous_status text not null,
  new_status text not null,
  note text not null check (length(btrim(note)) between 5 and 1000),
  created_at timestamptz not null default now(),
  foreign key (country_code, order_id) references public.orders(country_code,id) on delete restrict
);

create index if not exists order_status_events_order_created_idx
  on public.order_status_events(country_code, order_id, created_at desc);

alter table public.order_status_events enable row level security;
revoke all on public.order_status_events from public, anon, authenticated;
grant all on public.order_status_events to service_role;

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

  if p_actor_id is null or not exists(select 1 from auth.users where id=p_actor_id) then
    raise exception 'A valid staff actor is required';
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
    when 'awaiting_payment' then p_new_status in ('payment_pending','cancelled')
    when 'payment_pending' then p_new_status in ('paid','cancelled')
    when 'paid' then p_new_status in ('awaiting_supplier_confirmation','refund_required')
    when 'awaiting_supplier_confirmation' then p_new_status in ('partially_accepted','accepted','cancelled')
    when 'partially_accepted' then p_new_status in ('accepted','cancelled','refund_required')
    when 'accepted' then p_new_status in ('fulfilling','cancelled')
    when 'fulfilling' then p_new_status in ('fulfilled','refund_required')
    when 'fulfilled' then p_new_status in ('refund_required','partially_refunded')
    when 'cancelled' then p_new_status in ('refund_required','refunded')
    when 'refund_required' then p_new_status in ('partially_refunded','refunded')
    when 'partially_refunded' then p_new_status = 'refunded'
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
