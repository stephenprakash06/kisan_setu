-- Migration 17 (Phase 11): administration and reporting.
-- Every admin function checks the caller is an active administrator. Changes, and every look at
-- private data (phone numbers, messages), are written to the audit log.

create function public.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'Only administrators can do this.' using errcode = '42501'; end if;
  return (select auth.uid());
end $$;

create function public.log_admin(p_action text, p_table text, p_target uuid, p_details jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, target_table, target_id, details)
  values ((select auth.uid()), p_action, p_table, p_target, p_details)
$$;

create function public.require_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := left(btrim(coalesce(p_reason, '')), 300);
begin
  if char_length(v) < 3 then raise exception 'Give a reason (at least 3 characters).' using errcode = '23514'; end if;
  return v;
end $$;
revoke all on function public.require_admin(), public.log_admin(text, text, uuid, jsonb), public.require_reason(text) from public, anon, authenticated;

-- ---------- overview ----------
create function public.admin_dashboard_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'farmers', (select count(*) from public.profiles where role = 'farmer'),
    'buyers', (select count(*) from public.profiles where role = 'buyer'),
    'companies', (select count(*) from public.profiles where role = 'company'),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'active_listings', (select count(*) from public.products where status = 'active'),
    'open_jobs', (select count(*) from public.jobs where status = 'open'),
    'pending_verifications', (select count(*) from public.verification_requests where status = 'pending'),
    'open_reports', (select count(*) from public.reports where status in ('open', 'investigating')),
    'confirmed_orders', (select count(*) from public.orders where status = 'confirmed'),
    'open_negotiations', (select count(*) from public.offers where status = 'open' and expires_at > now()));
end $$;

-- ---------- users ----------
create function public.admin_list_users(p_search text default null, p_role public.user_role default null,
  p_status public.account_status default null, p_limit int default 20, p_offset int default 0)
returns table (id uuid, role public.user_role, status public.account_status, verification public.verification_status,
               full_name text, email text, state text, district text, has_picture boolean, created_at timestamptz, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_like text := '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform public.require_admin();
  return query
    select p.id, p.role, p.status, p.verification, p.full_name, u.email::text, p.state, p.district,
           p.avatar_path is not null, p.created_at, count(*) over ()
      from public.profiles p join auth.users u on u.id = p.id
     where (p_role is null or p.role = p_role) and (p_status is null or p.status = p_status)
       and (p.full_name ilike v_like or u.email ilike v_like)
     order by p.created_at desc, p.id
     limit least(greatest(coalesce(p_limit, 20), 1), 50) offset greatest(coalesce(p_offset, 0), 0);
end $$;

create function public.admin_set_account_status(p_profile_id uuid, p_status public.account_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := public.require_admin(); v public.profiles; v_reason text;
begin
  select * into v from public.profiles where id = p_profile_id for update;
  if not found then raise exception 'User not found.' using errcode = '23514'; end if;
  if v.id = v_admin or v.role = 'admin' then raise exception 'Administrator accounts cannot be changed here.' using errcode = '23514'; end if;
  if p_status is null or v.status = p_status then raise exception 'The account already has that status.' using errcode = '23514'; end if;
  v_reason := case when p_status = 'suspended' then public.require_reason(p_reason) else nullif(left(btrim(coalesce(p_reason, '')), 300), '') end;
  update public.profiles set status = p_status where id = v.id;
  insert into public.notifications (user_id, type, title, body)
  values (v.id, 'moderation_notice', case when p_status = 'suspended' then 'Account suspended' else 'Account restored' end, v_reason);
  perform public.log_admin(case when p_status = 'suspended' then 'account_suspended' else 'account_reactivated' end, 'profiles', v.id, jsonb_build_object('reason', v_reason));
end $$;

-- ---------- content ----------
create function public.admin_remove_product(p_product_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_reason text; v public.products;
begin
  perform public.require_admin();
  v_reason := public.require_reason(p_reason);
  select * into v from public.products where id = p_product_id for update;
  if not found or v.status = 'removed' then raise exception 'This listing is already removed or does not exist.' using errcode = '23514'; end if;
  update public.products set status = 'removed' where id = v.id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v.farmer_id, 'moderation_notice', 'Listing removed', left(v.crop_name || ': ' || v_reason, 300), '/farmer/products');
  perform public.log_admin('product_removed', 'products', v.id, jsonb_build_object('reason', v_reason));
end $$;

create function public.admin_remove_job(p_job_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_reason text; v public.jobs; v_owner uuid;
begin
  perform public.require_admin();
  v_reason := public.require_reason(p_reason);
  select * into v from public.jobs where id = p_job_id for update;
  if not found or v.status = 'removed' then raise exception 'This job is already removed or does not exist.' using errcode = '23514'; end if;
  update public.jobs set status = 'removed' where id = v.id;
  select owner_id into v_owner from public.companies where id = v.company_id;
  insert into public.notifications (user_id, type, title, body, link_path)
  values (v_owner, 'moderation_notice', 'Job removed', left(v.title || ': ' || v_reason, 300), '/company/jobs');
  perform public.log_admin('job_removed', 'jobs', v.id, jsonb_build_object('reason', v_reason));
end $$;

-- returns the old storage path so the website can delete the file
create function public.admin_remove_avatar(p_profile_id uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_reason text; v_path text;
begin
  perform public.require_admin();
  v_reason := public.require_reason(p_reason);
  select avatar_path into v_path from public.profiles where id = p_profile_id for update;
  if v_path is null then raise exception 'This account has no picture.' using errcode = '23514'; end if;
  update public.profiles set avatar_path = null where id = p_profile_id;
  insert into public.notifications (user_id, type, title, body) values (p_profile_id, 'moderation_notice', 'Profile picture removed', v_reason);
  perform public.log_admin('avatar_removed', 'profiles', p_profile_id, jsonb_build_object('reason', v_reason));
  return v_path;
end $$;

-- admins need to see a picture file to be able to delete it through the storage service
create policy images_admin_select on storage.objects for select to authenticated
  using (bucket_id in ('product-images', 'avatars') and (select public.is_admin()));

-- ---------- private data: every look is logged ----------
create function public.admin_get_contact(p_profile_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_phone text;
begin
  perform public.require_admin();
  if not exists (select 1 from public.profiles where id = p_profile_id) then raise exception 'User not found.' using errcode = '23514'; end if;
  select phone into v_phone from public.profile_contacts where profile_id = p_profile_id;
  perform public.log_admin('phone_viewed', 'profile_contacts', p_profile_id);
  return v_phone;
end $$;

create function public.admin_list_conversations(p_profile_id uuid)
returns table (conversation_id uuid, other_name text, last_message_at timestamptz, message_count bigint)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  perform public.log_admin('conversations_listed', 'profiles', p_profile_id);
  return query
    select c.id, p.full_name, c.last_message_at, (select count(*) from public.messages m where m.conversation_id = c.id)
      from public.conversations c
      join public.profiles p on p.id = case when c.participant_a = p_profile_id then c.participant_b else c.participant_a end
     where p_profile_id in (c.participant_a, c.participant_b)
     order by coalesce(c.last_message_at, c.created_at) desc;
end $$;

create function public.admin_read_conversation(p_conversation_id uuid)
returns table (message_id bigint, sender_id uuid, sender_name text, body text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if not exists (select 1 from public.conversations where id = p_conversation_id) then raise exception 'Conversation not found.' using errcode = '23514'; end if;
  perform public.log_admin('messages_read', 'conversations', p_conversation_id);
  return query
    select m.id, m.sender_id, p.full_name, m.body, m.created_at
      from public.messages m join public.profiles p on p.id = m.sender_id
     where m.conversation_id = p_conversation_id order by m.id desc limit 200;
end $$;

-- ---------- trading activity ----------
create function public.admin_list_offers()
returns table (offer_id uuid, crop_name text, farmer_name text, buyer_name text, quantity numeric, price_per_unit numeric,
               status text, round_count smallint, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query
    select o.id, p.crop_name, f.full_name, b.full_name, o.quantity, o.price_per_unit,
           case when o.status = 'open' and o.expires_at <= now() then 'expired' else o.status::text end, o.round_count, o.updated_at
      from public.offers o join public.products p on p.id = o.product_id
      join public.profiles f on f.id = o.farmer_id join public.profiles b on b.id = o.buyer_id
     order by o.updated_at desc limit 100;
end $$;

create function public.admin_list_orders()
returns table (order_id uuid, crop_name text, farmer_name text, buyer_name text, quantity numeric, total_amount numeric,
               status public.order_status, cancel_reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query
    select r.id, p.crop_name, f.full_name, b.full_name, r.quantity, r.total_amount, r.status, r.cancel_reason, r.created_at
      from public.orders r join public.products p on p.id = r.product_id
      join public.profiles f on f.id = r.farmer_id join public.profiles b on b.id = r.buyer_id
     order by r.created_at desc limit 100;
end $$;

-- ---------- reports ----------
-- One unfinished report per person and target, and at most 10 reports a day.
create unique index reports_once_user on public.reports (reporter_id, reported_user_id) where status in ('open', 'investigating') and reported_user_id is not null;
create unique index reports_once_product on public.reports (reporter_id, reported_product_id) where status in ('open', 'investigating') and reported_product_id is not null;
create unique index reports_once_job on public.reports (reporter_id, reported_job_id) where status in ('open', 'investigating') and reported_job_id is not null;

create function public.limit_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'You can send at most 10 reports a day.' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger limit_reports before insert on public.reports for each row execute function public.limit_reports();
revoke all on function public.limit_reports() from public, anon, authenticated;

create function public.admin_list_reports(p_status public.report_status default null)
returns table (report_id uuid, reporter_name text, target_type text, target_id uuid, target_label text, target_owner_id uuid,
               reason public.report_reason, details text, status public.report_status, resolution_note text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return query
    select r.id, rp.full_name,
           case when r.reported_user_id is not null then 'user' when r.reported_product_id is not null then 'product' else 'job' end,
           coalesce(r.reported_user_id, r.reported_product_id, r.reported_job_id),
           coalesce(u.full_name, pr.crop_name, j.title),
           coalesce(r.reported_user_id, pr.farmer_id, c.owner_id),
           r.reason, r.details, r.status, r.resolution_note, r.created_at
      from public.reports r
      join public.profiles rp on rp.id = r.reporter_id
      left join public.profiles u on u.id = r.reported_user_id
      left join public.products pr on pr.id = r.reported_product_id
      left join public.jobs j on j.id = r.reported_job_id
      left join public.companies c on c.id = j.company_id
     where p_status is null or r.status = p_status
     order by (r.status in ('open', 'investigating')) desc, r.created_at desc limit 100;
end $$;

create function public.admin_resolve_report(p_report_id uuid, p_status public.report_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := public.require_admin(); v public.reports; v_note text;
begin
  select * into v from public.reports where id = p_report_id for update;
  if not found then raise exception 'Report not found.' using errcode = '23514'; end if;
  if v.status in ('resolved', 'dismissed') then raise exception 'This report is already closed.' using errcode = '23514'; end if;
  if p_status is null or p_status = 'open' or p_status = v.status then raise exception 'Choose a new status.' using errcode = '23514'; end if;
  v_note := case when p_status in ('resolved', 'dismissed') then public.require_reason(p_note) else nullif(left(btrim(coalesce(p_note, '')), 300), '') end;
  update public.reports set status = p_status, resolution_note = v_note,
         resolved_by = case when p_status in ('resolved', 'dismissed') then v_admin end,
         resolved_at = case when p_status in ('resolved', 'dismissed') then now() end
   where id = v.id;
  perform public.log_admin('report_' || p_status::text, 'reports', v.id);
end $$;

revoke all on function public.admin_dashboard_stats(), public.admin_list_users(text, public.user_role, public.account_status, int, int),
  public.admin_set_account_status(uuid, public.account_status, text), public.admin_remove_product(uuid, text), public.admin_remove_job(uuid, text),
  public.admin_remove_avatar(uuid, text), public.admin_get_contact(uuid), public.admin_list_conversations(uuid), public.admin_read_conversation(uuid),
  public.admin_list_offers(), public.admin_list_orders(), public.admin_list_reports(public.report_status),
  public.admin_resolve_report(uuid, public.report_status, text) from public, anon;
grant execute on function public.admin_dashboard_stats(), public.admin_list_users(text, public.user_role, public.account_status, int, int),
  public.admin_set_account_status(uuid, public.account_status, text), public.admin_remove_product(uuid, text), public.admin_remove_job(uuid, text),
  public.admin_remove_avatar(uuid, text), public.admin_get_contact(uuid), public.admin_list_conversations(uuid), public.admin_read_conversation(uuid),
  public.admin_list_offers(), public.admin_list_orders(), public.admin_list_reports(public.report_status),
  public.admin_resolve_report(uuid, public.report_status, text) to authenticated;
