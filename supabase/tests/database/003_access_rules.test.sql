-- Phase 6 tests: every access rule is tried from the attacker's side.
-- Each check runs a query AS a real database role (anon or authenticated) with a real user id.
-- Results: a number or text from the query, or ERR:<code> if the database refused (42501 = not allowed).
begin;
set local search_path = public, extensions;
select plan(116);

-- Runs p_sql as p_role, logged in as the user with p_email (NULL = not logged in). Returns the first value or ERR:code.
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

-- An administrator for the tests (real admins are made by hand)
insert into auth.users (id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated', 'rls-admin@example.com', '{}'::jsonb);
insert into profiles (id, role, status, verification, full_name)
values ('00000000-0000-0000-0000-0000000000f1', 'admin', 'active', 'verified', 'RLS Admin');

create temp table ids as select
  (select id from auth.users where email = 'farmer1@example.com') as farmer1,
  (select id from auth.users where email = 'farmer2@example.com') as farmer2,
  (select id from auth.users where email = 'farmer10@example.com') as farmer10,
  (select id from auth.users where email = 'buyer1@example.com') as buyer1,
  (select id from auth.users where email = 'buyer2@example.com') as buyer2,
  (select id from auth.users where email = 'company1@example.com') as company1,
  (select c.id from companies c join auth.users u on u.id = c.owner_id where u.email = 'company1@example.com') as cid1,
  (select p.id from products p join auth.users u on u.id = p.farmer_id where u.email = 'farmer1@example.com' and p.crop_name = 'Tomato') as p_f1,
  (select p.id from products p join auth.users u on u.id = p.farmer_id where u.email = 'farmer2@example.com' order by p.crop_name, p.id limit 1) as p_f2,
  (select p.id from products p join auth.users u on u.id = p.farmer_id where u.email = 'farmer5@example.com' and p.status = 'inactive' limit 1) as p_inactive;
grant select on ids to anon, authenticated;

-- extra rows used by the tests
insert into jobs (company_id, title, description, job_type, state, status)
select cid1, 'Draft only job', 'Private draft', 'seasonal', 'Andhra Pradesh', 'draft' from ids;
insert into product_images (product_id, storage_path, sort_order)
select p_f1, farmer1::text || '/' || p_f1::text || '/a.webp', 0 from ids;
insert into product_images (product_id, storage_path, sort_order)
select p_inactive, (select farmer_id from products where id = p_inactive)::text || '/' || p_inactive::text || '/a.webp', 0 from ids;
insert into audit_logs (actor_id, action, target_table) select farmer1, 'test_entry', 'profiles' from ids;

-- ===== grants and structure =====
select is((select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type <> 'SELECT'), 0::bigint, 'visitors have read-only table access');
select is((select array_agg(table_name::text order by table_name) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type = 'SELECT'), array['farmer_profiles','product_images','products'], 'visitors can read only farmer cards, products and product images (plus listed profile columns)');
select is((select count(*) from pg_tables t where schemaname = 'public' and (has_any_column_privilege('anon', format('%I.%I', schemaname, tablename), 'select,insert,update') or has_any_column_privilege('authenticated', format('%I.%I', schemaname, tablename), 'select,insert,update') or has_table_privilege('authenticated', format('%I.%I', schemaname, tablename), 'delete')) and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)), 0::bigint, 'every table that browser roles can touch has policies');
select ok(not has_table_privilege('authenticated', 'public.products', 'DELETE'), 'products can never be deleted by users');
select is((select count(*) from unnest(array['offers','offer_history','orders','applications','invitations','conversations','verification_requests','audit_logs','notifications','farmer_profiles','buyer_profiles','companies','profiles']) t where has_table_privilege('authenticated', 'public.' || t, 'INSERT')), 0::bigint, 'users cannot insert directly into agreement, governance or profile tables');
select is((select count(*) from unnest(array['id','role','status','verification']) c where has_column_privilege('authenticated', 'public.profiles', c, 'UPDATE')), 0::bigint, 'users have no permission to update role, status or verification (even before the triggers)');
select is((select public from storage.buckets where id = 'verification-docs'), false, 'verification documents bucket is private');
select is((select public from storage.buckets where id = 'product-images'), true, 'product images bucket is public read');

-- ===== visitors (not logged in) =====
select is(pg_temp.q(null, 'anon', $$select (count(*) > 0)::text from public.products$$), 'true', 'visitors can browse products');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.products where status <> 'active'$$), '0', 'visitors never see inactive or removed products');
select is(pg_temp.q(null, 'anon', $$select (count(*) > 0)::text from public.profiles where role = 'farmer'$$), 'true', 'visitors can see farmer cards');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.profiles where role <> 'farmer'$$), '0', 'visitors cannot see buyers, companies or admins');
select is(pg_temp.q(null, 'anon', $$select village from public.profiles limit 1$$), 'ERR:42501', 'visitors cannot read a farmer''s village');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.profile_contacts$$), 'ERR:42501', 'visitors cannot read phone numbers');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.offers$$), 'ERR:42501', 'visitors cannot read offers');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.jobs$$), 'ERR:42501', 'visitors cannot read jobs');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.messages$$), 'ERR:42501', 'visitors cannot read messages');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.companies$$), 'ERR:42501', 'visitors cannot read companies');
select is(pg_temp.q(null, 'anon', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select farmer1 from ids), 'Hack', 1, 'kg', 1, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:42501', 'visitors cannot create products');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.get_my_profile()$$), 'ERR:42501', 'visitors cannot call get_my_profile');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.product_images where product_id = (select p_inactive from ids)$$), '0', 'visitors see no images of hidden products');
select is(pg_temp.q(null, 'anon', $$select (count(*) > 0)::text from public.product_images where product_id = (select p_f1 from ids)$$), 'true', 'visitors see images of active products');

-- ===== profiles: nobody edits another user, nobody edits privileged fields =====

select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set role = 'admin' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), 'ERR:42501', 'a user cannot make themselves admin');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set verification = 'verified' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), 'ERR:42501', 'a user cannot verify themselves');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set status = 'active' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), 'ERR:42501', 'a user cannot change their own status');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set full_name = 'Renamed Farmer' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), '1', 'a user can edit their own name');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set full_name = 'Hacked' where id = (select farmer2 from ids) returning 1) select count(*)::text from u$$), '0', 'a user cannot edit another user''s profile');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set avatar_path = id::text || '/avatar.webp' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), '1', 'a user can set their own picture path');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.profiles set avatar_path = (select farmer2 from ids)::text || '/avatar.webp' where id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), 'ERR:23514', 'a picture path must be the user''s own');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.profile_contacts where profile_id <> (select farmer1 from ids)$$), '0', 'users cannot read other people''s phone numbers');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.profile_contacts where profile_id = (select farmer1 from ids)$$), '1', 'users can read their own phone number');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select (count(*) > 0)::text from public.profiles where role = 'buyer'$$), 'true', 'logged-in users can see other active users');

-- ===== products =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set expected_price = 31 where id = (select p_f1 from ids) returning 1) select count(*)::text from u$$), '1', 'a farmer can edit their own product');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set expected_price = 1 where id = (select p_f2 from ids) returning 1) select count(*)::text from u$$), '0', 'a farmer cannot edit another farmer''s product');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with d as (delete from public.products where id = (select p_f1 from ids) returning 1) select count(*)::text from d$$), 'ERR:42501', 'a farmer cannot delete products');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set status = 'removed' where id = (select p_f1 from ids) returning 1) select count(*)::text from u$$), 'ERR:42501', 'a farmer cannot mark their own product removed');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set farmer_id = (select farmer2 from ids) where id = (select p_f1 from ids) returning 1) select count(*)::text from u$$), 'ERR:42501', 'a product cannot be handed to another farmer');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select farmer2 from ids), 'Fake', 1, 'kg', 1, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:42501', 'a farmer cannot list a product as someone else');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select farmer1 from ids), 'New Crop', 10, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), '1', 'a verified farmer can list a product');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select farmer10 from ids), 'Unverified Crop', 10, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:23514', 'an unverified farmer cannot list a product');
select is(left(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select buyer1 from ids), 'Buyer Crop', 10, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), 4), 'ERR:', 'a buyer cannot list products (refused by the database either way)');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.product_images (product_id, storage_path, sort_order) values ((select p_f1 from ids), (select farmer1 from ids)::text || '/' || (select p_f1 from ids)::text || '/b.webp', 1) returning 1) select count(*)::text from i$$), '1', 'a farmer can add an image to their own product');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.product_images (product_id, storage_path, sort_order) values ((select p_f2 from ids), (select farmer1 from ids)::text || '/' || (select p_f2 from ids)::text || '/c.webp', 1) returning 1) select count(*)::text from i$$), 'ERR:42501', 'a farmer cannot add an image to another farmer''s product');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.product_images (product_id, storage_path, sort_order) values ((select p_f1 from ids), (select farmer2 from ids)::text || '/x/d.webp', 2) returning 1) select count(*)::text from i$$), 'ERR:42501', 'an image path must be in the owner''s folder');

-- ===== offers, orders, history =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select (count(*) > 0)::text from public.offers where farmer_id = (select farmer1 from ids)$$), 'true', 'a farmer sees offers on their own products');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.offers where farmer_id = (select farmer1 from ids)$$), '0', 'another farmer cannot see them');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select (count(*) > 0)::text from public.offers where buyer_id = (select buyer1 from ids)$$), 'true', 'a buyer sees their own offers');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$select count(*)::text from public.offers where buyer_id = (select buyer1 from ids)$$), '0', 'another buyer cannot see private offers');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$select count(*)::text from public.offer_history oh join public.offers o on o.id = oh.offer_id where o.buyer_id = (select buyer1 from ids)$$), '0', 'another buyer cannot see negotiation history');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.orders where farmer_id = (select farmer1 from ids)$$), '0', 'another farmer cannot see orders');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at) values ((select p_f2 from ids), (select farmer2 from ids), (select buyer1 from ids), 1, 1, now() + interval '1 day') returning 1) select count(*)::text from i$$), 'ERR:42501', 'offers cannot be written directly');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with u as (update public.orders set agreed_price_per_unit = 1 returning 1) select count(*)::text from u$$), 'ERR:42501', 'orders cannot be changed directly');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.buyer_profiles where profile_id = (select buyer1 from ids)$$), '1', 'a farmer sees the profile of a buyer they negotiate with');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.buyer_profiles where profile_id = (select buyer1 from ids)$$), '0', 'a farmer does not see other buyers'' profiles');

-- ===== jobs, applications, invitations =====
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select count(*)::text from public.jobs$$), '0', 'buyers cannot see jobs');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.jobs where status <> 'open'$$), '0', 'farmers see only open jobs');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select count(*)::text from public.jobs where status = 'draft'$$), '1', 'a company sees its own drafts');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select count(*)::text from public.jobs where company_id = (select cid1 from ids)$$), '0', 'another company sees nothing of it');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select count(*)::text from public.applications where farmer_id = (select farmer1 from ids)$$), '1', 'a company sees applications to its jobs');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select count(*)::text from public.applications where farmer_id = (select farmer1 from ids)$$), '0', 'another company cannot see them');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.applications where farmer_id = (select farmer1 from ids)$$), '0', 'a farmer cannot see another farmer''s applications');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.applications (job_id, farmer_id) select id, (select farmer1 from ids) from public.jobs limit 1 returning 1) select count(*)::text from i$$), 'ERR:42501', 'applications cannot be written directly');
select is(pg_temp.q('company1@example.com', 'authenticated', $$with u as (update public.applications set status = 'accepted' returning 1) select count(*)::text from u$$), 'ERR:42501', 'hiring status cannot be changed directly');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select count(*)::text from public.invitations$$), '0', 'a company sees only its own invitations');
select is(pg_temp.q('company1@example.com', 'authenticated', $$with u as (update public.companies set name = 'Renamed Co' where id = (select cid1 from ids) returning 1) select count(*)::text from u$$), '1', 'a company can edit its own profile');
select is(pg_temp.q('company2@example.com', 'authenticated', $$with u as (update public.companies set name = 'Hacked Co' where id = (select cid1 from ids) returning 1) select count(*)::text from u$$), '0', 'a company cannot edit another company');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.companies set name = 'Hacked Co' returning 1) select count(*)::text from u$$), '0', 'a farmer cannot edit any company');

-- ===== messages and notifications =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.messages$$), '2', 'participants see their messages');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.messages$$), '0', 'outsiders see no messages');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.conversations$$), '0', 'outsiders see no conversations');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) select id, (select farmer2 from ids), 'intruder' from public.conversations limit 1 returning 1) select count(*)::text from i$$), '0', 'outsiders cannot post into a conversation');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) select c.id, (select buyer1 from ids), 'forged' from public.conversations c limit 1 returning 1) select count(*)::text from i$$), 'ERR:42501', 'nobody can send a message as someone else');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) select c.id, (select farmer1 from ids), 'a real reply' from public.conversations c limit 1 returning 1) select count(*)::text from i$$), '1', 'a participant can send a message');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.messages set body = 'edited' returning 1) select count(*)::text from u$$), 'ERR:42501', 'messages cannot be edited');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with d as (delete from public.messages returning 1) select count(*)::text from d$$), 'ERR:42501', 'messages cannot be deleted');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.notifications where user_id <> (select farmer1 from ids)$$), '0', 'users see only their own notifications');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.notifications set title = 'changed' returning 1) select count(*)::text from u$$), 'ERR:42501', 'notification text cannot be edited');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.notifications set read_at = now() returning 1) select (count(*) >= 1)::text from u$$), 'true', 'users can mark their own notifications read');

-- ===== reports, verification, audit =====
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_product_id, reason) values ((select buyer2 from ids), (select p_f2 from ids), 'spam') returning 1) select count(*)::text from i$$), '1', 'a user can file a report');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_user_id, reason) values ((select buyer2 from ids), (select buyer2 from ids), 'spam') returning 1) select count(*)::text from i$$), 'ERR:42501', 'nobody can report themselves');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select count(*)::text from public.reports where reporter_id = (select buyer2 from ids)$$), '0', 'users cannot read other people''s reports');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select (count(*) >= 1)::text from public.reports where reporter_id = (select buyer2 from ids)$$), 'true', 'admin can read reports');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.verification_requests where profile_id <> (select farmer1 from ids)$$), '0', 'users see only their own verification requests');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select (count(*) > 5)::text from public.verification_requests$$), 'true', 'admin sees the verification queue');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.verification_requests (profile_id, document_type, document_path) values ((select farmer10 from ids), 'land_record', 'x/y') returning 1) select count(*)::text from i$$), 'ERR:42501', 'verification requests are created by a function, not directly');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.audit_logs$$), '0', 'users cannot read the audit log');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select (count(*) >= 1)::text from public.audit_logs$$), 'true', 'admin can read the audit log');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$with i as (insert into public.audit_logs (action, target_table) values ('forged', 'x') returning 1) select count(*)::text from i$$), 'ERR:42501', 'even admins cannot write the audit log directly');

-- ===== admin: reads a lot, writes nothing directly, never reads private messages =====
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select (count(*) > 0)::text from public.products where status <> 'active'$$), 'true', 'admin sees hidden products');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$with u as (update public.products set expected_price = 1 returning 1) select count(*)::text from u$$), '0', 'admin cannot edit products directly');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select count(*)::text from public.messages$$), '0', 'admin cannot read messages directly');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select count(*)::text from public.conversations$$), '0', 'admin cannot read conversations directly');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select count(*)::text from public.profile_contacts$$), '0', 'admin cannot read phone numbers directly');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$with u as (update public.profiles set full_name = 'Admin Edit' where id = (select farmer2 from ids) returning 1) select count(*)::text from u$$), '0', 'admin cannot edit user profiles directly');

-- ===== storage =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('product-images', (select farmer1 from ids)::text || '/p/a.webp') returning 1) select count(*)::text from i$$), '1', 'a farmer can upload into their own product folder');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('product-images', (select farmer2 from ids)::text || '/p/a.webp') returning 1) select count(*)::text from i$$), 'ERR:42501', 'a farmer cannot upload into another farmer''s folder');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('product-images', (select buyer1 from ids)::text || '/p/a.webp') returning 1) select count(*)::text from i$$), 'ERR:42501', 'a buyer cannot upload product images');
select is(pg_temp.q(null, 'anon', $$with i as (insert into storage.objects (bucket_id, name) values ('product-images', 'x/p/a.webp') returning 1) select count(*)::text from i$$), 'ERR:42501', 'visitors cannot upload anything');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('avatars', (select buyer1 from ids)::text || '/avatar.webp') returning 1) select count(*)::text from i$$), '1', 'a user can upload their own avatar');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('avatars', (select buyer1 from ids)::text || '/evil.png') returning 1) select count(*)::text from i$$), 'ERR:42501', 'an avatar must use the fixed file name');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('avatars', (select farmer1 from ids)::text || '/avatar.webp') returning 1) select count(*)::text from i$$), 'ERR:42501', 'nobody can overwrite another user''s avatar');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('verification-docs', (select farmer1 from ids)::text || '/proof.pdf') returning 1) select count(*)::text from i$$), '1', 'a farmer can upload a verification document');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('verification-docs', (select buyer1 from ids)::text || '/proof.pdf') returning 1) select count(*)::text from i$$), 'ERR:42501', 'buyers have no verification to submit');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from storage.objects where bucket_id = 'verification-docs'$$), '1', 'the owner can read their verification document');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from storage.objects where bucket_id = 'verification-docs'$$), '0', 'other users cannot read it');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from storage.objects where bucket_id = 'verification-docs'$$), '0', 'visitors cannot read it');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$select count(*)::text from storage.objects where bucket_id = 'verification-docs'$$), '1', 'admin can read it');
do $$ begin perform set_config('storage.allow_delete_query', 'true', true); end $$;
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with d as (delete from storage.objects where bucket_id = 'verification-docs' returning 1) select count(*)::text from d$$), '0', 'the owner cannot delete a submitted document');
select is(pg_temp.q('rls-admin@example.com', 'authenticated', $$with d as (delete from storage.objects where bucket_id = 'verification-docs' returning 1) select count(*)::text from d$$), '1', 'admin can delete it after a decision');

-- ===== suspension (run last: it changes accounts) =====
update profiles set status = 'suspended' where id = (select farmer1 from ids);
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select farmer1 from ids), 'Suspended Crop', 1, 'kg', 1, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:42501', 'a suspended farmer cannot list products');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set expected_price = 40 where farmer_id = (select farmer1 from ids) returning 1) select count(*)::text from u$$), '0', 'a suspended farmer cannot edit products');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) select id, (select farmer1 from ids), 'still here' from public.conversations limit 1 returning 1) select count(*)::text from i$$), 'ERR:42501', 'a suspended user cannot send messages');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.profiles where id <> (select farmer1 from ids)$$), '0', 'a suspended user cannot browse other accounts');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select status::text from public.get_my_profile()$$), 'suspended', 'a suspended user can still learn their own status');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.products where farmer_id = (select farmer1 from ids)$$), '0', 'a suspended farmer''s products vanish from public browsing');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.profiles where id = (select farmer1 from ids)$$), '0', 'a suspended farmer vanishes from public farmer cards');

select * from finish();
rollback;
