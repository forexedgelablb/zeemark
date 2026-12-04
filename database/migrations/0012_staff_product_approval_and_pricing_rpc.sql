create or replace function public.staff_approve_product_and_publish(
  p_product_id uuid,
  p_markup_basis_points integer,
  p_platform_fee_basis_points integer,
  p_stock_confirmed boolean
)
returns table (
  approved_product_id uuid,
  customer_price_minor bigint,
  currency character(3),
  published_at timestamptz
)
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $function$
declare
  v_product public.products%rowtype;
  v_supplier public.suppliers%rowtype;
  v_price numeric;
  v_published_at timestamptz := now();
  v_role text := (select auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (select auth.jwt() -> 'app_metadata' ->> 'country_code');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;
  if p_product_id is null then
    raise exception 'Product ID is required' using errcode = '22023';
  end if;
  if p_markup_basis_points is null or p_markup_basis_points < 0 or p_markup_basis_points > 100000 then
    raise exception 'Markup must be between 0 and 100000 basis points' using errcode = '22023';
  end if;
  if p_platform_fee_basis_points is null or p_platform_fee_basis_points < 0 or p_platform_fee_basis_points >= 10000 then
    raise exception 'Platform fee must be below 10000 basis points' using errcode = '22023';
  end if;
  if p_stock_confirmed is distinct from true then
    raise exception 'Current stock must be independently confirmed before publication' using errcode = '22023';
  end if;

  select p.* into v_product
    from public.products p
   where p.id = p_product_id
     and p.country_code = private.zeemarkt_marketplace_country()
   for update;
  if not found then
    raise exception 'Product not found in this marketplace' using errcode = 'P0002';
  end if;
  if v_product.review_status <> 'pending_review' or v_product.published_at is not null then
    raise exception 'Only unpublished pending-review products can be approved' using errcode = '22023';
  end if;
  if v_product.supplier_cost_minor <= 0 then
    raise exception 'Supplier cost must be greater than zero' using errcode = '22023';
  end if;
  if v_product.source_url is null or v_product.source_url !~* '^https?://'
     or v_product.image_url is null or v_product.image_url !~* '^https?://' then
    raise exception 'A valid source URL and product image URL are required before publication' using errcode = '22023';
  end if;

  select s.* into v_supplier
    from public.suppliers s
   where s.id = v_product.supplier_id
     and s.country_code = v_product.country_code;
  if not found
     or v_supplier.status <> 'approved'
     or v_supplier.ships_to_lebanon is distinct from true
     or v_supplier.last_verified_at is null then
    raise exception 'Supplier must be approved, verified and confirmed to ship to this country' using errcode = '22023';
  end if;

  v_price := ceil(
    (
      (v_product.supplier_cost_minor::numeric + v_product.delivery_cost_minor::numeric)
      * (10000::numeric + p_markup_basis_points::numeric) / 10000::numeric
    )
    / (1::numeric - p_platform_fee_basis_points::numeric / 10000::numeric)
  );
  if v_price <= 0 or v_price > 9223372036854775807::numeric then
    raise exception 'Calculated retail price is outside the supported range' using errcode = '22003';
  end if;

  insert into public.product_price_rules (
    country_code, product_id, markup_basis_points,
    platform_fee_basis_points, customer_price_minor, currency
  ) values (
    v_product.country_code, v_product.id, p_markup_basis_points,
    p_platform_fee_basis_points, v_price::bigint, v_product.currency
  );

  update public.products
     set review_status = 'approved',
         availability = 'in_stock',
         published_at = v_published_at,
         last_stock_checked_at = v_published_at,
         updated_at = v_published_at
   where id = v_product.id
     and country_code = v_product.country_code;

  return query select v_product.id, v_price::bigint, v_product.currency, v_published_at;
end;
$function$;

revoke all on function public.staff_approve_product_and_publish(uuid, integer, integer, boolean) from public, anon;
grant execute on function public.staff_approve_product_and_publish(uuid, integer, integer, boolean) to authenticated;

comment on function public.staff_approve_product_and_publish(uuid, integer, integer, boolean)
is 'Atomic staff-only product approval and pricing. Requires a verified approved supplier, Lebanon shipping confirmation, source/image evidence, and explicit stock confirmation. Runs as invoker so existing RLS remains enforced.';
