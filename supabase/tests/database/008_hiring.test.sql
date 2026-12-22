-- Phase 9 tests: applications, company decisions, positions, invitations, lists and farmer search.
begin;
set local search_path = public, extensions;
select plan(109);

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
  (select id from auth.users where email = 'farmer4@example.com') as f4,
  (select id from auth.users where email = 'farmer5@example.com') as f5,
  (select id from auth.users where email = 'farmer6@example.com') as f6,
  (select id from auth.users where email = 'farmer8@example.com') as f8,
  (select id from auth.users where email = 'farmer9@example.com') as f9,
  (select id from auth.users where email = 'farmer10@example.com') as f10,
  (select id from auth.users where email = 'buyer1@example.com') as b1,
  (select id from auth.users where email = 'company1@example.com') as c1u,
  (select id from auth.users where email = 'company2@example.com') as c2u,
  (select c.id from companies c join auth.users u on u.id = c.owner_id where u.email = 'company1@example.com') as cid1,
  (select c.id from companies c join auth.users u on u.id = c.owner_id where u.email = 'company2@example.com') as cid2,
  gen_random_uuid() as jA, gen_random_uuid() as jB, gen_random_uuid() as jC, gen_random_uuid() as jD, gen_random_uuid() as jE,
  gen_random_uuid() as jF, gen_random_uuid() as jG, gen_random_uuid() as jfake;
grant select on ids to anon, authenticated;
create temp table st (name text primary key, id uuid);
grant select on st to anon, authenticated;

insert into jobs (id, company_id, title, description, job_type, state, status, openings)
select jA, cid1, 'Job A one opening', 'text', 'seasonal', 'Andhra Pradesh', 'open', 1 from ids;
insert into jobs (id, company_id, title, description, job_type, state, status, openings)
select jB, cid1, 'Job B two openings', 'text', 'contract', 'Andhra Pradesh', 'open', 2 from ids;
insert into jobs (id, company_id, title, description, job_type, state, status)
select jC, cid1, 'Job C draft only', 'text', 'seasonal', 'Andhra Pradesh', 'draft' from ids;
insert into jobs (id, company_id, title, description, job_type, state, status)
select jD, cid2, 'Job D other company', 'text', 'seasonal', 'Andhra Pradesh', 'open' from ids;
insert into jobs (id, company_id, title, description, job_type, state, status, application_deadline)
select jE, cid1, 'Job E past deadline', 'text', 'seasonal', 'Andhra Pradesh', 'open', current_date - 1 from ids;
insert into jobs (id, company_id, title, description, job_type, state, status, openings)
select jF, cid1, 'Job F for invitations', 'text', 'seasonal', 'Andhra Pradesh', 'open', 5 from ids;
insert into jobs (id, company_id, title, description, job_type, state, status, openings)
select jG, cid1, 'Job G last place', 'text', 'seasonal', 'Andhra Pradesh', 'open', 1 from ids;

-- ===== applying =====
select is(pg_temp.q(null, 'anon', $$select public.apply_to_job((select jA from ids))::text$$), 'ERR:42501', 'visitors cannot apply');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$), 'ERR:42501', 'buyers cannot apply');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$), 'ERR:42501', 'companies cannot apply');
select ok(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids), 'I can start at once')::text$$) !~ '^ERR', 'an unverified farmer can apply (verification is not needed to apply)');
insert into st select 'a10', id from applications where farmer_id = (select f10 from ids) and job_id = (select jA from ids);
select is((select status::text || ' ' || source::text || ' ' || cover_note from applications where id = (select id from st where name = 'a10')), 'submitted applied I can start at once', 'it starts as submitted with the note');
select is((select count(*) from notifications where user_id = (select c1u from ids) and type = 'application_received'), 1::bigint, 'the company is notified');
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$), 'ERR:23514', 'a second application for the same job is refused');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.apply_to_job((select jC from ids))::text$$), 'ERR:23514', 'a draft job cannot be applied to');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.apply_to_job((select jE from ids))::text$$), 'ERR:23514', 'an application after the deadline is refused');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.apply_to_job((select jfake from ids))::text$$), 'ERR:23514', 'an unknown job is refused');
update profiles set status = 'suspended' where id = (select c2u from ids);
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.apply_to_job((select jD from ids))::text$$), 'ERR:23514', 'a suspended company''s job cannot be applied to');
update profiles set status = 'active' where id = (select c2u from ids);
select ok(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$) !~ '^ERR', 'farmer 1 applies for job A');
select ok(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$) !~ '^ERR', 'farmer 2 applies for job A');
insert into st select 'a1', id from applications where farmer_id = (select f1 from ids) and job_id = (select jA from ids);
insert into st select 'a2', id from applications where farmer_id = (select f2 from ids) and job_id = (select jA from ids);

-- ===== withdraw and re-apply =====
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a10'), 'withdraw')$$), 'done', 'a farmer can withdraw an application');
select is((select status::text from applications where id = (select id from st where name = 'a10')), 'withdrawn', 'it is marked withdrawn');
select ok(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids), 'Second try')::text$$) !~ '^ERR', 'a withdrawn application can be re-opened');
select is((select status::text || ' ' || cover_note from applications where id = (select id from st where name = 'a10')), 'submitted Second try', 'the same application is submitted again with the new note');
select is((select count(*) from applications where farmer_id = (select f10 from ids) and job_id = (select jA from ids)), 1::bigint, 'there is still only one application for that farmer and job');

-- ===== company decisions =====
select is(pg_temp.q('company2@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'shortlisted')::text$$), 'ERR:42501', 'another company cannot change the application');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'shortlisted')::text$$), 'ERR:42501', 'a farmer cannot change their own status');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'accepted')::text$$), 'ERR:23514', 'a company cannot mark someone accepted');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'shortlisted')::text$$), '', 'the company can shortlist');
select is((select status::text from applications where id = (select id from st where name = 'a1')), 'shortlisted', 'the status changed');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'shortlisted')::text$$), 'ERR:23514', 'the same status cannot be set twice');
select is((select count(*) from notifications where user_id = (select f1 from ids) and title = 'You were shortlisted'), 1::bigint, 'the farmer is notified');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a1'), 'accept')$$), 'ERR:23514', 'a farmer cannot accept before an offer');
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a1'), 'withdraw')$$), 'ERR:42501', 'another farmer cannot answer for them');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a1'), 'offered')::text$$), '', 'the company makes an offer');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a2'), 'offered')::text$$), '', 'and another offer for the same single place');
select is((select count(*) from notifications where user_id = (select f1 from ids) and title = 'You received a job offer'), 1::bigint, 'the farmer is told about the offer');

-- ===== positions =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a1'), 'accept')$$), 'done', 'the farmer accepts the offer');
select is((select status::text from applications where id = (select id from st where name = 'a1')), 'accepted', 'they are hired');
select is((select status::text from jobs where id = (select jA from ids)), 'closed', 'a job with one opening closes when it is filled');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a2'), 'accept')$$), 'ERR:23514', 'a second farmer cannot take the filled place');
select is(pg_temp.q('farmer4@example.com', 'authenticated', $$select public.apply_to_job((select jA from ids))::text$$), 'ERR:23514', 'nobody can apply to the closed job');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a10'), 'offered')::text$$), 'ERR:23514', 'a closed job cannot make new offers');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a10'), 'rejected')::text$$), '', 'but applications can still be declined');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'a10'), 'shortlisted')::text$$), 'ERR:23514', 'a declined application cannot be revived');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'a1'), 'withdraw')$$), 'ERR:23514', 'a hired farmer cannot withdraw');

select ok(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.apply_to_job((select jB from ids))::text$$) !~ '^ERR', 'farmer 3 applies for the two-place job');
select ok(pg_temp.q('farmer4@example.com', 'authenticated', $$select public.apply_to_job((select jB from ids))::text$$) !~ '^ERR', 'farmer 4 applies too');
insert into st select 'b3', id from applications where farmer_id = (select f3 from ids) and job_id = (select jB from ids);
insert into st select 'b4', id from applications where farmer_id = (select f4 from ids) and job_id = (select jB from ids);
select pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'b3'), 'offered')::text$$);
select pg_temp.q('company1@example.com', 'authenticated', $$select public.set_application_status((select id from st where name = 'b4'), 'offered')::text$$);
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'b3'), 'accept')$$), 'done', 'the first of two places is taken');
select is((select status::text from jobs where id = (select jB from ids)), 'open', 'the job stays open while a place is left');
select is(pg_temp.q('farmer4@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'b4'), 'accept')$$), 'done', 'the second place is taken');
select is((select status::text from jobs where id = (select jB from ids)), 'closed', 'now the job closes');

-- ===== invitations =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f6 from ids))::text$$), 'ERR:42501', 'a farmer cannot send invitations');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f6 from ids))::text$$), 'ERR:42501', 'a company cannot invite to another company''s job');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jC from ids), (select f6 from ids))::text$$), 'ERR:23514', 'invitations are only for open jobs');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select b1 from ids))::text$$), 'ERR:23514', 'only farmers can be invited');
select ok(pg_temp.q('farmer5@example.com', 'authenticated', $$select public.apply_to_job((select jF from ids))::text$$) !~ '^ERR', 'farmer 5 applies to job F');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f5 from ids))::text$$), 'ERR:23514', 'a farmer with an active application is not invited');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f6 from ids), 'Please join us')::text$$) !~ '^ERR', 'a company can invite a farmer');
insert into st select 'i6', id from invitations where farmer_id = (select f6 from ids) and job_id = (select jF from ids);
select is((select status::text || ' ' || (expires_at between now() + interval '13 days' and now() + interval '15 days')::text from invitations where id = (select id from st where name = 'i6')), 'pending true', 'it is pending and lasts about 14 days');
select is((select count(*) from notifications where user_id = (select f6 from ids) and type = 'invitation_received'), 1::bigint, 'the farmer is notified');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f6 from ids))::text$$), 'ERR:23514', 'the same farmer cannot be invited twice while it is waiting');
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i6'), 'accept')$$), 'ERR:42501', 'another farmer cannot answer the invitation');
select is(pg_temp.q('farmer6@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i6'), 'accept')$$), 'done', 'the farmer accepts');
select is((select a.status::text || ' ' || a.source::text from applications a where a.job_id = (select jF from ids) and a.farmer_id = (select f6 from ids)), 'accepted invited', 'an accepted application exists, marked as invited');
select is((select i.application_id = a.id from invitations i join applications a on a.job_id = i.job_id and a.farmer_id = i.farmer_id where i.id = (select id from st where name = 'i6')), true, 'the invitation points to that application');
select is((select count(*) from notifications where user_id = (select c1u from ids) and title = 'Invitation accepted'), 1::bigint, 'the company is told');
select is(pg_temp.q('farmer6@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i6'), 'decline')$$), 'ERR:23514', 'an answered invitation cannot be answered again');

-- decline, resend, withdraw
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f9 from ids))::text$$) !~ '^ERR', 'invite farmer 9');
insert into st select 'i9', id from invitations where farmer_id = (select f9 from ids) and job_id = (select jF from ids);
select is(pg_temp.q('farmer9@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i9'), 'decline')$$), 'done', 'the farmer declines');
select is((select status::text from invitations where id = (select id from st where name = 'i9')), 'declined', 'it is marked declined');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f9 from ids), 'Reconsider?')::text$$) !~ '^ERR', 'after a decline the company may ask again');
select is((select status::text || ' ' || message from invitations where id = (select id from st where name = 'i9')), 'pending Reconsider?', 'the same invitation is pending again with the new message');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select public.withdraw_invitation((select id from st where name = 'i9'))::text$$), 'ERR:42501', 'another company cannot withdraw it');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.withdraw_invitation((select id from st where name = 'i9'))::text$$), '', 'the company can withdraw a waiting invitation');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.withdraw_invitation((select id from st where name = 'i9'))::text$$), 'ERR:23514', 'it cannot be withdrawn twice');
select is(pg_temp.q('farmer9@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i9'), 'accept')$$), 'ERR:23514', 'a withdrawn invitation cannot be accepted');

-- expiry
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f8 from ids))::text$$) !~ '^ERR', 'invite farmer 8');
insert into st select 'i8', id from invitations where farmer_id = (select f8 from ids) and job_id = (select jF from ids);
update invitations set expires_at = now() - interval '1 minute' where id = (select id from st where name = 'i8');
select is(pg_temp.q('farmer8@example.com', 'authenticated', $$select status from public.list_my_invitations() where invitation_id = (select id from st where name = 'i8')$$), 'expired', 'an overdue invitation is listed as expired');
select is(pg_temp.q('farmer8@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i8'), 'accept')$$), 'expired', 'answering an overdue invitation reports expired');
select is((select status::text from invitations where id = (select id from st where name = 'i8')), 'expired', 'and the expiry is saved');
select is((select count(*) from applications where farmer_id = (select f8 from ids) and job_id = (select jF from ids)), 0::bigint, 'no application was created');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f8 from ids))::text$$) !~ '^ERR', 'an expired invitation can be sent again');

-- applied, withdrew, then invited: the old application is reused
select ok(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.apply_to_job((select jF from ids))::text$$) !~ '^ERR', 'farmer 10 applies to job F');
insert into st select 'f10F', id from applications where farmer_id = (select f10 from ids) and job_id = (select jF from ids);
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.respond_to_application((select id from st where name = 'f10F'), 'withdraw')$$), 'done', 'and withdraws');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f10 from ids))::text$$) !~ '^ERR', 'now the company can invite them');
insert into st select 'i10', id from invitations where farmer_id = (select f10 from ids) and job_id = (select jF from ids);
select is(pg_temp.q('farmer10@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'i10'), 'accept')$$), 'done', 'they accept');
select is((select count(*) || ' ' || max(status::text) || ' ' || max(source::text) from applications where farmer_id = (select f10 from ids) and job_id = (select jF from ids)), '1 accepted invited', 'still one application, now accepted through the invitation');

-- the last place and a late acceptance
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jG from ids), (select f2 from ids))::text$$) !~ '^ERR', 'invite farmer 2 to the one-place job G');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jG from ids), (select f3 from ids))::text$$) !~ '^ERR', 'and farmer 3');
insert into st select 'g2', id from invitations where farmer_id = (select f2 from ids) and job_id = (select jG from ids);
insert into st select 'g3', id from invitations where farmer_id = (select f3 from ids) and job_id = (select jG from ids);
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'g2'), 'accept')$$), 'done', 'the first accepts and takes the place');
select is((select status::text from jobs where id = (select jG from ids)), 'closed', 'job G is full and closed');
select is(pg_temp.q('farmer3@example.com', 'authenticated', $$select public.respond_to_invitation((select id from st where name = 'g3'), 'accept')$$), 'ERR:23514', 'the second acceptance cannot take a place that is gone');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jG from ids), (select f4 from ids))::text$$), 'ERR:23514', 'a full job cannot invite anyone');

-- ===== lists =====
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.list_my_applications()$$), (select count(*)::text from applications where farmer_id = (select f1 from ids)), 'a farmer''s list has exactly their own applications');
select is(pg_temp.q('farmer1@example.com', 'authenticated', $$select count(*)::text from public.list_company_applications()$$), '0', 'a farmer gets nothing from the company list');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select count(*)::text from public.list_company_applications()$$), (select count(*)::text from applications a join jobs j on j.id = a.job_id where j.company_id = (select cid1 from ids)), 'a company sees exactly the applications to its own jobs');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select count(*)::text from public.list_company_applications() where job_id in ((select jA from ids), (select jB from ids), (select jF from ids))$$), '0', 'another company sees none of them');
select is(pg_temp.q('farmer6@example.com', 'authenticated', $$select count(*)::text from public.list_my_invitations()$$), (select count(*)::text from invitations where farmer_id = (select f6 from ids)), 'a farmer sees only their own invitations');
select is(pg_temp.q('company1@example.com', 'authenticated', $$select farmer_name from public.list_company_invitations() where invitation_id = (select id from st where name = 'i6')$$), 'Demo Farmer 6', 'a company sees the names of the farmers it invited');
select is(pg_temp.q('company2@example.com', 'authenticated', $$select count(*)::text from public.list_company_invitations()$$), '0', 'another company sees none');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.list_my_applications()$$), 'ERR:42501', 'visitors cannot use the lists');

-- ===== farmer search =====
select is(pg_temp.q(null, 'anon', $$select (count(*) > 0)::text from public.search_farmers()$$), 'true', 'visitors can search farmers');
select is(pg_temp.q(null, 'anon', $$select (count(*) filter (where profile_id = (select f1 from ids)) = 1)::text from public.search_farmers(p_crop => 'tomato')$$), 'true', 'crop search ignores letter case');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_crop => '%')$$), '0', 'a % in the search is not a wildcard');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_skill => '_')$$), '0', 'neither is an underscore');
select is(pg_temp.q(null, 'anon', $$select (count(*) > 0)::text from public.search_farmers(p_skill => 'DRIP')$$), 'true', 'skill search works');
select is(pg_temp.q(null, 'anon', $$select string_agg(full_name, ',') from public.search_farmers(p_min_experience => 12)$$), 'Demo Farmer 10', 'minimum experience filters');
select is(pg_temp.q(null, 'anon', $$select string_agg(full_name, ',') from public.search_farmers(p_max_experience => 3)$$), 'Demo Farmer 1', 'maximum experience filters');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_availability => 'limited')$$), '3', 'availability filters');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_verified_only => true)$$), '8', 'verified-only filters');
select is(pg_temp.q(null, 'anon', $$select count(*)::text || '/' || max(total_count)::text from public.search_farmers(p_limit => 2)$$), '2/10', 'paging returns the page and the total');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_limit => 1000)$$), '10', 'the page size is capped');
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers(p_state => 'Kerala')$$), '0', 'state filters');
update profiles set status = 'suspended' where id = (select f2 from ids);
select is(pg_temp.q(null, 'anon', $$select count(*)::text from public.search_farmers() where profile_id = (select f2 from ids)$$), '0', 'a suspended farmer disappears from search');
update profiles set status = 'active' where id = (select f2 from ids);

-- ===== daily invitation limit (last: it fills the company's quota) =====
insert into jobs (company_id, title, description, job_type, state, status)
select cid1, 'Bulk job ' || n, 'text', 'seasonal', 'Andhra Pradesh', 'open' from ids, generate_series(1, 30) n;
insert into invitations (job_id, company_id, farmer_id, expires_at)
select j.id, j.company_id, (select f4 from ids), now() + interval '14 days' from jobs j where j.title like 'Bulk job %';
select is(pg_temp.q('company1@example.com', 'authenticated', $$select public.send_invitation((select jF from ids), (select f4 from ids))::text$$), 'ERR:54000', 'a company can send at most 30 invitations a day');

select * from finish();
rollback;
