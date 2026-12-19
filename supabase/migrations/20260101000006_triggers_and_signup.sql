-- Migration 6: triggers, signup rule and integrity guards.

-- updated_at on every table that has the column
do $$
declare t text;
begin
  foreach t in array array['profiles','profile_contacts','farmer_profiles','buyer_profiles','companies',
    'products','offers','orders','jobs','applications','invitations','reports']
  loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- SIGNUP RULE: a new login gets a profile only when its signup data names farmer, buyer or company.
-- Anything else (including "admin" or no value) creates NO profile and therefore no access.
-- The signup data is chosen by the caller, so it is never trusted after this moment:
-- roles are always read from public.profiles.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_company text := btrim(coalesce(new.raw_user_meta_data ->> 'company_name', ''));
begin
  if v_role is null or v_role not in ('farmer','buyer','company') then
    return new;
  end if;
  v_name := left(v_name, 100);
  if char_length(v_name) < 2 then
    v_name := left(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 100);
  end if;
  if v_name is null or char_length(v_name) < 2 then
    v_name := 'New user';
  end if;

  insert into public.profiles (id, role, full_name) values (new.id, v_role::public.user_role, v_name);

  if v_role = 'farmer' then
    insert into public.farmer_profiles (profile_id) values (new.id);
  elsif v_role = 'buyer' then
    insert into public.buyer_profiles (profile_id) values (new.id);
  else
    v_company := left(v_company, 120);
    if char_length(v_company) < 2 then v_company := v_name; end if;
    insert into public.companies (owner_id, name) values (new.id, v_company);
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role never changes after creation.
create function public.profiles_role_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    raise exception 'A profile role cannot be changed' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger profiles_role_immutable before update on public.profiles
  for each row execute function public.profiles_role_immutable();

-- Role-specific rows must belong to a profile with the matching role.
create function public.enforce_profile_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_key      text := case tg_table_name when 'companies' then 'owner_id' else 'profile_id' end;
  v_expected public.user_role := (case tg_table_name
                                   when 'farmer_profiles' then 'farmer'
                                   when 'buyer_profiles' then 'buyer'
                                   else 'company' end)::public.user_role;
  v_actual   public.user_role;
begin
  select role into v_actual from public.profiles where id = (to_jsonb(new) ->> v_key)::uuid;
  if v_actual is distinct from v_expected then
    raise exception 'Profile role does not match %', tg_table_name using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger enforce_profile_role before insert or update on public.farmer_profiles
  for each row execute function public.enforce_profile_role();
create trigger enforce_profile_role before insert or update on public.buyer_profiles
  for each row execute function public.enforce_profile_role();
create trigger enforce_profile_role before insert or update on public.companies
  for each row execute function public.enforce_profile_role();

-- VERIFICATION GATE (database level, independent of the website):
-- farmers need verification to list products, companies to publish jobs.
create function public.require_verified_farmer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    if not exists (select 1 from public.profiles where id = new.farmer_id and verification = 'verified') then
      raise exception 'Only verified farmers can list products' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger require_verified_farmer before insert or update on public.products
  for each row execute function public.require_verified_farmer();

create function public.require_verified_company() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
    if not exists (
      select 1 from public.companies c join public.profiles p on p.id = c.owner_id
      where c.id = new.company_id and p.verification = 'verified') then
      raise exception 'Only verified companies can publish jobs' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger require_verified_company before insert or update on public.jobs
  for each row execute function public.require_verified_company();

-- Crop name and unit are locked once any offer exists on the product.
create function public.lock_product_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.crop_name is distinct from old.crop_name or new.unit is distinct from old.unit)
     and exists (select 1 from public.offers where product_id = old.id) then
    raise exception 'Crop name and unit cannot change after an offer exists' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger lock_product_identity before update on public.products
  for each row execute function public.lock_product_identity();

-- Append-only tables.
create function public.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end $$;
create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function public.forbid_change();
create trigger offer_history_append_only before update or delete on public.offer_history
  for each row execute function public.forbid_change();

-- Messages: sender must be a participant. After insert: touch the conversation and notify the other person.
create function public.messages_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.conversations c
                 where c.id = new.conversation_id and new.sender_id in (c.participant_a, c.participant_b)) then
    raise exception 'Sender is not part of this conversation' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

create function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_a uuid; v_b uuid; v_to uuid; v_link text;
begin
  select participant_a, participant_b into v_a, v_b from public.conversations where id = new.conversation_id;
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  v_to := case when new.sender_id = v_a then v_b else v_a end;
  v_link := '/messages/' || new.conversation_id::text;
  insert into public.notifications (user_id, type, title, link_path)
  select v_to, 'message_received', 'New message', v_link
  where not exists (select 1 from public.notifications n
                    where n.user_id = v_to and n.type = 'message_received'
                      and n.link_path = v_link and n.read_at is null);
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();
