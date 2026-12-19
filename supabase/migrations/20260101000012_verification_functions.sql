-- Migration 12 (Phase 6b): the verification process as validated database functions.
-- Users cannot write verification data directly; they call request_verification.
-- Admins decide with admin_decide_verification, which also notifies the user and writes the audit log.

create function public.request_verification(
  p_document_type text, p_document_path text,
  p_registration_type public.reg_type default null, p_registration_number text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.user_role; v_ver public.verification_status; v_id uuid; v_recent int;
begin
  if v_uid is null then raise exception 'Please log in first.' using errcode = '42501'; end if;
  select role, verification into v_role, v_ver from public.profiles where id = v_uid and status = 'active';
  if v_role is null or v_role not in ('farmer', 'company') then
    raise exception 'Only farmers and companies can request verification.' using errcode = '42501';
  end if;
  if v_ver in ('pending', 'verified') then
    raise exception 'You are already verified or have a request under review.' using errcode = '23514';
  end if;

  if v_role = 'farmer' then
    if p_document_type not in ('land_record', 'producer_group_certificate', 'agriculture_office_letter') then
      raise exception 'Choose one of the document types for farmers.' using errcode = '23514';
    end if;
    if p_registration_type is not null or p_registration_number is not null then
      raise exception 'Farmers do not give a registration number.' using errcode = '23514';
    end if;
  else
    if p_document_type not in ('gst_certificate', 'udyam_certificate', 'cin_certificate') then
      raise exception 'Choose one of the document types for companies.' using errcode = '23514';
    end if;
    if p_registration_type is null or p_registration_number is null then
      raise exception 'Companies must give a registration type and number.' using errcode = '23514';
    end if;
    if (p_document_type = 'gst_certificate' and p_registration_type <> 'gst')
       or (p_document_type = 'udyam_certificate' and p_registration_type <> 'udyam')
       or (p_document_type = 'cin_certificate' and p_registration_type <> 'cin') then
      raise exception 'The registration type must match the certificate.' using errcode = '23514';
    end if;
  end if;

  if p_document_path is null or p_document_path !~ ('^' || v_uid::text || '/[A-Za-z0-9._-]{1,120}$') then
    raise exception 'The document must be uploaded to your own folder.' using errcode = '23514';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'verification-docs' and o.name = p_document_path) then
    raise exception 'Upload the document first.' using errcode = '23514';
  end if;

  select count(*) into v_recent from public.verification_requests
   where profile_id = v_uid and created_at > now() - interval '30 days';
  if v_recent >= 3 then
    raise exception 'You can send at most 3 requests in 30 days. Please try again later.' using errcode = '54000';
  end if;

  insert into public.verification_requests (profile_id, document_type, registration_type, registration_number, document_path)
  values (v_uid, p_document_type, p_registration_type, p_registration_number, p_document_path)
  returning id into v_id;
  update public.profiles set verification = 'pending' where id = v_uid;
  return v_id;
end $$;

create function public.admin_verification_queue()
returns table (request_id uuid, profile_id uuid, role public.user_role, full_name text, company_name text,
               state text, district text, document_type text, registration_type public.reg_type,
               registration_number text, document_path text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  return query
    select r.id, r.profile_id, p.role, p.full_name, c.name, p.state, p.district, r.document_type,
           r.registration_type, r.registration_number, r.document_path, r.created_at
    from public.verification_requests r
    join public.profiles p on p.id = r.profile_id
    left join public.companies c on c.owner_id = p.id
    where r.status = 'pending'
    order by r.created_at;
end $$;

-- Returns the proof file path so the website can delete the file right after the decision.
create function public.admin_decide_verification(p_request_id uuid, p_approve boolean, p_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := (select auth.uid());
  v_req public.verification_requests; v_role public.user_role; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  select * into v_req from public.verification_requests where id = p_request_id for update;
  if not found then raise exception 'Request not found.' using errcode = '23514'; end if;
  if v_req.status <> 'pending' then raise exception 'This request was already decided.' using errcode = '23514'; end if;
  if not p_approve and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'Give a reason when rejecting.' using errcode = '23514';
  end if;
  select role into v_role from public.profiles where id = v_req.profile_id;

  update public.verification_requests
     set status = case when p_approve then 'verified' else 'rejected' end,
         reject_reason = case when p_approve then null else left(v_reason, 500) end,
         reviewed_by = v_admin, reviewed_at = now()
   where id = p_request_id;
  update public.profiles set verification = case when p_approve then 'verified' else 'rejected' end::public.verification_status
   where id = v_req.profile_id;

  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_req.profile_id, 'verification_decision',
          case when p_approve then 'Verification approved' else 'Verification rejected' end,
          case when p_approve then 'You can now use all features for your account.' else left(v_reason, 300) end,
          '/' || v_role::text || '/verification');
  insert into public.audit_logs (actor_id, action, target_table, target_id, details)
  values (v_admin, case when p_approve then 'verification_approved' else 'verification_rejected' end,
          'verification_requests', p_request_id, jsonb_build_object('profile_id', v_req.profile_id, 'role', v_role));
  return v_req.document_path;
end $$;

create function public.admin_mark_document_deleted(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  update public.verification_requests set document_path = null, document_deleted_at = now()
   where id = p_request_id and status <> 'pending' and document_path is not null;
  if found then
    insert into public.audit_logs (actor_id, action, target_table, target_id)
    values ((select auth.uid()), 'verification_document_deleted', 'verification_requests', p_request_id);
  end if;
end $$;

create function public.admin_undeleted_documents() returns table (request_id uuid, document_path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  return query select r.id, r.document_path from public.verification_requests r
   where r.status <> 'pending' and r.document_path is not null order by r.reviewed_at;
end $$;

-- Removes the badge. New listings and jobs are blocked afterwards; existing ones stay visible.
create function public.admin_revoke_verification(p_profile_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_role public.user_role; v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  if v_reason is null or char_length(v_reason) < 3 then raise exception 'Give a reason.' using errcode = '23514'; end if;
  select role into v_role from public.profiles where id = p_profile_id and verification = 'verified';
  if v_role is null then raise exception 'This account is not verified.' using errcode = '23514'; end if;
  update public.profiles set verification = 'unverified' where id = p_profile_id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (p_profile_id, 'verification_decision', 'Verification removed', left(v_reason, 300), '/' || v_role::text || '/verification');
  insert into public.audit_logs (actor_id, action, target_table, target_id, details)
  values ((select auth.uid()), 'verification_revoked', 'profiles', p_profile_id, jsonb_build_object('role', v_role));
end $$;

-- New functions are callable by everyone in PostgreSQL unless this is revoked explicitly. Every new
-- function in this project needs its own revoke and grant (the test 005_function_privileges checks it).
revoke all on function public.request_verification(text, text, public.reg_type, text),
  public.admin_verification_queue(), public.admin_decide_verification(uuid, boolean, text),
  public.admin_mark_document_deleted(uuid), public.admin_undeleted_documents(),
  public.admin_revoke_verification(uuid, text) from public, anon;

grant execute on function public.request_verification(text, text, public.reg_type, text),
  public.admin_verification_queue(), public.admin_decide_verification(uuid, boolean, text),
  public.admin_mark_document_deleted(uuid), public.admin_undeleted_documents(),
  public.admin_revoke_verification(uuid, text) to authenticated;
