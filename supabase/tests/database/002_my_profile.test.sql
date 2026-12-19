-- Phase 5b: get_my_profile returns only the caller's own account state.
begin;
set local search_path = public, extensions;
select plan(6);

insert into auth.users (id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'authenticated', 'authenticated', 'mp1@example.com', '{"role":"farmer","full_name":"My Profile Farmer"}'::jsonb),
  ('00000000-0000-0000-0000-0000000000e2', 'authenticated', 'authenticated', 'mp2@example.com', '{"role":"buyer","full_name":"Other Buyer"}'::jsonb),
  ('00000000-0000-0000-0000-0000000000e3', 'authenticated', 'authenticated', 'mp3@example.com', '{}'::jsonb);

create temp table cap (who text, role text, n bigint, other_visible bigint);
grant all on cap to anon, authenticated;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
insert into cap select 'farmer', (select role::text from public.get_my_profile()), (select count(*) from public.get_my_profile()),
  (select count(*) from public.get_my_profile() where id = '00000000-0000-0000-0000-0000000000e2');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e3';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}';
insert into cap select 'noprofile', null, (select count(*) from public.get_my_profile()), 0;
reset role;

select is((select role from cap where who = 'farmer'), 'farmer', 'a farmer sees their own role');
select is((select n from cap where who = 'farmer'), 1::bigint, 'only one row comes back');
select is((select other_visible from cap where who = 'farmer'), 0::bigint, 'another user is never returned');
select is((select n from cap where who = 'noprofile'), 0::bigint, 'a login without a profile gets nothing');
select ok(not has_function_privilege('anon', 'public.get_my_profile()', 'execute'), 'anonymous visitors cannot call it');
select ok(has_function_privilege('authenticated', 'public.get_my_profile()', 'execute'), 'logged-in users can call it');

select * from finish();
rollback;
