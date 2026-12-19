-- Phase 5 database tests (pgTAP). Run with: npm run db:test
-- Everything runs inside a transaction and is rolled back.
begin;
set local search_path = public, extensions;
select plan(42);

-- Ids used below
create temp table ids as select
  '00000000-0000-0000-0000-0000000000a1'::uuid as farmer, '00000000-0000-0000-0000-0000000000a2'::uuid as farmer2,
  '00000000-0000-0000-0000-0000000000b1'::uuid as buyer,  '00000000-0000-0000-0000-0000000000b2'::uuid as buyer2,
  '00000000-0000-0000-0000-0000000000c1'::uuid as company,'00000000-0000-0000-0000-0000000000d1'::uuid as sneaky,
  '00000000-0000-0000-0000-0000000000d2'::uuid as nometa, '00000000-0000-0000-0000-0000000000d3'::uuid as badcase,
  '00000000-0000-0000-0000-0000000000d4'::uuid as shortname;

insert into auth.users (id, aud, role, email, raw_user_meta_data)
select farmer,  'authenticated','authenticated','tf1@example.com', '{"role":"farmer","full_name":"Test Farmer"}'::jsonb from ids union all
select farmer2, 'authenticated','authenticated','tf2@example.com', '{"role":"farmer","full_name":"Test Farmer Two"}'::jsonb from ids union all
select buyer,   'authenticated','authenticated','tb1@example.com', '{"role":"buyer","full_name":"Test Buyer"}'::jsonb from ids union all
select buyer2,  'authenticated','authenticated','tb2@example.com', '{"role":"buyer","full_name":"Test Buyer Two"}'::jsonb from ids union all
select company, 'authenticated','authenticated','tc1@example.com', '{"role":"company","full_name":"Test Contact","company_name":"Test Agro Ltd"}'::jsonb from ids union all
select sneaky,  'authenticated','authenticated','sneaky@example.com', '{"role":"admin","full_name":"Sneaky Admin"}'::jsonb from ids union all
select nometa,  'authenticated','authenticated','nometa@example.com', '{}'::jsonb from ids union all
select badcase, 'authenticated','authenticated','badcase@example.com', '{"role":"Farmer","full_name":"Bad Case"}'::jsonb from ids union all
select shortname,'authenticated','authenticated','abcdef@example.com', '{"role":"buyer","full_name":"x"}'::jsonb from ids;

-- Structure and baseline security
select tables_are('public', array['profiles','profile_contacts','farmer_profiles','buyer_profiles','companies',
  'verification_requests','products','product_images','offers','offer_history','orders','jobs','applications',
  'invitations','conversations','messages','notifications','reports','audit_logs'], 'exactly the 19 planned tables exist');
select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0::bigint, 'RLS is enabled on every public table');
select is(public.health(), 'ok', 'health check answers');
select ok(has_function_privilege('anon', 'public.health()', 'execute'), 'anonymous visitors can call health');
select ok(not has_function_privilege('anon', 'public.handle_new_user()', 'execute'), 'anonymous visitors cannot call the signup function');
select ok(not has_function_privilege('authenticated', 'public.messages_after_insert()', 'execute'), 'logged-in users cannot call internal trigger functions');

-- Signup rule
select is((select role::text from profiles where id = (select farmer from ids)), 'farmer', 'farmer signup creates a farmer profile');
select ok(exists (select 1 from farmer_profiles where profile_id = (select farmer from ids)), 'farmer signup creates the farmer row');
select ok(exists (select 1 from buyer_profiles where profile_id = (select buyer from ids)), 'buyer signup creates the buyer row');
select is((select name from companies where owner_id = (select company from ids)), 'Test Agro Ltd', 'company signup creates the company with its name');
select is((select count(*) from profiles where id = (select sneaky from ids)), 0::bigint, 'signup data naming admin creates NO profile');
select is((select count(*) from profiles where id = (select nometa from ids)), 0::bigint, 'signup without a role creates NO profile');
select is((select count(*) from profiles where id = (select badcase from ids)), 0::bigint, 'a misspelt role creates NO profile');
select is((select full_name from profiles where id = (select shortname from ids)), 'abcdef', 'a too-short name falls back to the email name');
select is((select verification::text from profiles where id = (select farmer from ids)), 'unverified', 'new accounts start unverified');

-- Role integrity
select throws_ok($$update profiles set role = 'admin' where id = (select farmer from ids)$$, '42501', null, 'a role can never change');
select throws_ok($$insert into farmer_profiles (profile_id) values ((select buyer2 from ids))$$, null, null, 'a farmer row cannot belong to a buyer profile (duplicate or mismatch)');
select throws_ok($$insert into companies (owner_id, name) values ((select farmer2 from ids), 'Not Allowed')$$, '23514', null, 'a company row cannot belong to a farmer profile');

-- Verification gate
select throws_ok($$insert into products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district)
  values ((select farmer from ids), 'Tomato', 100, 'kg', 30, 'Andhra Pradesh', 'Kurnool')$$, '23514', null, 'an unverified farmer cannot list a product');
update profiles set verification = 'verified' where id in (select farmer from ids union select farmer2 from ids);
select lives_ok($$insert into products (id, farmer_id, crop_name, quantity_available, unit, expected_price, state, district)
  values ('10000000-0000-0000-0000-000000000001', (select farmer from ids), 'Tomato', 100, 'kg', 30, 'Andhra Pradesh', 'Kurnool')$$, 'a verified farmer can list a product');
select throws_ok($$insert into jobs (company_id, title, description, job_type, state, status)
  values ((select id from companies where owner_id = (select company from ids)), 'Open job title', 'Text', 'seasonal', 'Andhra Pradesh', 'open')$$, '23514', null, 'an unverified company cannot publish a job');
select lives_ok($$insert into jobs (company_id, title, description, job_type, state)
  values ((select id from companies where owner_id = (select company from ids)), 'Draft job title', 'Text', 'seasonal', 'Andhra Pradesh')$$, 'an unverified company can save a draft job');

-- Constraints
select throws_ok($$update profiles set avatar_path = 'someone-else/avatar.webp' where id = (select farmer from ids)$$, '23514', null, 'avatar path must be the owner folder');
select lives_ok($$update profiles set avatar_path = id::text || '/avatar.webp' where id = (select farmer from ids)$$, 'avatar path in the owner folder is accepted');
select throws_ok($$insert into product_images (product_id, storage_path, sort_order)
  values ('10000000-0000-0000-0000-000000000001', 'x/y/z.webp', 3)$$, '23514', null, 'a fourth image is rejected');
select throws_ok($$insert into verification_requests (profile_id, document_type, registration_type, registration_number)
  values ((select company from ids), 'gst_certificate', 'gst', 'NOT-A-GSTIN')$$, '23514', null, 'a badly formatted GST number is rejected');
insert into verification_requests (profile_id, document_type, document_path) values ((select farmer2 from ids), 'land_record', 'p/1');
select throws_ok($$insert into verification_requests (profile_id, document_type, document_path)
  values ((select farmer2 from ids), 'land_record', 'p/2')$$, '23505', null, 'only one pending verification request per profile');
select throws_ok($$insert into reports (reporter_id, reason) values ((select buyer from ids), 'spam')$$, '23514', null, 'a report needs a target');
select throws_ok($$insert into reports (reporter_id, reported_user_id, reported_product_id, reason)
  values ((select buyer from ids), (select farmer from ids), '10000000-0000-0000-0000-000000000001', 'spam')$$, '23514', null, 'a report cannot have two targets');

-- Negotiation integrity
insert into offers (id, product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', (select farmer from ids), (select buyer from ids), 50, 25, now() + interval '7 days');
select throws_ok($$insert into offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at)
  values ('10000000-0000-0000-0000-000000000001', (select farmer2 from ids), (select buyer2 from ids), 5, 25, now() + interval '7 days')$$, '23503', null, 'an offer cannot name a farmer who does not own the product');
select throws_ok($$insert into offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at)
  values ('10000000-0000-0000-0000-000000000001', (select farmer from ids), (select buyer from ids), 5, 25, now() + interval '7 days')$$, '23505', null, 'one open negotiation per buyer and product');
select throws_ok($$insert into orders (offer_id, product_id, farmer_id, buyer_id, quantity, agreed_price_per_unit)
  values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', (select farmer from ids), (select buyer2 from ids), 50, 25)$$, '23503', null, 'an order must match its offer exactly');
select throws_ok($$update products set crop_name = 'Potato' where id = '10000000-0000-0000-0000-000000000001'$$, '23514', null, 'crop name is locked once an offer exists');
select throws_ok($$insert into offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, expires_at)
  values ('10000000-0000-0000-0000-000000000001', (select farmer from ids), (select buyer2 from ids), 5, 0, now() + interval '7 days')$$, '23514', null, 'a zero price is rejected');

-- Append-only tables
insert into offer_history (offer_id, actor_id, action, quantity, price_per_unit) values ('20000000-0000-0000-0000-000000000001', (select buyer from ids), 'offer', 50, 25);
select throws_ok($$update offer_history set price_per_unit = 1$$, '42501', null, 'negotiation history cannot be edited');
select throws_ok($$delete from offer_history$$, '42501', null, 'negotiation history cannot be deleted');
insert into audit_logs (actor_id, action, target_table) values ((select farmer from ids), 'test', 'profiles');
select throws_ok($$update audit_logs set action = 'changed'$$, '42501', null, 'audit log cannot be edited');
select throws_ok($$delete from audit_logs$$, '42501', null, 'audit log cannot be deleted');

-- Messaging
insert into conversations (id, participant_a, participant_b)
select '30000000-0000-0000-0000-000000000001', least(farmer, buyer), greatest(farmer, buyer) from ids;
select throws_ok($$insert into messages (conversation_id, sender_id, body)
  values ('30000000-0000-0000-0000-000000000001', (select farmer2 from ids), 'I am an outsider')$$, '42501', null, 'a non-participant cannot send a message');
select lives_ok($$insert into messages (conversation_id, sender_id, body)
  values ('30000000-0000-0000-0000-000000000001', (select buyer from ids), 'Hello')$$, 'a participant can send a message');
select is((select count(*) from notifications where user_id = (select farmer from ids) and type = 'message_received'), 1::bigint, 'the other participant is notified once');
select throws_ok($$insert into conversations (participant_a, participant_b) select buyer, buyer from ids$$, '23514', null, 'a conversation needs two different ordered participants');

select * from finish();
rollback;
