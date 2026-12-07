-- Atomic campaign creation and correct immutable transition history.

create or replace function public.staff_create_media_campaign(
  p_name text,
  p_objective text,
  p_audience text,
  p_locale text,
  p_tone text,
  p_key_message text,
  p_offer text,
  p_channels text[],
  p_product_ids uuid[]
)
returns public.media_campaigns
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $function$
declare
  v_campaign public.media_campaigns%rowtype;
  v_role text := (select auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (select auth.jwt() -> 'app_metadata' ->> 'country_code');
  v_product_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 2 and 120
     or length(btrim(coalesce(p_audience, ''))) not between 3 and 500
     or length(btrim(coalesce(p_locale, ''))) not between 2 and 20 then
    raise exception 'Campaign name, audience and locale are required' using errcode = '22023';
  end if;
  if p_objective is null or p_objective not in ('awareness', 'product_launch', 'traffic', 'sales', 'retention')
     or p_tone is null or p_tone not in ('premium_minimal', 'bold_editorial', 'playful', 'luxury', 'educational') then
    raise exception 'Unsupported campaign objective or creative tone' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_channels), 0) = 0
     or exists (select 1 from unnest(p_channels) as channel(value) where value not in ('instagram', 'facebook', 'tiktok', 'youtube', 'pinterest'))
     or (select count(*) from unnest(p_channels)) <> (select count(distinct value) from unnest(p_channels) as channel(value)) then
    raise exception 'Campaign channels must be supported, non-empty and unique' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_product_ids), 0) = 0 then
    raise exception 'At least one approved product is required' using errcode = '22023';
  end if;
  if (select count(*) from unnest(p_product_ids)) <> (select count(distinct selected_id) from unnest(p_product_ids) as selected(selected_id)) then
    raise exception 'Product selection must not contain duplicates' using errcode = '22023';
  end if;

  select count(*) into v_product_count
  from public.products p
  where p.id = any(p_product_ids)
    and p.country_code = private.zeemarkt_marketplace_country()
    and p.review_status = 'approved'
    and p.published_at is not null;

  if v_product_count <> cardinality(p_product_ids) then
    raise exception 'Every selected product must be approved and published in this country' using errcode = '22023';
  end if;

  insert into public.media_campaigns (
    country_code, name, objective, audience, locale, tone,
    key_message, offer, channels, created_by
  ) values (
    private.zeemarkt_marketplace_country(),
    btrim(p_name), p_objective, btrim(p_audience), btrim(p_locale), p_tone,
    coalesce(btrim(p_key_message), ''), coalesce(btrim(p_offer), ''),
    p_channels, auth.uid()
  ) returning * into v_campaign;

  insert into public.media_campaign_products (campaign_id, product_id, country_code)
  select v_campaign.id, product_id, v_campaign.country_code
  from unnest(p_product_ids) as selected(product_id);

  perform set_config('zeemark.media_campaign_audit_write', 'allowed', true);

  insert into public.media_campaign_events (
    campaign_id, country_code, actor_id, action, from_status, to_status, notes
  ) values (
    v_campaign.id, v_campaign.country_code, auth.uid(), 'created', null, 'draft', ''
  );

  return v_campaign;
end;
$function$;

revoke all on function public.staff_create_media_campaign(text, text, text, text, text, text, text, text[], uuid[]) from public, anon;
grant execute on function public.staff_create_media_campaign(text, text, text, text, text, text, text, text[], uuid[]) to authenticated;

create or replace function public.staff_transition_media_campaign(
  p_campaign_id uuid,
  p_action text,
  p_notes text default ''
)
returns public.media_campaigns
language plpgsql
security invoker
set search_path = public, private, pg_temp
as $function$
declare
  v_campaign public.media_campaigns%rowtype;
  v_previous text;
  v_next text;
  v_role text := (select auth.jwt() -> 'app_metadata' ->> 'role');
  v_country text := (select auth.jwt() -> 'app_metadata' ->> 'country_code');
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('catalog_admin', 'supplier_manager')
     or v_country is distinct from private.zeemarkt_marketplace_country()::text then
    raise exception 'ZEEMARK country staff access required' using errcode = '42501';
  end if;

  select * into v_campaign
  from public.media_campaigns
  where id = p_campaign_id
    and country_code = private.zeemarkt_marketplace_country()
  for update;

  if not found then
    raise exception 'Campaign not found in this marketplace' using errcode = 'P0002';
  end if;

  v_previous := v_campaign.status;
  v_next := case
    when v_previous = 'draft' and p_action = 'start_production' then 'in_production'
    when v_previous = 'in_production' and p_action = 'submit_for_review' then 'ready_for_review'
    when v_previous = 'ready_for_review' and p_action = 'approve' then 'approved'
    when v_previous = 'ready_for_review' and p_action = 'reject' then 'rejected'
    when v_previous = 'ready_for_review' and p_action = 'request_revision' then 'in_production'
    when v_previous = 'rejected' and p_action = 'request_revision' then 'in_production'
    else null
  end;

  if v_next is null then
    if p_action in ('schedule', 'publish') then
      raise exception 'External scheduling and publishing integrations are not enabled yet' using errcode = '0A000';
    end if;
    raise exception 'Action is not allowed from the current campaign status' using errcode = '22023';
  end if;

  perform set_config('zeemark.media_campaign_transition', 'allowed', true);

  update public.media_campaigns
     set status = v_next, updated_at = now()
   where id = v_campaign.id
   returning * into v_campaign;

  perform set_config('zeemark.media_campaign_audit_write', 'allowed', true);

  if p_action in ('approve', 'reject', 'request_revision') then
    insert into public.media_campaign_approvals (
      campaign_id, country_code, reviewer_id, decision, notes
    ) values (
      v_campaign.id, v_campaign.country_code, auth.uid(),
      case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'revision_requested' end,
      coalesce(p_notes, '')
    );
  end if;

  insert into public.media_campaign_events (
    campaign_id, country_code, actor_id, action, from_status, to_status, notes
  ) values (
    v_campaign.id, v_campaign.country_code, auth.uid(), p_action,
    v_previous, v_next, coalesce(p_notes, '')
  );

  return v_campaign;
end;
$function$;

revoke all on function public.staff_transition_media_campaign(uuid, text, text) from public, anon;
grant execute on function public.staff_transition_media_campaign(uuid, text, text) to authenticated;
