-- Migration 9: helper functions used by the access rules (Row Level Security policies).
-- All are security definer with a fixed search_path so they cannot be tricked and can read
-- profiles even though browser roles cannot. They return only yes/no answers or the caller's own ids.

-- Role of the caller. NULL when logged out, with no profile, or suspended.
create function public.app_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'admin' from public.profiles p
                   where p.id = (select auth.uid()) and p.status = 'active'), false)
$$;

create function public.is_active_profile(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_id and p.status = 'active')
$$;

-- The caller's own company id (NULL unless an active company account).
create function public.my_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.companies c
  join public.profiles p on p.id = c.owner_id
  where c.owner_id = (select auth.uid()) and p.status = 'active'
$$;

create function public.company_is_active(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.companies c join public.profiles p on p.id = c.owner_id
                 where c.id = p_company and p.status = 'active')
$$;

grant execute on function public.app_role(), public.is_admin(), public.is_active_profile(uuid),
  public.my_company_id(), public.company_is_active(uuid) to anon, authenticated;
