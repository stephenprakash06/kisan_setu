-- Phase 6b tests: the verification process end to end, tried from every side.
begin;
set local search_path = public, extensions;
select plan(54);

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

insert into auth.users (id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated', 'ver-admin@example.com', '{}'::jsonb);
insert into profiles (id, role, status, verification, full_name)
values ('00000000-0000-0000-0000-0000000000f1', 'admin', 'active', 'verified', 'Verification Admin');

create temp table ids as select
  (select id from auth.users where email = 'farmer10@example.com') as f10,
  (select id from auth.users where email = 'farmer1@example.com') as f1,
  (select id from auth.users where email = 'buyer1@example.com') as b1,
  (select id from auth.users where email = 'company5@example.com') as c5,
  (select id from auth.users where email = 'company1@example.com') as c1;
grant select on ids to anon, authenticated;

-- ===== permissions =====
select ok(not has_function_privilege('anon', 'public.request_verification(text,text,public.reg_type,text)', 'execute'), 'visitors cannot call request_verification');
select ok(not has_function_privilege('anon', 'public.admin_decide_verification(uuid,boolean,text)', 'execute'), 'visitors cannot call admin_decide_verification');
select ok(has_function_privilege('authenticated', 'public.request_verification(text,text,public.reg_type,text)', 'execute'), 'logged-in users can call request_verification');

-- ===== farmer submits =====
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('land_record', (select f10 from ids)::text || '/proof.pdf')::text$$), 'ERR:23514', 'a request is refused until the file is really uploaded');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('verification-docs', (select f10 from ids)::text || '/proof.pdf') returning 1) select count(*)::text from i$$), '1', 'the farmer uploads the proof file');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('land_record', (select c5 from ids)::text || '/proof.pdf')::text$$), 'ERR:23514', 'the file must be in the requester''s own folder');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select f10 from ids)::text || '/proof.pdf')::text$$), 'ERR:23514', 'a farmer cannot use a company document type');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('land_record', (select f10 from ids)::text || '/proof.pdf', 'gst', '37AAAAA0000A1Z5')::text$$), 'ERR:23514', 'a farmer gives no registration number');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.request_verification('land_record', (select b1 from ids)::text || '/proof.pdf')::text$$), 'ERR:42501', 'buyers cannot request verification');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.request_verification('land_record', (select f1 from ids)::text || '/proof.pdf')::text$$), 'ERR:23514', 'an already verified farmer cannot request again');
select ok(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('land_record', (select f10 from ids)::text || '/proof.pdf')::text$$) !~ '^ERR', 'a valid farmer request is accepted');
select is((select verification::text from profiles where id = (select f10 from ids)), 'pending', 'the farmer is now under review');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.request_verification('land_record', (select f10 from ids)::text || '/proof.pdf')::text$$), 'ERR:23514', 'a second request while one is pending is refused');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select f10 from ids), 'Early Crop', 5, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:23514', 'a pending farmer still cannot list products');

-- ===== company rules =====
select is(pg_temp.q('company5@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('verification-docs', (select c5 from ids)::text || '/cert.pdf') returning 1) select count(*)::text from i$$), '1', 'the company uploads its certificate');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select c5 from ids)::text || '/cert.pdf')::text$$), 'ERR:23514', 'a company must give a registration type and number');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select c5 from ids)::text || '/cert.pdf', 'udyam', 'UDYAM-AP-01-0000001')::text$$), 'ERR:23514', 'the registration type must match the certificate');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('land_record', (select c5 from ids)::text || '/cert.pdf', 'gst', '37BBBBB0000B1Z5')::text$$), 'ERR:23514', 'a company cannot use a farmer document type');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select c5 from ids)::text || '/cert.pdf', 'gst', 'NOT-A-GSTIN')::text$$), 'ERR:23514', 'a badly formatted registration number is refused');
select ok(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select c5 from ids)::text || '/cert.pdf', 'gst', '37BBBBB0000B1Z5')::text$$) !~ '^ERR', 'a rejected company can resubmit');

-- ===== admin queue =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.admin_verification_queue()$$), 'ERR:42501', 'only admins can open the queue');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select (count(*) >= 3)::text from public.admin_verification_queue()$$), 'true', 'the admin sees pending requests');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select company_name from public.admin_verification_queue() where profile_id = (select c5 from ids)$$), 'Demo Agro Company 5', 'the queue shows the company name');

-- ===== decisions =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.admin_decide_verification((select id from public.verification_requests where profile_id = (select f10 from ids) and status = 'pending'), true)$$), 'ERR:42501', 'a non-admin cannot approve');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_decide_verification((select id from public.verification_requests where profile_id = (select c5 from ids) and status = 'pending'), false)$$), 'ERR:23514', 'rejecting needs a reason');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_decide_verification((select id from public.verification_requests where profile_id = (select f10 from ids) and status = 'pending'), true)$$), (select f10::text from ids) || '/proof.pdf', 'approval returns the proof path so the file can be deleted');
select is((select verification::text from profiles where id = (select f10 from ids)), 'verified', 'the farmer is verified');
select is((select status from verification_requests where profile_id = (select f10 from ids) and status <> 'pending' order by created_at desc limit 1), 'verified', 'the request is marked verified');
select is((select count(*) from notifications where user_id = (select f10 from ids) and type = 'verification_decision' and title = 'Verification approved'), 1::bigint, 'the farmer is notified');
select is((select count(*) from audit_logs where action = 'verification_approved' and actor_id = '00000000-0000-0000-0000-0000000000f1'), 1::bigint, 'the approval is in the audit log');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_decide_verification((select id from public.verification_requests where profile_id = (select f10 from ids) order by created_at desc limit 1), true)$$), 'ERR:23514', 'a decided request cannot be decided again');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select f10 from ids), 'Now Allowed', 5, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), '1', 'END TO END: the approved farmer can now list a product');

select ok(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_decide_verification((select id from public.verification_requests where profile_id = (select c5 from ids) and status = 'pending'), false, 'Certificate does not match the company name.')$$) ~ '/cert.pdf$', 'rejection with a reason works');
select is((select verification::text from profiles where id = (select c5 from ids)), 'rejected', 'the company is marked rejected');
select is((select reject_reason from verification_requests where profile_id = (select c5 from ids) and status = 'rejected' order by created_at desc limit 1), 'Certificate does not match the company name.', 'the reason is saved');
select is((select body from notifications where user_id = (select c5 from ids) and title = 'Verification rejected' order by created_at desc limit 1), 'Certificate does not match the company name.', 'the company is told why');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select reject_reason from public.verification_requests where reject_reason like 'Certificate does not match the company name.' limit 1$$), 'Certificate does not match the company name.', 'the company can read the reason on its own request');

-- ===== rate limit: 3 requests in 30 days =====
insert into verification_requests (profile_id, document_type, registration_type, registration_number, status, reject_reason)
select c5, 'gst_certificate', 'gst', '37BBBBB0000B1Z5', 'rejected', 'earlier' from ids;
select is(pg_temp.q('company5@example.com', 'authenticated', $$with i as (insert into storage.objects (bucket_id, name) values ('verification-docs', (select c5 from ids)::text || '/cert2.pdf') returning 1) select count(*)::text from i$$), '1', 'the company uploads another file');
select is(pg_temp.q('company5@example.com', 'authenticated', $$select public.request_verification('gst_certificate', (select c5 from ids)::text || '/cert2.pdf', 'gst', '37BBBBB0000B1Z5')::text$$), 'ERR:54000', 'a fourth request within 30 days is refused');

-- ===== file deletion bookkeeping =====
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select (count(*) >= 2)::text from public.admin_undeleted_documents()$$), 'true', 'decided requests with files left are listed for cleanup');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.admin_undeleted_documents()$$), 'ERR:42501', 'only admins see the cleanup list');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_mark_document_deleted((select id from public.verification_requests where profile_id = (select f10 from ids) and status = 'verified'))::text$$), '', 'the admin marks the file as deleted');
select is((select document_path from verification_requests where profile_id = (select f10 from ids) and status = 'verified'), null, 'the stored path is cleared');
select ok((select document_deleted_at is not null from verification_requests where profile_id = (select f10 from ids) and status = 'verified'), 'the deletion time is recorded');
select is((select count(*) from audit_logs where action = 'verification_document_deleted'), 1::bigint, 'the deletion is in the audit log');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_mark_document_deleted((select id from public.verification_requests where profile_id = (select c5 from ids) and status = 'rejected' order by created_at desc limit 1))::text$$), '', 'marking a request with no file left is harmless');

-- ===== revoking a badge =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.admin_revoke_verification((select f10 from ids), 'test')::text$$), 'ERR:42501', 'a non-admin cannot remove a badge');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_revoke_verification((select f10 from ids), '')::text$$), 'ERR:23514', 'removing a badge needs a reason');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_revoke_verification((select f10 from ids), 'Listing was fraudulent.')::text$$), '', 'the admin removes the badge');
select is((select verification::text from profiles where id = (select f10 from ids)), 'unverified', 'the account is unverified again');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$with i as (insert into public.products (farmer_id, crop_name, quantity_available, unit, expected_price, state, district) values ((select f10 from ids), 'After Revoke', 5, 'kg', 5, 'AP', 'K') returning 1) select count(*)::text from i$$), 'ERR:23514', 'new listings are blocked after revoking');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.products where crop_name = 'Now Allowed'$$), '1', 'existing listings stay visible after revoking');
select is(pg_temp.q('ver-admin@example.com', 'authenticated', $$select public.admin_revoke_verification((select b1 from ids), 'not verified anyway')::text$$), 'ERR:23514', 'only verified accounts can be revoked');
select is((select count(*) from audit_logs where action = 'verification_revoked'), 1::bigint, 'the revocation is in the audit log');

select * from finish();
rollback;
