-- Forward-only guest-order idempotency correction after 0024.
-- Preserve the country-bound advisory lock, grants, price snapshots and exact replay.
-- Reject reuse of an existing key for a different normalized caller payload.
create or replace function public.create_guest_order_request(
  p_country_code text, p_customer_name text, p_customer_email text, p_customer_phone text,
  p_shipping_address jsonb, p_idempotency_key text, p_lines jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_country char(2);
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_email text := lower(btrim(coalesce(p_customer_email, '')));
  v_phone text := btrim(coalesce(p_customer_phone, ''));
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_line jsonb;
  v_product_id uuid;
  v_quantity integer;
  v_product record;
  v_currency char(3);
  v_subtotal bigint := 0;
  v_order_id uuid;
  v_reference text;
  v_existing jsonb;
  v_replay_lines jsonb;
  v_stored_lines jsonb;
  v_snapshots jsonb := '[]'::jsonb;
  v_line_total numeric;
begin
  if p_country_code not in ('LB','EG') then raise exception 'Unsupported marketplace'; end if;
  v_country := p_country_code::char(2);
  if v_country is distinct from private.zeemarkt_marketplace_country() then
    raise exception 'Marketplace country does not match this database';
  end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'Enter your full name'; end if;
  if length(v_email) > 254 or v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Enter a valid email address'; end if;
  if length(v_phone) < 6 or length(v_phone) > 40 then raise exception 'Enter a valid phone number'; end if;
  if jsonb_typeof(p_shipping_address) <> 'object'
     or length(btrim(coalesce(p_shipping_address->>'line1',''))) < 3
     or length(btrim(coalesce(p_shipping_address->>'city',''))) < 2 then
    raise exception 'Enter a delivery street and city';
  end if;
  if v_key !~ '^[A-Za-z0-9-]{16,80}$' then raise exception 'Invalid request key'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 20 then
    raise exception 'Your cart must contain between 1 and 20 products';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_country::text || ':' || v_key, 0));
  select jsonb_build_object('id',id,'order_reference',order_reference,'status',status,
    'currency',currency,'subtotal_minor',subtotal_minor,'total_minor',total_minor)
    into v_existing
    from public.orders where country_code=v_country and idempotency_key=v_key;
  if v_existing is not null then
    -- Compare the normalized cart as a sorted multiset, not against current
    -- prices/stock. Duplicates, quantities and product identity remain significant.
    begin
      select jsonb_agg(
        jsonb_build_object('productId',(item->>'productId')::uuid,'quantity',(item->>'quantity')::integer)
        order by (item->>'productId')::uuid,(item->>'quantity')::integer
      ) into v_replay_lines
      from jsonb_array_elements(p_lines) as lines(item);
    exception when invalid_text_representation or numeric_value_out_of_range then
      raise exception using errcode = '22023',
        message = 'Request key already used for a different order request';
    end;
    select jsonb_agg(
      jsonb_build_object('productId',product_id,'quantity',quantity)
      order by product_id,quantity
    ) into v_stored_lines
    from public.order_items
    where country_code=v_country and order_id=(v_existing->>'id')::uuid;
    if not exists (
      select 1 from public.orders
      where id=(v_existing->>'id')::uuid and country_code=v_country
        and customer_name=v_name and customer_email=v_email and customer_phone=v_phone
        and shipping_address=p_shipping_address
    ) or v_replay_lines is null or v_stored_lines is null
       or v_replay_lines is distinct from v_stored_lines then
      raise exception using errcode = '22023',
        message = 'Request key already used for a different order request';
    end if;
    return v_existing;
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    begin
      v_product_id := (v_line->>'productId')::uuid;
      v_quantity := (v_line->>'quantity')::integer;
    exception when others then raise exception 'Invalid product selection'; end;
    if v_quantity < 1 or v_quantity > 10 then raise exception 'Product quantity must be between 1 and 10'; end if;
    if exists(select 1 from jsonb_array_elements(v_snapshots) x(value) where x.value->>'product_id'=v_product_id::text) then
      raise exception 'Your cart contains a duplicate product';
    end if;
    select p.id,p.title,p.currency,p.supplier_id,p.supplier_cost_minor,p.delivery_cost_minor,
           pr.customer_price_minor
      into v_product
      from public.products p
      join public.suppliers s on s.id=p.supplier_id and s.country_code=p.country_code
      join lateral (
        select customer_price_minor,currency from public.product_price_rules
        where country_code=p.country_code and product_id=p.id and effective_from <= now()
        order by effective_from desc, created_at desc limit 1
      ) pr on pr.currency=p.currency
      where p.id=v_product_id and p.country_code=v_country
        and p.review_status='approved' and p.availability='in_stock'
        and p.published_at is not null and s.status='approved'
      for share of p,s;
    if not found then raise exception 'One or more products are no longer available'; end if;
    if v_product.supplier_cost_minor <= 0 or v_product.customer_price_minor <= 0 then
      raise exception 'A product price needs review before ordering';
    end if;
    if v_currency is null then v_currency := v_product.currency;
    elsif v_currency <> v_product.currency then raise exception 'Please place separate requests for different currencies'; end if;
    v_line_total := v_product.customer_price_minor::numeric * v_quantity;
    if v_line_total <= 0 or v_subtotal::numeric + v_line_total > 9000000000000000 then
      raise exception 'Order total is too large';
    end if;
    v_subtotal := v_subtotal + v_line_total::bigint;
    v_snapshots := v_snapshots || jsonb_build_array(jsonb_build_object(
      'product_id',v_product.id,'supplier_id',v_product.supplier_id,'title',v_product.title,
      'quantity',v_quantity,'currency',v_product.currency,'supplier_cost_minor',v_product.supplier_cost_minor,
      'retail_price_minor',v_product.customer_price_minor,'delivery_cost_minor',v_product.delivery_cost_minor
    ));
  end loop;

  if v_subtotal <= 0 then raise exception 'Order total must be greater than zero'; end if;
  v_reference := 'ZM-' || v_country::text || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.orders(country_code,order_reference,status,currency,subtotal_minor,shipping_minor,
    discount_minor,total_minor,customer_name,customer_email,customer_phone,shipping_address,idempotency_key)
  values(v_country,v_reference,'awaiting_supplier_confirmation',v_currency,v_subtotal,0,0,
    v_subtotal,v_name,v_email,v_phone,p_shipping_address,v_key)
  returning id into v_order_id;

  for v_line in select value from jsonb_array_elements(v_snapshots)
  loop
    insert into public.order_items(country_code,order_id,product_id,supplier_id,product_title_snapshot,
      quantity,currency,supplier_unit_cost_minor,retail_unit_price_minor,delivery_cost_minor)
    values(v_country,v_order_id,(v_line->>'product_id')::uuid,(v_line->>'supplier_id')::uuid,
      v_line->>'title',(v_line->>'quantity')::integer,v_line->>'currency',
      (v_line->>'supplier_cost_minor')::bigint,(v_line->>'retail_price_minor')::bigint,
      (v_line->>'delivery_cost_minor')::bigint);
  end loop;
  return jsonb_build_object('id',v_order_id,'order_reference',v_reference,
    'status','awaiting_supplier_confirmation','currency',v_currency,
    'subtotal_minor',v_subtotal,'total_minor',v_subtotal);
end;
$$;
revoke all on function public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb) from public, anon, authenticated;
grant execute on function public.create_guest_order_request(text,text,text,text,jsonb,text,jsonb) to service_role;
