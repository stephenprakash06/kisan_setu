-- Phase 10 tests: who may start a conversation, sending, the rate limit, read status and lists.
begin;
set local search_path = public, extensions;
select plan(32);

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
values ('00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated', 'msg-admin@example.com', '{}'::jsonb);
insert into profiles (id, role, status, verification, full_name)
values ('00000000-0000-0000-0000-0000000000f1', 'admin', 'active', 'verified', 'Msg Admin');

create temp table ids as select
  (select id from auth.users where email = 'farmer1@example.com') as f1,
  (select id from auth.users where email = 'farmer2@example.com') as f2,
  (select id from auth.users where email = 'farmer5@example.com') as f5,
  (select id from auth.users where email = 'farmer7@example.com') as f7,
  (select id from auth.users where email = 'buyer1@example.com') as b1,
  (select id from auth.users where email = 'buyer2@example.com') as b2,
  (select id from auth.users where email = 'company1@example.com') as c1,
  (select j.id from jobs j join companies c on c.id = j.company_id join auth.users u on u.id = c.owner_id
     join applications a on a.job_id = j.id join auth.users f on f.id = a.farmer_id
    where u.email = 'company1@example.com' and f.email = 'farmer1@example.com' limit 1) as job1;
grant select on ids to anon, authenticated;
create temp table st (name text primary key, id uuid);
grant select on st to anon, authenticated;

-- ===== who may start a conversation =====
select is(pg_temp.q(null, 'anon', $$select public.start_conversation((select f2 from ids))::text$$), 'ERR:42501', 'visitors cannot start conversations');
select is(pg_temp.q('msg-admin@example.com', 'authenticated', $$select public.start_conversation((select f2 from ids))::text$$), 'ERR:42501', 'admins do not start conversations');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.start_conversation((select f7 from ids))::text$$), 'ERR:23514', 'no cold messages to a stranger');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.start_conversation((select b1 from ids))::text$$), 'ERR:23514', 'no conversation with yourself');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.start_conversation('00000000-0000-0000-0000-0000000000f1')::text$$), 'ERR:23514', 'an admin cannot be messaged');
select ok(pg_temp.q('buyer2@example.com', 'authenticated', $$select public.start_conversation((select f2 from ids))::text$$) !~ '^ERR', 'an offer lets a buyer message the farmer');
insert into st select 'b2f2', id from conversations where (select b2 from ids) in (participant_a, participant_b) and (select f2 from ids) in (participant_a, participant_b);
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.start_conversation((select b2 from ids))::text$$), (select id::text from st where name = 'b2f2'), 'both sides get the same conversation');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.start_conversation((select f1 from ids))::text$$) !~ '^ERR', 'an application lets a company message the farmer');
select ok(pg_temp.q('company1@example.com', 'authenticated', $$select public.start_conversation((select f5 from ids))::text$$) !~ '^ERR', 'an invitation is enough too');
select ok(pg_temp.q('farmer1@example.com', 'authenticated', $$select public.start_conversation_about_job((select job1 from ids))::text$$) !~ '^ERR', 'a farmer can write to the company behind their application');
select is(pg_temp.q('farmer7@example.com', 'authenticated', $$select public.start_conversation_about_job((select job1 from ids))::text$$), 'ERR:23514', 'but not without any relationship');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.start_conversation_about_job((select job1 from ids))::text$$), 'ERR:42501', 'only farmers use the job shortcut');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.has_relationship((select b1 from ids), (select f1 from ids))::text$$), 'ERR:42501', 'the relationship helper is not callable from the browser');

-- ===== sending =====
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b2 from ids), 'Is it still available?') returning 1) select count(*)::text from i$$), '1', 'a participant can send');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b1 from ids), 'intruder') returning 1) select count(*)::text from i$$), 'ERR:42501', 'an outsider cannot send');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b2 from ids), '   ') returning 1) select count(*)::text from i$$), 'ERR:23514', 'an empty message is refused');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b2 from ids), repeat('x', 2001)) returning 1) select count(*)::text from i$$), 'ERR:23514', 'a message over 2000 characters is refused');
select is((select count(*) from notifications where user_id = (select f2 from ids) and link_path = '/messages/' || (select id::text from st where name = 'b2f2') and read_at is null), 1::bigint, 'the receiver has one unread notification');

-- ===== lists and read status =====
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select unread_count::text || '|' || other_name || '|' || last_message from public.list_my_conversations() where conversation_id = (select id from st where name = 'b2f2')$$), '1|Demo Buyer 2|Is it still available?', 'the list shows who, what and how many unread');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$select unread_count::text from public.list_my_conversations() where conversation_id = (select id from st where name = 'b2f2')$$), '0', 'your own messages are not unread for you');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select count(*)::text from public.list_my_conversations() where conversation_id = (select id from st where name = 'b2f2')$$), '0', 'others do not see the conversation');
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$select public.mark_conversation_read((select id from st where name = 'b2f2'))::text$$), 'ERR:42501', 'others cannot mark it read');
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$select public.mark_conversation_read((select id from st where name = 'b2f2'))::text$$), '', 'the sender marking it read changes nothing for their own messages');
select is((select count(*) from messages where conversation_id = (select id from st where name = 'b2f2') and read_at is null), 1::bigint, 'the message is still unread');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select public.mark_conversation_read((select id from st where name = 'b2f2'))::text$$), '', 'the receiver marks it read');
select is((select count(*) from messages where conversation_id = (select id from st where name = 'b2f2') and read_at is null), 0::bigint, 'it is read now');
select is((select count(*) from notifications where user_id = (select f2 from ids) and link_path = '/messages/' || (select id::text from st where name = 'b2f2') and read_at is null), 0::bigint, 'and the notification is cleared');

-- ===== notifications belong to their owner =====
select is(pg_temp.q('buyer1@example.com', 'authenticated', $$with u as (update public.notifications set read_at = now() where user_id = (select f2 from ids) returning 1) select count(*)::text from u$$), '0', 'nobody can mark another person''s notifications');

-- ===== suspended people =====
update profiles set status = 'suspended' where id = (select f2 from ids);
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b2 from ids), 'hello?') returning 1) select count(*)::text from i$$), 'ERR:23514', 'no messages to a suspended person');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$select count(*)::text from public.list_my_conversations()$$), '0', 'a suspended user gets no conversation list');
update profiles set status = 'active' where id = (select f2 from ids);

-- ===== rate limit (last: it fills the minute) =====
insert into messages (conversation_id, sender_id, body)
select (select id from st where name = 'b2f2'), (select b2 from ids), 'bulk ' || n from generate_series(1, 19) n;
select is(pg_temp.q('buyer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select b2 from ids), 'one too many') returning 1) select count(*)::text from i$$), 'ERR:54000', 'at most 20 messages a minute');
select is(pg_temp.q('farmer2@example.com', 'authenticated', $$with i as (insert into public.messages (conversation_id, sender_id, body) values ((select id from st where name = 'b2f2'), (select f2 from ids), 'slow down') returning 1) select count(*)::text from i$$), '1', 'the limit is per sender');

select * from finish();
rollback;
