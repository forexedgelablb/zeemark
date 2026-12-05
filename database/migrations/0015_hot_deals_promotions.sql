-- ZEEMARK Hot Deals / supplier promotions.
-- Public visibility is time-windowed; expired offers disappear automatically
-- from public queries even if their workflow status remains "approved".

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  country_code character(2) not null
    check (country_code in ('LB', 'EG')),
  supplier_id uuid not null,
  product_id uuid not null,
  title text not null check (length(trim(title)) between 2 and 120),
  description text not null default '',
  image_url text not null check (image_url ~* '^https?://'),
  source_url text not null check (source_url ~* '^https?://'),
  currency character(3) not null check (currency ~ '^[A-Z]{3}$'),
  supplier_offer_cost_minor bigint not null check (supplier_offer_cost_minor >= 0),
  delivery_cost_minor bigint not null default 0 check (delivery_cost_minor >= 0),
  original_price_minor bigint not null check (original_price_minor > 0),
  offer_price_minor bigint not null check (
    offer_price_minor > 0 and offer_price_minor < original_price_minor
  ),
  platform_fee_basis_points integer not null default 500 check (
    platform_fee_basis_points >= 0 and platform_fee_basis_points < 10000
  ),
  minimum_profit_minor bigint not null default 0 check (minimum_profit_minor >= 0),
  badge_text text not null default 'HOT DEAL' check (length(trim(badge_text)) between 2 and 32),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending_review' check (
    status in ('pending_review', 'approved', 'rejected', 'paused')
  ),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promotions_valid_schedule check (ends_at > starts_at),
  constraint promotions_supplier_fk foreign key (country_code, supplier_id)
    references public.suppliers(country_code, id),
  constraint promotions_product_fk foreign key (country_code, product_id)
    references public.products(country_code, id)
);

create index promotions_public_window_idx
  on public.promotions(country_code, starts_at, ends_at)
  where status = 'approved';

create index promotions_staff_queue_idx
  on public.promotions(country_code, status, created_at desc);

alter table public.promotions enable row level security;

create policy promotions_public_select
  on public.promotions for select to anon, authenticated
  using (
    status = 'approved'
    and starts_at <= now()
    and ends_at > now()
    and exists (
      select 1
      from public.products p
      where p.id = promotions.product_id
        and p.country_code = promotions.country_code
        and p.review_status = 'approved'
        and p.availability = 'in_stock'
        and p.published_at is not null
    )
  );

create policy promotions_staff_select
  on public.promotions for select to authenticated
  using (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    and (auth.jwt() -> 'app_metadata' ->> 'role')
      in ('catalog_admin', 'supplier_manager')
  );

create policy promotions_staff_insert
  on public.promotions for insert to authenticated
  with check (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    and (auth.jwt() -> 'app_metadata' ->> 'role')
      in ('catalog_admin', 'supplier_manager')
    and status = 'pending_review'
    and created_by = auth.uid()
  );

create policy promotions_staff_update
  on public.promotions for update to authenticated
  using (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    and (auth.jwt() -> 'app_metadata' ->> 'role')
      in ('catalog_admin', 'supplier_manager')
  )
  with check (
    country_code = (auth.jwt() -> 'app_metadata' ->> 'country_code')
    and (auth.jwt() -> 'app_metadata' ->> 'role')
      in ('catalog_admin', 'supplier_manager')
  );

-- Public clients can read only storefront-safe fields. Supplier costs,
-- source links, reviewer identities and internal approval data stay private.
grant select (
  id, country_code, product_id, title, description, image_url,
  offer_price_minor, original_price_minor, currency, badge_text,
  starts_at, ends_at
) on public.promotions to anon, authenticated;

grant select on public.promotions to authenticated;

grant insert (
  country_code, supplier_id, product_id, title, description, image_url,
  source_url, currency, supplier_offer_cost_minor, delivery_cost_minor,
  original_price_minor, offer_price_minor, platform_fee_basis_points,
  minimum_profit_minor, badge_text, starts_at, ends_at
) on public.promotions to authenticated;

grant update (
  title, description, image_url, source_url, currency,
  supplier_offer_cost_minor, delivery_cost_minor, original_price_minor,
  offer_price_minor, platform_fee_basis_points, minimum_profit_minor,
  badge_text, starts_at, ends_at
) on public.promotions to authenticated;

revoke truncate, trigger, references on public.promotions from anon, authenticated;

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
set search_path = public, private, pg_temp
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
  if v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;
  if p_promotion_id is null then
    raise exception 'Promotion ID is required' using errcode = '22023';
  end if;
  if p_decision not in ('approved', 'rejected', 'paused') then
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
           reviewed_at = now(), updated_at = now()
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
           reviewed_at = now(), updated_at = now()
     where id = v_promotion.id;
    return query select v_promotion.id, 'rejected'::text, null::bigint;
    return;
  end if;

  if v_promotion.ends_at <= now() or v_promotion.ends_at <= v_promotion.starts_at then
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
     and pr.effective_from <= now()
   order by pr.effective_from desc
   limit 1;
  if v_current_price is null or v_current_price <> v_promotion.original_price_minor then
    raise exception 'Regular price must match the current published ZEEMARK price' using errcode = '22023';
  end if;

  v_platform_fee := ceil(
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
         reviewed_at = now(), updated_at = now()
   where id = v_promotion.id;

  return query select v_promotion.id, 'approved'::text, v_profit::bigint;
end;
$function$;

revoke all on function public.staff_review_promotion(uuid, text) from public, anon;
grant execute on function public.staff_review_promotion(uuid, text) to authenticated;

comment on table public.promotions is
  'Country-scoped supplier promotions. Public reads expose only approved offers within their active time window; supplier costs and review data remain staff-only.';
comment on function public.staff_review_promotion(uuid, text) is
  'Atomic country-scoped staff approval. Checks approved supplier, published in-stock product, current regular price, promotion schedule and minimum profit after platform fee. Offer visibility expires automatically by time-window filtering.';
