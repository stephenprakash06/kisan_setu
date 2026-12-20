-- Phase 7 tests: automatic sold-out, the tightened verification gate, phone numbers, farmer profile edits.
begin;
set local search_path = public, extensions;
select plan(17);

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
  (select id from auth.users where email = 'farmer10@example.com') as f10;
grant select on ids to anon, authenticated;

-- ===== automatic sold out =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select f1 from ids), 'Empty Stock', 0, 'kg', 10, 'AP', 'K') returning status::text) select status from i$$), 'sold_out', 'a new listing with zero stock starts as sold out');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set quantity_available = 0 where farmer_id = (select f1 from ids) and crop_name = 'Tomato' returning status::text) select status from u$$), 'sold_out', 'selling the last stock marks the listing sold out');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set quantity_available = 0, status = 'inactive' where farmer_id = (select f1 from ids) and crop_name = 'Empty Stock' returning status::text) select status from u$$), 'inactive', 'a deliberately inactive listing is left alone');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.products where crop_name = 'Empty Stock' or (crop_name = 'Tomato' and quantity_available = 0)$$), '0', 'sold-out listings are hidden from visitors');

-- ===== tightened gate =====
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select f10 from ids), 'Sneaky Zero', 0, 'kg', 10, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:23514', 'an unverified farmer cannot slip in a zero-stock listing');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district, status) values ((select f10 from ids), 'Sneaky Hidden', 5, 'kg', 10, 'AP', 'K', 'inactive') returning 1) select count(*)::text from i$$), 'ERR:23514', 'an unverified farmer cannot add even an inactive listing');

-- ===== phone numbers =====
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.profile_contacts (profile_id, phone) values ((select f10 from ids), '9000000001') on conflict (profile_id) do update set phone = excluded.phone returning 1) select count(*)::text from i$$), '1', 'a farmer can save their phone number');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.profile_contacts (profile_id, phone) values ((select f10 from ids), '9000000002') on conflict (profile_id) do update set phone = excluded.phone returning 1) select count(*)::text from i$$), '1', 'saving again replaces it');
select is((select phone from profile_contacts where profile_id = (select f10 from ids)), '9000000002', 'the new number is stored');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.profile_contacts (profile_id, phone) values ((select f2 from ids), '9000000003') returning 1) select count(*)::text from i$$), 'ERR:42501', 'nobody can set another person''s phone number');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with u as (update public.profile_contacts set phone = '12345' where profile_id = (select f10 from ids) returning 1) select count(*)::text from u$$), 'ERR:23514', 'a malformed phone number is refused');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with d as (delete from public.profile_contacts where profile_id = (select f10 from ids) returning 1) select count(*)::text from d$$), '1', 'a farmer can remove their phone number');

-- ===== farmer profile edits =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.farmer_profiles set crops = array['Tomato','Chilli'], skills = array['Drip irrigation'], experience_years = 9, availability = 'limited' where profile_id = (select f1 from ids) returning 1) select count(*)::text from u$$), '1', 'a farmer can edit their professional profile');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.farmer_profiles set experience_years = 99 where profile_id = (select f1 from ids) returning 1) select count(*)::text from u$$), 'ERR:23514', 'impossible experience is refused');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.farmer_profiles set bio = 'Hacked' where profile_id = (select f2 from ids) returning 1) select count(*)::text from u$$), '0', 'a farmer cannot edit another farmer''s profile');
select is(pg_temp.q(null, 'anon', $$select availability::text from public.farmer_profiles where profile_id = (select f1 from ids)$$), 'limited', 'the change shows on the public farmer card');

-- ===== get_my_profile =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select (updated_at is not null)::text from public.get_my_profile()$$), 'true', 'get_my_profile returns updated_at');

select * from finish();
rollback;
