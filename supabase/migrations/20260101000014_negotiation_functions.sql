-- Migration 14 (Phase 8): negotiation, orders and the buyer's and farmer's lists, as validated functions.
-- Clients cannot write offers, history or orders directly. Every rule is checked here, in one transaction.
--
-- Expiry is lazy: an open negotiation past its expiry time is treated as expired. When a function finds
-- one it marks it expired and RETURNS 'expired' (it does not raise an error, because an error would undo the marking).

create function public.submit_offer(p_product_id uuid, p_quantity numeric, p_price numeric, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_prod public.products; v_id uuid; v_open int;
begin
  if (select public.app_role()) is distinct from 'buyer' then
    raise exception 'Only buyers can make offers.' using errcode = '42501';
  end if;
  if p_quantity is null or p_price is null or p_quantity <= 0 or p_price <= 0 or p_price > 10000000 or p_quantity > 10000000 then
    raise exception 'Enter a valid quantity and price.' using errcode = '23514';
  end if;
  p_quantity := round(p_quantity, 2);
  p_price := round(p_price, 2);
  if p_quantity <= 0 or p_price <= 0 then
    raise exception 'Enter a valid quantity and price.' using errcode = '23514';
  end if;

  select * into v_prod from public.products where id = p_product_id;
  if not found or v_prod.status <> 'active' or not (select public.is_active_profile(v_prod.farmer_id)) then
    raise exception 'This product is not available.' using errcode = '23514';
  end if;
  if p_quantity > v_prod.quantity_available then
    raise exception 'Only % % are available.', v_prod.quantity_available, v_prod.unit using errcode = '23514';
  end if;

  -- this buyer's own stale negotiation on this product, if any, is closed first
  with stale as (
    update public.offers set status = 'expired'
     where product_id = p_product_id and buyer_id = v_uid and status = 'open' and expires_at <= now()
    returning id)
  insert into public.offer_history (offer_id, action) select id, 'expire' from stale;

  if exists (select 1 from public.offers where product_id = p_product_id and buyer_id = v_uid and status = 'open') then
    raise exception 'You already have an open negotiation on this product.' using errcode = '23514';
  end if;
  select count(*) into v_open from public.offers where buyer_id = v_uid and status = 'open' and expires_at > now();
  if v_open >= 20 then
    raise exception 'You have 20 open negotiations. Finish or withdraw some first.' using errcode = '54000';
  end if;

  insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, awaiting, expires_at)
  values (p_product_id, v_prod.farmer_id, v_uid, p_quantity, p_price, 'farmer', now() + interval '7 days')
  returning id into v_id;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit, note)
  values (v_id, v_uid, 'offer', p_quantity, p_price, left(btrim(coalesce(p_note, '')), 500));
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_prod.farmer_id, 'offer_received', 'New offer', 'A buyer made an offer on ' || v_prod.crop_name || '.', '/farmer/offers/' || v_id::text);
  return v_id;
end $$;

-- p_action: accept | reject | counter | withdraw. Returns 'done' or 'expired'.
create function public.respond_to_offer(p_offer_id uuid, p_action text, p_quantity numeric default null,
                                        p_price numeric default null, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.user_role := (select public.app_role());
  o public.offers; v_prod public.products; v_party public.negotiation_party; v_other uuid; v_other_role text;
  v_qty numeric; v_price numeric; v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if v_role is null or v_role not in ('farmer', 'buyer') then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('accept', 'reject', 'counter', 'withdraw') then
    raise exception 'Unknown action.' using errcode = '23514';
  end if;
  select * into o from public.offers where id = p_offer_id for update;
  if not found or v_uid not in (o.farmer_id, o.buyer_id) then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  v_party := (case when v_uid = o.farmer_id then 'farmer' else 'buyer' end)::public.negotiation_party;
  v_other := case when v_party = 'farmer' then o.buyer_id else o.farmer_id end;
  v_other_role := case when v_party = 'farmer' then 'buyer' else 'farmer' end;

  if o.status <> 'open' then
    raise exception 'This negotiation is already closed.' using errcode = '23514';
  end if;
  if o.expires_at <= now() then
    update public.offers set status = 'expired' where id = o.id;
    insert into public.offer_history (offer_id, action) values (o.id, 'expire');
    return 'expired';
  end if;

  if p_action = 'withdraw' then
    if v_party <> 'buyer' then raise exception 'Only the buyer can withdraw an offer.' using errcode = '42501'; end if;
    update public.offers set status = 'withdrawn' where id = o.id;
    insert into public.offer_history (offer_id, actor_id, action, note) values (o.id, v_uid, 'withdraw', v_note);
    insert into public.notifications (user_id, type, title, link_path)
    values (v_other, 'offer_rejected', 'Offer withdrawn', '/farmer/offers/' || o.id::text);
    return 'done';
  end if;

  if o.awaiting <> v_party then
    raise exception 'It is not your turn to answer.' using errcode = '23514';
  end if;

  if p_action = 'reject' then
    update public.offers set status = 'rejected' where id = o.id;
    insert into public.offer_history (offer_id, actor_id, action, note) values (o.id, v_uid, 'reject', v_note);
    insert into public.notifications (user_id, type, title, link_path)
    values (v_other, 'offer_rejected', 'Offer declined', '/' || v_other_role || '/offers/' || o.id::text);
    return 'done';
  end if;

  if p_action = 'counter' then
    v_qty := round(coalesce(p_quantity, o.quantity), 2);
    v_price := round(p_price, 2);
    if v_price is null or v_price <= 0 or v_price > 10000000 or v_qty <= 0 then
      raise exception 'Enter a valid quantity and price.' using errcode = '23514';
    end if;
    if o.round_count >= 10 then
      raise exception 'The maximum number of rounds is reached. Accept or decline.' using errcode = '23514';
    end if;
    select * into v_prod from public.products where id = o.product_id;
    if v_prod.status <> 'active' then raise exception 'This product is no longer available.' using errcode = '23514'; end if;
    if v_qty > v_prod.quantity_available then
      raise exception 'Only % % are available.', v_prod.quantity_available, v_prod.unit using errcode = '23514';
    end if;
    update public.offers
       set quantity = v_qty, price_per_unit = v_price, round_count = round_count + 1,
           awaiting = v_other_role::public.negotiation_party, expires_at = now() + interval '7 days'
     where id = o.id;
    insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit, note)
    values (o.id, v_uid, (case when v_party = 'farmer' then 'counteroffer' else 'offer' end)::public.offer_action, v_qty, v_price, v_note);
    insert into public.notifications (user_id, type, title, link_path)
    values (v_other, 'offer_countered', case when v_party = 'farmer' then 'New counteroffer' else 'Revised offer' end,
            '/' || v_other_role || '/offers/' || o.id::text);
    return 'done';
  end if;

  -- accept: the terms on the table become an order, atomically
  select * into v_prod from public.products where id = o.product_id for update;
  if v_prod.status <> 'active' then raise exception 'This product is no longer available.' using errcode = '23514'; end if;
  if not (select public.is_active_profile(o.farmer_id)) or not (select public.is_active_profile(o.buyer_id)) then
    raise exception 'This negotiation can no longer be completed.' using errcode = '23514';
  end if;
  if o.quantity > v_prod.quantity_available then
    raise exception 'Not enough stock: only % % are available.', v_prod.quantity_available, v_prod.unit using errcode = '23514';
  end if;
  update public.offers set status = 'accepted' where id = o.id;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit, note)
  values (o.id, v_uid, 'accept', o.quantity, o.price_per_unit, v_note);
  insert into public.orders (offer_id, product_id, farmer_id, buyer_id, quantity, agreed_price_per_unit)
  values (o.id, o.product_id, o.farmer_id, o.buyer_id, o.quantity, o.price_per_unit);
  update public.products set quantity_available = quantity_available - o.quantity where id = o.product_id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_other, 'offer_accepted', 'Offer accepted', 'An order was created.', '/' || v_other_role || '/orders');
  return 'done';
end $$;

-- p_action: complete | cancel (cancel needs a reason and returns the stock)
create function public.update_order_status(p_order_id uuid, p_action text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.user_role := (select public.app_role());
  o public.orders; v_other uuid; v_other_role text; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_role is null or v_role not in ('farmer', 'buyer') then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('complete', 'cancel') then
    raise exception 'Unknown action.' using errcode = '23514';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found or v_uid not in (o.farmer_id, o.buyer_id) then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if o.status <> 'confirmed' then
    raise exception 'This order is already closed.' using errcode = '23514';
  end if;
  v_other := case when v_uid = o.farmer_id then o.buyer_id else o.farmer_id end;
  v_other_role := case when v_uid = o.farmer_id then 'buyer' else 'farmer' end;

  if p_action = 'complete' then
    update public.orders set status = 'completed', completed_at = now() where id = o.id;
  else
    if v_reason is null or char_length(v_reason) < 3 then
      raise exception 'Give a reason for cancelling.' using errcode = '23514';
    end if;
    update public.orders set status = 'cancelled', cancelled_at = now(), cancelled_by = v_uid, cancel_reason = left(v_reason, 500)
     where id = o.id;
    -- the stock goes back; a sold-out listing is reopened if its farmer is still verified
    update public.products p
       set quantity_available = p.quantity_available + o.quantity,
           status = case when p.status = 'sold_out'
                          and exists (select 1 from public.profiles f where f.id = p.farmer_id and f.verification = 'verified' and f.status = 'active')
                         then 'active'::public.product_status else p.status end
     where p.id = o.product_id;
  end if;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_other, 'order_update', case when p_action = 'complete' then 'Order completed' else 'Order cancelled' end,
          case when p_action = 'cancel' then left(v_reason, 300) else null end, '/' || v_other_role || '/orders');
end $$;

-- The caller's negotiations (as farmer or as buyer), with product and people names; status shows 'expired' when it is.
create function public.list_my_offers()
returns table (offer_id uuid, product_id uuid, crop_name text, unit public.product_unit, listed_price numeric,
               available_quantity numeric, quantity numeric, price_per_unit numeric, status text,
               awaiting public.negotiation_party, round_count smallint, expires_at timestamptz,
               farmer_id uuid, farmer_name text, buyer_id uuid, buyer_name text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.product_id, p.crop_name, p.unit, p.expected_price, p.quantity_available, o.quantity, o.price_per_unit,
         case when o.status = 'open' and o.expires_at <= now() then 'expired' else o.status::text end,
         o.awaiting, o.round_count, o.expires_at, o.farmer_id, fp.full_name, o.buyer_id, bp.full_name, o.created_at, o.updated_at
    from public.offers o
    join public.products p on p.id = o.product_id
    join public.profiles fp on fp.id = o.farmer_id
    join public.profiles bp on bp.id = o.buyer_id
   where (select public.app_role()) is not null
     and (o.farmer_id = (select auth.uid()) or o.buyer_id = (select auth.uid()))
   order by o.updated_at desc
$$;

create function public.list_my_orders()
returns table (order_id uuid, offer_id uuid, product_id uuid, crop_name text, unit public.product_unit, quantity numeric,
               agreed_price_per_unit numeric, total_amount numeric, status public.order_status, cancel_reason text,
               farmer_id uuid, farmer_name text, buyer_id uuid, buyer_name text, created_at timestamptz,
               completed_at timestamptz, cancelled_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.offer_id, r.product_id, p.crop_name, p.unit, r.quantity, r.agreed_price_per_unit, r.total_amount, r.status,
         r.cancel_reason, r.farmer_id, fp.full_name, r.buyer_id, bp.full_name, r.created_at, r.completed_at, r.cancelled_at
    from public.orders r
    join public.products p on p.id = r.product_id
    join public.profiles fp on fp.id = r.farmer_id
    join public.profiles bp on bp.id = r.buyer_id
   where (select public.app_role()) is not null
     and (r.farmer_id = (select auth.uid()) or r.buyer_id = (select auth.uid()))
   order by r.created_at desc
$$;

revoke all on function public.submit_offer(uuid, numeric, numeric, text),
  public.respond_to_offer(uuid, text, numeric, numeric, text), public.update_order_status(uuid, text, text),
  public.list_my_offers(), public.list_my_orders() from public, anon;
grant execute on function public.submit_offer(uuid, numeric, numeric, text),
  public.respond_to_offer(uuid, text, numeric, numeric, text), public.update_order_status(uuid, text, text),
  public.list_my_offers(), public.list_my_orders() to authenticated;
