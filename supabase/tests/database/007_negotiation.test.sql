-- Phase 8 tests: negotiation, accepting into an order, stock, expiry and the order lifecycle.
begin;
set local search_path = public, extensions;
select plan(82);

create function pg_temp.q(p_email text, p_role text, p_sql text) returns text language plpgsql as $$
declare v_uid uuid; v text;
begin
  if p_email is not null then select id into v_uid from auth.users where email = p_email; end if;
  perform set_config('request.jwt.claim.sub', coalesce(v_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when v_uid is null then '{}' else json_build_object('sub', v_uid, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql into v;
  exception when others then
    reset role;
    return 'ERR:' || sqlstate;
  end;
  reset role;
  return v;
end $$;

create temp table ids as select
  (select id from auth.users where email = 'farmer1@example.com') as f1,
  (select id from auth.users where email = 'farmer2@example.com') as f2,
  (select id from auth.users where email = 'farmer3@example.com') as f3,
  (select id from auth.users where email = 'buyer4@example.com') as b4,
  (select id from auth.users where email = 'buyer5@example.com') as b5,
  (select id from auth.users where email = 'buyer6@example.com') as b6,
  gen_random_uuid() as tp, gen_random_uuid() as tp_small, gen_random_uuid() as tp_hidden;
grant select on ids to anon, authenticated;
create temp table st (name text primary key, id uuid);
grant select on st to anon, authenticated;

insert into products (id, farmer_id, crop_name, quantity_available, unit, expected_price, state, district)
select tp, f1, 'Test Crop', 100, 'kg', 20, 'Andhra Pradesh', 'Kurnool' from ids;
insert into products (id, farmer_id, crop_name, quantity_available, unit, expected_price, state, district)
select tp_small, f1, 'Small Crop', 10, 'kg', 20, 'Andhra Pradesh', 'Kurnool' from ids;
insert into products (id, farmer_id, crop_name, quantity_available, unit, expected_price, state, district, status)
select tp_hidden, f1, 'Hidden Crop', 50, 'kg', 20, 'Andhra Pradesh', 'Kurnool', 'inactive' from ids;

-- ===== who may start a negotiation =====
select is(pg_temp.q(null, 'anon', $$select public.submit_offer((select tp from ids), 10, 15)::text$$), 'ERR:42501', 'visitors cannot make offers');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 10, 15)::text$$), 'ERR:42501', 'farmers cannot make offers');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 0, 15)::text$$), 'ERR:23514', 'a zero quantity is refused');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 10, 0)::text$$), 'ERR:23514', 'a zero price is refused');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 500, 15)::text$$), 'ERR:23514', 'more than the available stock is refused');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp_hidden from ids), 10, 15)::text$$), 'ERR:23514', 'an inactive product cannot be bought');
select ok(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 40, 18, 'Can you do 18?')::text$$) !~ '^ERR', 'a buyer can make an offer');
insert into st select 'o5', id from offers where buyer_id = (select b5 from ids) and product_id = (select tp from ids);
select is((select awaiting::text || ' ' || round_count::text || ' ' || status::text from offers where id = (select id from st where name = 'o5')), 'farmer 1 open', 'it waits for the farmer in round 1');
select is((select count(*) from offer_history where offer_id = (select id from st where name = 'o5') and action = 'offer' and price_per_unit = 18 and note = 'Can you do 18?'), 1::bigint, 'the first round is in the history with its note');
select is((select count(*) from notifications where user_id = (select f1 from ids) and type = 'offer_received'), 1::bigint, 'the farmer is notified');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 18)::text$$), 'ERR:23514', 'only one open negotiation per buyer and product');
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 10, 17.999)::text$$) !~ '^ERR', 'a second buyer can offer on the same product');
insert into st select 'o6', id from offers where buyer_id = (select b6 from ids) and product_id = (select tp from ids);
select is((select price_per_unit from offers where id = (select id from st where name = 'o6')), 18.00, 'prices are rounded to 2 decimals');

-- ===== turns and permissions =====
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 40, 19)$$), 'ERR:23514', 'the buyer cannot counter while the farmer must answer');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'accept')$$), 'ERR:23514', 'nobody can accept their own offer');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'reject')$$), 'ERR:42501', 'another farmer cannot answer');
select is(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'withdraw')$$), 'ERR:42501', 'another buyer cannot withdraw it');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'withdraw')$$), 'ERR:42501', 'only the buyer can withdraw');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'dance')$$), 'ERR:23514', 'unknown actions are refused');

-- ===== counteroffer and revised offer =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 40, 0)$$), 'ERR:23514', 'a counteroffer needs a valid price');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 500, 22)$$), 'ERR:23514', 'a counteroffer cannot exceed the stock');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 40, 22, 'Best price')$$), 'done', 'the farmer can counter');
select is((select awaiting::text || ' ' || round_count::text || ' ' || price_per_unit::text from offers where id = (select id from st where name = 'o5')), 'buyer 2 22.00', 'it now waits for the buyer in round 2');
select is((select action::text from offer_history where offer_id = (select id from st where name = 'o5') order by id desc limit 1), 'counteroffer', 'the counteroffer is in the history');
select is((select count(*) from notifications where user_id = (select b5 from ids) and type = 'offer_countered'), 1::bigint, 'the buyer is notified');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 40, 23)$$), 'ERR:23514', 'the farmer cannot counter twice in a row');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'counter', 40, 20, 'Meet in the middle')$$), 'done', 'the buyer can revise their offer');
select is((select action::text || ' ' || round_count::text from offer_history h join offers o on o.id = h.offer_id where h.offer_id = (select id from st where name = 'o5') order by h.id desc limit 1) , 'offer 3', 'the revision is recorded and the round count is 3');

-- ===== accepting creates the order =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'accept')$$), 'done', 'the farmer accepts the buyer''s revised offer');
select is((select status::text from offers where id = (select id from st where name = 'o5')), 'accepted', 'the negotiation is closed as accepted');
select is((select quantity::text || ' x ' || agreed_price_per_unit::text || ' = ' || total_amount::text || ' ' || status::text from orders where offer_id = (select id from st where name = 'o5')), '40.00 x 20.00 = 800.00 confirmed', 'a confirmed order records the agreed price, quantity and total');
select is((select quantity_available from products where id = (select tp from ids)), 60.00, 'the stock went down by the ordered quantity');
select is((select action::text from offer_history where offer_id = (select id from st where name = 'o5') order by id desc limit 1), 'accept', 'the acceptance is in the history');
select is((select count(*) from notifications where user_id = (select b5 from ids) and type = 'offer_accepted'), 1::bigint, 'the buyer is told the offer was accepted');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'accept')$$), 'ERR:23514', 'an accepted negotiation cannot be accepted again');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o5'), 'withdraw')$$), 'ERR:23514', 'an accepted negotiation cannot be withdrawn');
select is((select count(*) from orders where offer_id = (select id from st where name = 'o5')), 1::bigint, 'exactly one order exists for the offer');

-- ===== stock safety =====
select ok(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.submit_offer((select tp_small from ids), 10, 15)::text$$) !~ '^ERR', 'buyer 5 wants all 10 of the small product');
insert into st select 's5', id from offers where buyer_id = (select b5 from ids) and product_id = (select tp_small from ids);
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp_small from ids), 10, 16)::text$$) !~ '^ERR', 'buyer 6 also wants all 10');
insert into st select 's6', id from offers where buyer_id = (select b6 from ids) and product_id = (select tp_small from ids);
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 's5'), 'accept')$$), 'done', 'the first acceptance takes the last stock');
select is((select status::text || ' ' || quantity_available::text from products where id = (select tp_small from ids)), 'sold_out 0.00', 'the product is automatically sold out');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 's6'), 'accept')$$), 'ERR:23514', 'the second acceptance cannot oversell');
select is((select count(*) from orders where product_id = (select tp_small from ids)), 1::bigint, 'only one order exists for the small product');
update products set quantity_available = 5 where id = (select tp from ids);
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'accept')$$), 'ERR:23514', 'an offer for more than the remaining stock cannot be accepted');
update products set quantity_available = 60 where id = (select tp from ids);
update products set status = 'inactive' where id = (select tp from ids);
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'accept')$$), 'ERR:23514', 'an offer on a hidden product cannot be accepted');
update products set status = 'active' where id = (select tp from ids);

-- ===== reject, withdraw, try again =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'reject', null, null, 'Too low')$$), 'done', 'the farmer can decline');
select is((select status::text from offers where id = (select id from st where name = 'o6')), 'rejected', 'the negotiation is closed as rejected');
select is((select count(*) from notifications where user_id = (select b6 from ids) and type = 'offer_rejected' and title = 'Offer declined'), 1::bigint, 'the buyer is told');
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 19)::text$$) !~ '^ERR', 'after a decline the buyer can try again');
delete from st where name = 'o6';
insert into st select 'o6', id from offers where buyer_id = (select b6 from ids) and product_id = (select tp from ids) and status = 'open';
select is(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'withdraw')$$), 'done', 'the buyer can withdraw at any time');
select is((select status::text from offers where id = (select id from st where name = 'o6')), 'withdrawn', 'the negotiation is closed as withdrawn');

-- ===== maximum rounds =====
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 19)::text$$) !~ '^ERR', 'buyer 6 starts another negotiation');
delete from st where name = 'o6';
insert into st select 'o6', id from offers where buyer_id = (select b6 from ids) and product_id = (select tp from ids) and status = 'open';
update offers set round_count = 10 where id = (select id from st where name = 'o6');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'counter', 5, 21)$$), 'ERR:23514', 'there is a limit of 10 rounds');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'reject')$$), 'done', 'at the limit the farmer can still decline');

-- ===== expiry =====
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 19)::text$$) !~ '^ERR', 'buyer 6 negotiates again');
delete from st where name = 'o6';
insert into st select 'o6', id from offers where buyer_id = (select b6 from ids) and product_id = (select tp from ids) and status = 'open';
update offers set expires_at = now() - interval '1 minute' where id = (select id from st where name = 'o6');
select is(pg_temp.q('buyer6@example.com', 'authenticated', $$select status from public.list_my_offers() where offer_id = (select id from st where name = 'o6')$$), 'expired', 'an overdue negotiation is listed as expired');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_offer((select id from st where name = 'o6'), 'accept')$$), 'expired', 'answering an overdue negotiation reports expired');
select is((select status::text from offers where id = (select id from st where name = 'o6')), 'expired', 'and the expiry is saved (not rolled back)');
select is((select count(*) from offer_history where offer_id = (select id from st where name = 'o6') and action = 'expire' and actor_id is null), 1::bigint, 'the expiry is in the history');
select is((select count(*) from orders where offer_id = (select id from st where name = 'o6')), 0::bigint, 'no order was created');
select ok(pg_temp.q('buyer6@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 19)::text$$) !~ '^ERR', 'after expiry the buyer can start fresh');
select ok(pg_temp.q('buyer4@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 5, 19)::text$$) !~ '^ERR', 'buyer 4 negotiates');
update offers set expires_at = now() - interval '1 minute' where buyer_id = (select b4 from ids) and product_id = (select tp from ids) and status = 'open';
select ok(pg_temp.q('buyer4@example.com', 'authenticated', $$select public.submit_offer((select tp from ids), 6, 19)::text$$) !~ '^ERR', 'an overdue open negotiation does not block a new one');
select is((select count(*) from offers where buyer_id = (select b4 from ids) and product_id = (select tp from ids) and status = 'expired'), 1::bigint, 'the old one was marked expired');

-- ===== limit on open negotiations =====
insert into products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district)
select f2, 'Bulk ' || n, 100, 'kg', 10, 'Andhra Pradesh', 'Kurnool' from ids, generate_series(1, 21) n;
insert into offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at)
select p.id, p.farmer_id, (select id from auth.users where email = 'buyer3@example.com'), 1, 5, now() + interval '7 days'
  from products p where p.crop_name like 'Bulk %' and p.crop_name <> 'Bulk 21';
select is(pg_temp.q('buyer3@example.com', 'authenticated', $$select public.submit_offer((select id from public.products where crop_name = 'Bulk 21'), 1, 5)::text$$), 'ERR:54000', 'a buyer cannot have more than 20 open negotiations');

-- ===== the lists =====
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select count(*)::text from public.list_my_offers() where buyer_id <> (select b5 from ids)$$), '0', 'a buyer sees only their own negotiations');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select (count(*) >= 3)::text from public.list_my_offers() where product_id = (select tp from ids)$$), 'true', 'a farmer sees negotiations on their products');
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select count(*)::text from public.list_my_offers() where product_id = (select tp from ids)$$), '0', 'another farmer sees none of them');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.list_my_offers()$$), 'ERR:42501', 'visitors cannot list negotiations');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select crop_name || ' ' || total_amount::text || ' ' || farmer_name from public.list_my_orders() where order_id = (select id from orders where offer_id = (select id from st where name = 'o5'))$$), 'Test Crop 800.00 Demo Farmer 1', 'the order list shows the product, total and counterparty');
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select count(*)::text from public.list_my_orders() where product_id = (select tp from ids)$$), '0', 'another farmer sees none of the orders');

-- ===== order lifecycle =====
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 'o5')), 'complete')::text$$), 'ERR:42501', 'a stranger cannot complete an order');
select is(pg_temp.q('buyer5@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 'o5')), 'complete')::text$$), '', 'the buyer can complete an order');
select is((select status::text || ' ' || (completed_at is not null)::text from orders where offer_id = (select id from st where name = 'o5')), 'completed true', 'it is completed with a time');
select is((select count(*) from notifications where user_id = (select f1 from ids) and type = 'order_update' and title = 'Order completed'), 1::bigint, 'the farmer is notified');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 'o5')), 'complete')::text$$), 'ERR:23514', 'a completed order cannot be completed again');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 'o5')), 'cancel', 'Changed my mind')::text$$), 'ERR:23514', 'a completed order cannot be cancelled');

select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 's5')), 'cancel')::text$$), 'ERR:23514', 'cancelling needs a reason');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.update_order_status((select id from orders where offer_id = (select id from st where name = 's5')), 'cancel', 'Crop was damaged')::text$$), '', 'the farmer can cancel with a reason');
select is((select status::text || ' ' || quantity_available::text from products where id = (select tp_small from ids)), 'active 10.00', 'the stock returned and the sold-out product reopened');
select is((select status::text || ' ' || (cancelled_by = (select f1 from ids))::text from orders where offer_id = (select id from st where name = 's5')), 'cancelled true', 'the order records who cancelled');
select is((select body from notifications where user_id = (select b5 from ids) and title = 'Order cancelled'), 'Crop was damaged', 'the buyer is told why');

select * from finish();
rollback;
