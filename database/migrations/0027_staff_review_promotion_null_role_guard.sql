-- Harden the promotion review RPC against NULL-role authorization bypasses.
-- Keep the existing authenticated-user and trusted app_metadata country checks.
-- The procedure body references every non-pg_catalog object by schema.
create or replace function public.staff_review_promotion(
  p_promotion_id uuid,
  p_decision text
)
returns table (
  reviewed_promotion_id uuid,
  new_status text,
  projected_profit_minor bigint
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_promotion public.promotions%rowtype;
  v_product public.products%rowtype;
  v_supplier public.suppliers%rowtype;
  v_current_price bigint;
  v_platform_fee bigint;
  v_profit numeric;
  v_role text := (select auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (select auth.jwt() -> 'app_metadata' ->> 'country_code');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Explicitly reject NULL: NULL NOT IN (...) does not evaluate TRUE in PL/pgSQL.
  if v_role is null
     or v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;

  if p_promotion_id is null then
    raise exception 'Promotion ID is required' using errcode = '22023';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected', 'paused') then
    raise exception 'Decision must be approved, rejected or paused' using errcode = '22023';
  end if;

  select pr.* into v_promotion
    from public.promotions pr
   where pr.id = p_promotion_id
     and pr.country_code = private.zeemarkt_marketplace_country()
   for update;
  if not found then
    raise exception 'Promotion not found in this marketplace' using errcode = 'P0002';
  end if;

  if p_decision = 'paused' then
    if v_promotion.status <> 'approved' then
      raise exception 'Only an approved promotion can be paused' using errcode = '22023';
    end if;
    update public.promotions
       set status = 'paused', reviewed_by = auth.uid(),
           reviewed_at = pg_catalog.now(), updated_at = pg_catalog.now()
     where id = v_promotion.id;
    return query select v_promotion.id, 'paused'::text, null::bigint;
    return;
  end if;

  if v_promotion.status not in ('pending_review', 'paused') then
    raise exception 'Only pending or paused promotions can be reviewed' using errcode = '22023';
  end if;

  if p_decision = 'rejected' then
    update public.promotions
       set status = 'rejected', reviewed_by = auth.uid(),
           reviewed_at = pg_catalog.now(), updated_at = pg_catalog.now()
     where id = v_promotion.id;
    return query select v_promotion.id, 'rejected'::text, null::bigint;
    return;
  end if;

  if v_promotion.ends_at <= pg_catalog.now() or v_promotion.ends_at <= v_promotion.starts_at then
    raise exception 'Promotion schedule is invalid or already expired' using errcode = '22023';
  end if;
  if v_promotion.offer_price_minor >= v_promotion.original_price_minor then
    raise exception 'Offer price must be lower than the regular price' using errcode = '22023';
  end if;

  select p.* into v_product
    from public.products p
   where p.id = v_promotion.product_id
     and p.country_code = v_promotion.country_code
   for update;
  if not found
     or v_product.review_status <> 'approved'
     or v_product.availability <> 'in_stock'
     or v_product.published_at is null
     or v_product.currency <> v_promotion.currency then
    raise exception 'Promotion product must be published, approved, in stock and in the same currency' using errcode = '22023';
  end if;

  select s.* into v_supplier
    from public.suppliers s
   where s.id = v_promotion.supplier_id
     and s.country_code = v_promotion.country_code;
  if not found
     or v_supplier.status <> 'approved'
     or v_supplier.ships_to_lebanon is distinct from true
     or v_supplier.last_verified_at is null
     or v_product.supplier_id <> v_promotion.supplier_id then
    raise exception 'Supplier must be approved, verified and linked to the selected product' using errcode = '22023';
  end if;

  select pr.customer_price_minor into v_current_price
    from public.product_price_rules pr
   where pr.product_id = v_product.id
     and pr.country_code = v_product.country_code
     and pr.effective_from <= pg_catalog.now()
   order by pr.effective_from desc
   limit 1;
  if v_current_price is null or v_current_price <> v_promotion.original_price_minor then
    raise exception 'Regular price must match the current published ZEEMARK price' using errcode = '22023';
  end if;

  v_platform_fee := pg_catalog.ceil(
    v_promotion.offer_price_minor::numeric
      * v_promotion.platform_fee_basis_points::numeric / 10000
  )::bigint;
  v_profit := v_promotion.offer_price_minor::numeric
    - v_platform_fee::numeric
    - v_promotion.supplier_offer_cost_minor::numeric
    - v_promotion.delivery_cost_minor::numeric;

  if v_profit < v_promotion.minimum_profit_minor then
    raise exception 'Promotion fails ZEEMARK minimum profit requirement' using errcode = '22023';
  end if;

  update public.promotions
     set status = 'approved', reviewed_by = auth.uid(),
         reviewed_at = pg_catalog.now(), updated_at = pg_catalog.now()
   where id = v_promotion.id;

  return query select v_promotion.id, 'approved'::text, v_profit::bigint;
end;
$function$;

comment on function public.staff_review_promotion(uuid, text) is
  'Atomic country-scoped staff approval with NULL-safe staff-role validation and an empty search_path. Checks approved supplier, published in-stock product, current regular price, promotion schedule and minimum profit after platform fee. Offer visibility expires automatically by time-window filtering.';
