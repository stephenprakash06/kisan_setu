-- Phase 11 tests: admin actions, logged access to private data, reports.
begin;
set local search_path = public, extensions;
select plan(55);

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
values ('00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated', 'adm@example.com', '{}'::jsonb),
       ('00000000-0000-0000-0000-0000000000f2', 'authenticated', 'authenticated', 'adm2@example.com', '{}'::jsonb);
insert into profiles (id, role, status, verification, full_name)
values ('00000000-0000-0000-0000-0000000000f1', 'admin', 'active', 'verified', 'Admin One'),
       ('00000000-0000-0000-0000-0000000000f2', 'admin', 'active', 'verified', 'Admin Two');

create temp table ids as select
  (select id from auth.users where email = 'farmer1@example.com') as f1,
  (select id from auth.users where email = 'farmer2@example.com') as f2,
  (select id from auth.users where email = 'buyer1@example.com') as b1,
  (select p.id from products p join auth.users u on u.id = p.farmer_id where u.email = 'farmer1@example.com' and p.crop_name = 'Tomato') as p1,
  (select j.id from jobs j join companies c on c.id = j.company_id join auth.users u on u.id = c.owner_id where u.email = 'company1@example.com' and j.status = 'open' limit 1) as job1,
  (select c.id from conversations c limit 1) as conv;
grant select on ids to anon, authenticated;
create temp table st (name text primary key, id uuid);
grant select on st to anon, authenticated;

-- ===== only admins =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.admin_dashboard_stats()::text$$), 'ERR:42501', 'a farmer cannot read admin statistics');
select is(pg_temp.q(null, 'anon', $$select public.admin_dashboard_stats()::text$$), 'ERR:42501', 'visitors cannot either');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.admin_list_users()$$), 'ERR:42501', 'a farmer cannot list users');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.admin_set_account_status((select f1 from ids), 'suspended', 'because')::text$$), 'ERR:42501', 'a buyer cannot suspend anyone');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.admin_get_contact((select f1 from ids))$$), 'ERR:42501', 'a buyer cannot read phone numbers');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select count(*)::text from public.admin_read_conversation((select conv from ids))$$), 'ERR:42501', 'a buyer cannot read conversations through the admin function');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.log_admin('x', 'y', null)::text$$), 'ERR:42501', 'nobody can write the audit log directly through the helper');

-- ===== overview and users =====
select is(pg_temp.q('adm@example.com', 'authenticated', $$select (public.admin_dashboard_stats()->>'farmers')$$), '10', 'farmers are counted');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select (public.admin_dashboard_stats()->>'companies')$$), '5', 'companies are counted');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select max(total_count)::text from public.admin_list_users(p_role => 'buyer')$$), '6', 'users can be filtered by role');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select email from public.admin_list_users(p_search => 'farmer10@')$$), 'farmer10@example.com', 'search by email works');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select count(*)::text from public.admin_list_users(p_search => '%')$$), '0', 'a % is not a wildcard');

-- ===== suspension =====
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status((select f1 from ids), 'suspended', '')::text$$), 'ERR:23514', 'suspending needs a reason');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000f2', 'suspended', 'test reason')::text$$), 'ERR:23514', 'another admin cannot be suspended');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000f1', 'suspended', 'test reason')::text$$), 'ERR:23514', 'nor can an admin suspend themselves');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status((select f1 from ids), 'suspended', 'Fraud reports')::text$$), '', 'the admin suspends a farmer');
select is((select status::text from profiles where id = (select f1 from ids)), 'suspended', 'the account is suspended');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.products where farmer_id = (select f1 from ids)$$), '0', 'their listings vanish from public browsing');
select is((select count(*) from audit_logs where action = 'account_suspended' and target_id = (select f1 from ids) and details->>'reason' = 'Fraud reports'), 1::bigint, 'it is in the audit log with the reason');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status((select f1 from ids), 'suspended', 'again')::text$$), 'ERR:23514', 'it cannot be suspended twice');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_set_account_status((select f1 from ids), 'active')::text$$), '', 'and reactivated');
select is((select status::text from profiles where id = (select f1 from ids)), 'active', 'the account is active again');

-- ===== removing content =====
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_product((select p1 from ids), 'x')::text$$), 'ERR:23514', 'removing needs a real reason');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_product((select p1 from ids), 'Misleading listing')::text$$), '', 'the admin removes a listing');
select is((select status::text from products where id = (select p1 from ids)), 'removed', 'it is marked removed');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$with u as (update public.products set status = 'active' where id = (select p1 from ids) returning 1) select count(*)::text from u$$), '0', 'the farmer cannot bring it back');
select is((select count(*) from notifications where user_id = (select f1 from ids) and title = 'Listing removed'), 1::bigint, 'the farmer is told');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_product((select p1 from ids), 'again please')::text$$), 'ERR:23514', 'it cannot be removed twice');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_job((select job1 from ids), 'Fake job')::text$$), '', 'the admin removes a job');
select is((select status::text from jobs where id = (select job1 from ids)), 'removed', 'the job is removed');
select is(pg_temp.q('company1@example.com', 'authenticated', $$with u as (update public.jobs set status = 'open' where id = (select job1 from ids) returning 1) select count(*)::text from u$$), '0', 'the company cannot reopen it');
select is((select count(*) from audit_logs where action in ('product_removed', 'job_removed')), 2::bigint, 'both removals are logged');

-- ===== pictures =====
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_avatar((select f2 from ids), 'Not allowed')$$), 'ERR:23514', 'there is nothing to remove without a picture');
update profiles set avatar_path = id::text || '/avatar.webp' where id = (select f2 from ids);
insert into storage.objects (bucket_id, name) select 'avatars', f2::text || '/avatar.webp' from ids;
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_remove_avatar((select f2 from ids), 'Offensive picture')$$), (select f2::text from ids) || '/avatar.webp', 'the admin clears it and gets the file path');
select is((select avatar_path from profiles where id = (select f2 from ids)), null, 'the path is cleared');
do $$ begin perform set_config('storage.allow_delete_query', 'true', true); end $$;
select is(pg_temp.q('adm@example.com', 'authenticated', $$with d as (delete from storage.objects where bucket_id = 'avatars' and name = (select f2 from ids)::text || '/avatar.webp' returning 1) select count(*)::text from d$$), '1', 'the admin can delete the picture file');

-- ===== private data is logged =====
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_get_contact((select f1 from ids))$$), '6000000001', 'the admin can look up a phone number');
select is((select count(*) from audit_logs where action = 'phone_viewed' and target_id = (select f1 from ids)), 1::bigint, 'the look-up is logged');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select count(*)::text from public.admin_list_conversations((select f1 from ids))$$), '1', 'the admin can list a user''s conversations');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select (count(*) >= 2)::text from public.admin_read_conversation((select conv from ids))$$), 'true', 'and read one');
select is((select count(*) from audit_logs where action in ('messages_read', 'conversations_listed')), 2::bigint, 'both looks are logged');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select count(*)::text from public.messages$$), '0', 'direct reading of messages is still impossible');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select (count(*) > 0)::text from public.admin_list_offers()$$), 'true', 'negotiations are visible');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select (count(*) > 0)::text from public.admin_list_orders()$$), 'true', 'orders are visible');

-- ===== reports =====
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_user_id, reason, details) values ((select b1 from ids), (select f2 from ids), 'fraud', 'Asked for money outside the app') returning 1) select count(*)::text from i$$), '1', 'a buyer reports a user');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_user_id, reason) values ((select b1 from ids), (select f2 from ids), 'spam') returning 1) select count(*)::text from i$$), 'ERR:23505', 'the same target cannot be reported twice while open');
insert into st select 'r1', id from reports where reporter_id = (select b1 from ids) and reported_user_id = (select f2 from ids);
select is(pg_temp.q('adm@example.com', 'authenticated', $$select reporter_name || '|' || target_type || '|' || target_label from public.admin_list_reports() where report_id = (select id from st where name = 'r1')$$), 'Demo Buyer 1|user|Demo Farmer 2', 'the admin sees who reported whom');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select count(*)::text from public.admin_list_reports()$$), 'ERR:42501', 'users cannot list reports');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_resolve_report((select id from st where name = 'r1'), 'investigating')::text$$), '', 'the admin starts looking');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_resolve_report((select id from st where name = 'r1'), 'resolved')::text$$), 'ERR:23514', 'closing needs a note');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_resolve_report((select id from st where name = 'r1'), 'resolved', 'Warned the user')::text$$), '', 'the admin resolves it');
select is((select status::text || ' ' || resolution_note || ' ' || (resolved_by is not null)::text from reports where id = (select id from st where name = 'r1')), 'resolved Warned the user true', 'the result is recorded');
select is(pg_temp.q('adm@example.com', 'authenticated', $$select public.admin_resolve_report((select id from st where name = 'r1'), 'dismissed', 'changed mind')::text$$), 'ERR:23514', 'a closed report stays closed');
select ok(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_user_id, reason) values ((select b1 from ids), (select f2 from ids), 'spam') returning 1) select count(*)::text from i$$) = '1', 'after it is closed the target can be reported again');
insert into reports (reporter_id, reported_product_id, reason)
select (select b1 from ids), p.id, 'spam' from products p where p.id <> (select p1 from ids) order by p.id limit 8;
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.reports (reporter_id, reported_job_id, reason) select (select b1 from ids), (select job1 from ids), 'spam' returning 1) select count(*)::text from i$$), 'ERR:54000', 'at most 10 reports a day');

select * from finish();
rollback;
