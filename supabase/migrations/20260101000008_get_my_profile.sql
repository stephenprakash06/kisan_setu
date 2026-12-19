-- Migration 8: lets a logged-in user read ONLY their own account state (role, status, verification).
-- The website needs this to choose the right dashboard. Table policies for profiles arrive in Phase 6.

create function public.get_my_profile()
returns table (id uuid, role public.user_role, status public.account_status,
               verification public.verification_status, full_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.role, p.status, p.verification, p.full_name, p.avatar_path
  from public.profiles p
  where p.id = (select auth.uid())
$$;

revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;
