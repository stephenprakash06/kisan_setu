-- Migration 16 (Phase 10): conversations, read status and a message rate limit.
-- A conversation can start only between people who already have an offer, an application or an invitation between them.
-- Admins are never a conversation partner.

-- private helper
create function public.has_relationship(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.offers o where (o.farmer_id = a and o.buyer_id = b) or (o.farmer_id = b and o.buyer_id = a))
      or exists (select 1 from public.applications ap
                   join public.jobs j on j.id = ap.job_id join public.companies c on c.id = j.company_id
                  where (ap.farmer_id = a and c.owner_id = b) or (ap.farmer_id = b and c.owner_id = a))
      or exists (select 1 from public.invitations i join public.companies c on c.id = i.company_id
                  where (i.farmer_id = a and c.owner_id = b) or (i.farmer_id = b and c.owner_id = a))
$$;
revoke all on function public.has_relationship(uuid, uuid) from public, anon, authenticated;

create function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_role public.user_role := (select public.app_role()); v_id uuid;
begin
  if v_role is null or v_role = 'admin' then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_other is null or p_other = v_uid
     or not exists (select 1 from public.profiles where id = p_other and status = 'active' and role <> 'admin') then
    raise exception 'This person cannot be messaged.' using errcode = '23514';
  end if;
  if not public.has_relationship(v_uid, p_other) then
    raise exception 'You can message someone only after an offer, application or invitation between you.' using errcode = '23514';
  end if;
  insert into public.conversations (participant_a, participant_b)
  values (least(v_uid, p_other), greatest(v_uid, p_other))
  on conflict (participant_a, participant_b) do nothing;
  select id into v_id from public.conversations where participant_a = least(v_uid, p_other) and participant_b = greatest(v_uid, p_other);
  return v_id;
end $$;

-- a farmer writes to the company behind a job they applied to or were invited to
create function public.start_conversation_about_job(p_job_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if (select public.app_role()) is distinct from 'farmer' then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  select c.owner_id into v_owner from public.jobs j join public.companies c on c.id = j.company_id where j.id = p_job_id;
  return public.start_conversation(v_owner);
end $$;

create function public.list_my_conversations()
returns table (conversation_id uuid, other_id uuid, other_name text, other_avatar_path text, other_role public.user_role,
               last_message_at timestamptz, last_message text, unread_count bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, p.id, p.full_name, p.avatar_path, p.role, c.last_message_at,
         (select left(m.body, 100) from public.messages m where m.conversation_id = c.id order by m.id desc limit 1),
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.sender_id <> (select auth.uid()) and m.read_at is null)
    from public.conversations c
    join public.profiles p on p.id = case when c.participant_a = (select auth.uid()) then c.participant_b else c.participant_a end
   where (select public.app_role()) is not null and (select auth.uid()) in (c.participant_a, c.participant_b)
   order by coalesce(c.last_message_at, c.created_at) desc
$$;

create function public.mark_conversation_read(p_conversation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if (select public.app_role()) is null or not exists (
       select 1 from public.conversations where id = p_conversation_id and v_uid in (participant_a, participant_b)) then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  update public.messages set read_at = now() where conversation_id = p_conversation_id and sender_id <> v_uid and read_at is null;
  update public.notifications set read_at = now()
   where user_id = v_uid and link_path = '/messages/' || p_conversation_id::text and read_at is null;
end $$;

-- sender must take part, the other person must still be active, and at most 20 messages a minute
create or replace function public.messages_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_a uuid; v_b uuid;
begin
  select participant_a, participant_b into v_a, v_b from public.conversations where id = new.conversation_id;
  if v_a is null or new.sender_id not in (v_a, v_b) then
    raise exception 'Sender is not part of this conversation' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.profiles where id = case when new.sender_id = v_a then v_b else v_a end and status = 'active') then
    raise exception 'This person can no longer receive messages.' using errcode = '23514';
  end if;
  if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages too fast. Wait a minute.' using errcode = '54000';
  end if;
  return new;
end $$;
create index if not exists messages_sender_recent on public.messages (sender_id, created_at);

revoke all on function public.start_conversation(uuid), public.start_conversation_about_job(uuid),
  public.list_my_conversations(), public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.start_conversation(uuid), public.start_conversation_about_job(uuid),
  public.list_my_conversations(), public.mark_conversation_read(uuid) to authenticated;
