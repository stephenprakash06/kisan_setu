-- Migration 15 (Phase 9): hiring as validated functions. Clients never write applications or invitations directly.
--
-- Application status: submitted -> shortlisted -> offered -> accepted; the company may reject; the farmer may withdraw.
-- An accepted invitation creates (or reopens) the application as 'accepted'.
-- A job with N openings closes by itself when N applications are accepted.
-- Invitations expire after 14 days (lazy, like offers: a function that finds one overdue marks it and RETURNS 'expired').

-- ---------- private helpers: nobody in the browser can call these ----------
create function public.check_position_available(p_job_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_job public.jobs; v_taken int;
begin
  select * into v_job from public.jobs where id = p_job_id for update;   -- locks the job so two acceptances cannot both take the last place
  if not found or v_job.status <> 'open' then
    raise exception 'This job is no longer open.' using errcode = '23514';
  end if;
  select count(*) into v_taken from public.applications where job_id = p_job_id and status = 'accepted';
  if v_taken >= v_job.openings then
    raise exception 'All positions for this job are filled.' using errcode = '23514';
  end if;
end $$;

create function public.close_job_if_full(p_job_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.jobs j set status = 'closed'
   where j.id = p_job_id and j.status = 'open'
     and (select count(*) from public.applications a where a.job_id = j.id and a.status = 'accepted') >= j.openings;
end $$;
revoke all on function public.check_position_available(uuid), public.close_job_if_full(uuid) from public, anon, authenticated;

-- ---------- farmers apply ----------
create function public.apply_to_job(p_job_id uuid, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_job public.jobs; v_app public.applications; v_id uuid; v_owner uuid; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if (select public.app_role()) is distinct from 'farmer' then
    raise exception 'Only farmers can apply for jobs.' using errcode = '42501';
  end if;
  select * into v_job from public.jobs where id = p_job_id;
  if not found or v_job.status <> 'open' or not (select public.company_is_active(v_job.company_id)) then
    raise exception 'This job is not open for applications.' using errcode = '23514';
  end if;
  if v_job.application_deadline is not null and v_job.application_deadline < current_date then
    raise exception 'The deadline for this job has passed.' using errcode = '23514';
  end if;
  select * into v_app from public.applications where job_id = p_job_id and farmer_id = v_uid for update;
  if found then
    if v_app.status <> 'withdrawn' then
      raise exception 'You have already applied for this job.' using errcode = '23514';
    end if;
    update public.applications set status = 'submitted', source = 'applied', cover_note = v_note, status_changed_at = now()
     where id = v_app.id;
    v_id := v_app.id;
  else
    insert into public.applications (job_id, farmer_id, cover_note) values (p_job_id, v_uid, v_note) returning id into v_id;
  end if;
  select owner_id into v_owner from public.companies where id = v_job.company_id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_owner, 'application_received', 'New application', 'A farmer applied for ' || v_job.title || '.', '/company/applications');
  return v_id;
end $$;

-- ---------- companies decide ----------
create function public.set_application_status(p_application_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cid uuid := (select public.my_company_id()); r record;
begin
  if (select public.app_role()) is distinct from 'company' or v_cid is null then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  select a.id, a.farmer_id, a.status, j.company_id, j.status as job_status, j.title
    into r from public.applications a join public.jobs j on j.id = a.job_id
   where a.id = p_application_id for update of a;
  if not found or r.company_id <> v_cid then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('shortlisted', 'offered', 'rejected') then
    raise exception 'Choose shortlisted, offered or rejected.' using errcode = '23514';
  end if;
  if not ((p_status = 'shortlisted' and r.status = 'submitted')
       or (p_status = 'offered' and r.status in ('submitted', 'shortlisted'))
       or (p_status = 'rejected' and r.status in ('submitted', 'shortlisted', 'offered'))) then
    raise exception 'This application cannot be changed to that status.' using errcode = '23514';
  end if;
  if p_status in ('shortlisted', 'offered') and r.job_status <> 'open' then
    raise exception 'This job is closed.' using errcode = '23514';
  end if;
  update public.applications set status = p_status::public.application_status, status_changed_at = now() where id = r.id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (r.farmer_id, 'application_update',
          case p_status when 'shortlisted' then 'You were shortlisted' when 'offered' then 'You received a job offer' else 'Application declined' end,
          r.title, '/farmer/applications');
end $$;

-- p_action: accept (only after an offer) | withdraw
create function public.respond_to_application(p_application_id uuid, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); a public.applications; v_job public.jobs; v_owner uuid;
begin
  if (select public.app_role()) is distinct from 'farmer' then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('accept', 'withdraw') then
    raise exception 'Unknown action.' using errcode = '23514';
  end if;
  select * into a from public.applications where id = p_application_id and farmer_id = v_uid for update;
  if not found then raise exception 'You are not allowed to do that.' using errcode = '42501'; end if;
  select * into v_job from public.jobs where id = a.job_id;
  select owner_id into v_owner from public.companies where id = v_job.company_id;

  if p_action = 'withdraw' then
    if a.status not in ('submitted', 'shortlisted', 'offered') then
      raise exception 'This application can no longer be withdrawn.' using errcode = '23514';
    end if;
    update public.applications set status = 'withdrawn', status_changed_at = now() where id = a.id;
    insert into public.notifications (user_id, type, title, body, link_path)
    values (v_owner, 'application_update', 'Application withdrawn', v_job.title, '/company/applications');
    return 'done';
  end if;

  if a.status <> 'offered' then
    raise exception 'You can accept only after the company makes you an offer.' using errcode = '23514';
  end if;
  perform public.check_position_available(a.job_id);
  update public.applications set status = 'accepted', status_changed_at = now() where id = a.id;
  perform public.close_job_if_full(a.job_id);
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_owner, 'application_update', 'Offer accepted', 'A farmer accepted your offer for ' || v_job.title || '.', '/company/applications');
  return 'done';
end $$;

-- ---------- invitations ----------
create function public.send_invitation(p_job_id uuid, p_farmer_id uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_cid uuid := (select public.my_company_id()); v_job public.jobs; v_inv public.invitations; v_id uuid;
  v_msg text := nullif(left(btrim(coalesce(p_message, '')), 1000), '');
begin
  if (select public.app_role()) is distinct from 'company' or v_cid is null then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  select * into v_job from public.jobs where id = p_job_id and company_id = v_cid;
  if not found then raise exception 'You are not allowed to do that.' using errcode = '42501'; end if;
  if v_job.status <> 'open' then raise exception 'You can invite farmers only to open jobs.' using errcode = '23514'; end if;
  if not exists (select 1 from public.profiles where id = p_farmer_id and role = 'farmer' and status = 'active') then
    raise exception 'Farmer not found.' using errcode = '23514';
  end if;
  if exists (select 1 from public.applications where job_id = p_job_id and farmer_id = p_farmer_id
                and status in ('submitted', 'shortlisted', 'offered', 'accepted')) then
    raise exception 'This farmer already has an application for this job.' using errcode = '23514';
  end if;
  if (select count(*) from public.invitations i join public.jobs j on j.id = i.job_id
       where j.company_id = v_cid and i.updated_at > now() - interval '24 hours') >= 30 then
    raise exception 'You can send at most 30 invitations a day.' using errcode = '54000';
  end if;

  select * into v_inv from public.invitations where job_id = p_job_id and farmer_id = p_farmer_id for update;
  if found then
    if v_inv.status = 'accepted' then raise exception 'This farmer already accepted an invitation.' using errcode = '23514'; end if;
    if v_inv.status = 'pending' and v_inv.expires_at > now() then
      raise exception 'This farmer is already invited.' using errcode = '23514';
    end if;
    update public.invitations set status = 'pending', message = v_msg, expires_at = now() + interval '14 days', application_id = null
     where id = v_inv.id;
    v_id := v_inv.id;
  else
    insert into public.invitations (job_id, company_id, farmer_id, message, expires_at)
    values (p_job_id, v_cid, p_farmer_id, v_msg, now() + interval '14 days') returning id into v_id;
  end if;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (p_farmer_id, 'invitation_received', 'Job invitation', 'You were invited to apply for ' || v_job.title || '.', '/farmer/applications');
  return v_id;
end $$;

-- p_action: accept | decline. Returns 'done' or 'expired'.
create function public.respond_to_invitation(p_invitation_id uuid, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); i public.invitations; v_job public.jobs; v_owner uuid; v_app uuid;
begin
  if (select public.app_role()) is distinct from 'farmer' then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('accept', 'decline') then
    raise exception 'Unknown action.' using errcode = '23514';
  end if;
  select * into i from public.invitations where id = p_invitation_id and farmer_id = v_uid for update;
  if not found then raise exception 'You are not allowed to do that.' using errcode = '42501'; end if;
  if i.status <> 'pending' then raise exception 'This invitation was already answered.' using errcode = '23514'; end if;
  if i.expires_at <= now() then
    update public.invitations set status = 'expired' where id = i.id;
    return 'expired';
  end if;
  select * into v_job from public.jobs where id = i.job_id;
  select owner_id into v_owner from public.companies where id = v_job.company_id;

  if p_action = 'decline' then
    update public.invitations set status = 'declined' where id = i.id;
    insert into public.notifications (user_id, type, title, body, link_path)
    values (v_owner, 'invitation_response', 'Invitation declined', v_job.title, '/company/invitations');
    return 'done';
  end if;

  perform public.check_position_available(i.job_id);
  select id into v_app from public.applications where job_id = i.job_id and farmer_id = v_uid for update;
  if v_app is not null then
    update public.applications set status = 'accepted', source = 'invited', status_changed_at = now() where id = v_app;
  else
    insert into public.applications (job_id, farmer_id, source, status) values (i.job_id, v_uid, 'invited', 'accepted') returning id into v_app;
  end if;
  update public.invitations set status = 'accepted', application_id = v_app where id = i.id;
  perform public.close_job_if_full(i.job_id);
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_owner, 'invitation_response', 'Invitation accepted', 'A farmer accepted your invitation for ' || v_job.title || '.', '/company/applications');
  return 'done';
end $$;

create function public.withdraw_invitation(p_invitation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cid uuid := (select public.my_company_id()); i public.invitations;
begin
  if (select public.app_role()) is distinct from 'company' or v_cid is null then
    raise exception 'You are not allowed to do that.' using errcode = '42501';
  end if;
  select * into i from public.invitations where id = p_invitation_id and company_id = v_cid for update;
  if not found then raise exception 'You are not allowed to do that.' using errcode = '42501'; end if;
  if i.status <> 'pending' then raise exception 'Only a waiting invitation can be withdrawn.' using errcode = '23514'; end if;
  update public.invitations set status = 'withdrawn' where id = i.id;
end $$;

-- ---------- lists ----------
create function public.list_my_applications()
returns table (application_id uuid, job_id uuid, job_title text, job_type public.job_type, job_status public.job_status,
               job_state text, job_district text, company_name text, status public.application_status,
               source public.application_source, cover_note text, created_at timestamptz, status_changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, j.id, j.title, j.job_type, j.status, j.state, j.district, c.name, a.status, a.source, a.cover_note, a.created_at, a.status_changed_at
    from public.applications a
    join public.jobs j on j.id = a.job_id
    join public.companies c on c.id = j.company_id
   where a.farmer_id = (select auth.uid()) and (select public.app_role()) = 'farmer'
   order by a.status_changed_at desc
$$;

create function public.list_company_applications()
returns table (application_id uuid, job_id uuid, job_title text, farmer_id uuid, farmer_name text, farmer_avatar_path text,
               farmer_state text, farmer_district text, experience_years smallint, crops text[], availability public.availability_status,
               status public.application_status, source public.application_source, cover_note text,
               created_at timestamptz, status_changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, j.id, j.title, a.farmer_id, p.full_name, p.avatar_path, p.state, p.district, f.experience_years, f.crops, f.availability,
         a.status, a.source, a.cover_note, a.created_at, a.status_changed_at
    from public.applications a
    join public.jobs j on j.id = a.job_id
    join public.profiles p on p.id = a.farmer_id
    join public.farmer_profiles f on f.profile_id = a.farmer_id
   where j.company_id = (select public.my_company_id())
   order by a.status_changed_at desc
$$;

create function public.list_my_invitations()
returns table (invitation_id uuid, job_id uuid, job_title text, company_name text, message text, status text,
               expires_at timestamptz, application_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, j.id, j.title, c.name, i.message,
         case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status::text end,
         i.expires_at, i.application_id, i.created_at
    from public.invitations i
    join public.jobs j on j.id = i.job_id
    join public.companies c on c.id = j.company_id
   where i.farmer_id = (select auth.uid()) and (select public.app_role()) = 'farmer'
   order by i.updated_at desc
$$;

create function public.list_company_invitations()
returns table (invitation_id uuid, job_id uuid, job_title text, farmer_id uuid, farmer_name text, message text, status text,
               expires_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, j.id, j.title, i.farmer_id, p.full_name, i.message,
         case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status::text end,
         i.expires_at, i.created_at
    from public.invitations i
    join public.jobs j on j.id = i.job_id
    join public.profiles p on p.id = i.farmer_id
   where i.company_id = (select public.my_company_id())
   order by i.updated_at desc
$$;

-- ---------- farmer search (public farmer cards, with filters) ----------
-- Runs with the CALLER's rights, so it shows exactly what that caller may already see (visitors: active farmers only).
create function public.search_farmers(
  p_state text default null, p_district text default null, p_crop text default null, p_skill text default null,
  p_min_experience int default null, p_max_experience int default null,
  p_availability public.availability_status default null, p_verified_only boolean default false,
  p_limit int default 12, p_offset int default 0)
returns table (profile_id uuid, full_name text, avatar_path text, verification public.verification_status, state text, district text,
               experience_years smallint, crops text[], skills text[], availability public.availability_status, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  select f.profile_id, p.full_name, p.avatar_path, p.verification, p.state, p.district, f.experience_years, f.crops, f.skills, f.availability,
         count(*) over ()
    from public.farmer_profiles f
    join public.profiles p on p.id = f.profile_id
   where p.role = 'farmer' and p.status = 'active'
     and (p_state is null or p_state = '' or p.state = p_state)
     and (p_district is null or btrim(p_district) = '' or p.district ilike '%' || replace(replace(replace(btrim(p_district), '\', '\\'), '%', '\%'), '_', '\_') || '%')
     and (p_crop is null or btrim(p_crop) = '' or exists (select 1 from unnest(f.crops) c where c ilike '%' || replace(replace(replace(btrim(p_crop), '\', '\\'), '%', '\%'), '_', '\_') || '%'))
     and (p_skill is null or btrim(p_skill) = '' or exists (select 1 from unnest(f.skills) s where s ilike '%' || replace(replace(replace(btrim(p_skill), '\', '\\'), '%', '\%'), '_', '\_') || '%'))
     and (p_min_experience is null or f.experience_years >= p_min_experience)
     and (p_max_experience is null or f.experience_years <= p_max_experience)
     and (p_availability is null or f.availability = p_availability)
     and (not coalesce(p_verified_only, false) or p.verification = 'verified')
   order by (p.verification = 'verified') desc, f.experience_years desc nulls last, p.full_name
   limit least(greatest(coalesce(p_limit, 12), 1), 20) offset greatest(coalesce(p_offset, 0), 0)
$$;

revoke all on function public.apply_to_job(uuid, text), public.set_application_status(uuid, text),
  public.respond_to_application(uuid, text), public.send_invitation(uuid, uuid, text), public.respond_to_invitation(uuid, text),
  public.withdraw_invitation(uuid), public.list_my_applications(), public.list_company_applications(),
  public.list_my_invitations(), public.list_company_invitations(),
  public.search_farmers(text, text, text, text, int, int, public.availability_status, boolean, int, int) from public, anon;
grant execute on function public.apply_to_job(uuid, text), public.set_application_status(uuid, text),
  public.respond_to_application(uuid, text), public.send_invitation(uuid, uuid, text), public.respond_to_invitation(uuid, text),
  public.withdraw_invitation(uuid), public.list_my_applications(), public.list_company_applications(),
  public.list_my_invitations(), public.list_company_invitations() to authenticated;
-- visitors may search public farmer cards too
grant execute on function public.search_farmers(text, text, text, text, int, int, public.availability_status, boolean, int, int) to anon, authenticated;
