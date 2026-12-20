-- Migration 13 (Phase 7): small database support for the farmer dashboard.

-- 1. A listing with no stock left becomes "sold out" automatically.
create function public.auto_sold_out() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.quantity_available = 0 and new.status = 'active' then
    new.status := 'sold_out';
  end if;
  return new;
end $$;
create trigger auto_sold_out before insert or update on public.products
  for each row execute function public.auto_sold_out();

-- 2. Verification gate, tightened: ANY new product needs a verified farmer (not only active ones),
--    and so does re-activating a hidden one.
create or replace function public.require_verified_farmer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or (new.status = 'active' and old.status is distinct from 'active') then
    if not exists (select 1 from public.profiles where id = new.farmer_id and verification = 'verified') then
      raise exception 'Only verified farmers can list products' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

-- 3. get_my_profile also returns updated_at, so a changed profile picture is not served from a stale cache.
drop function public.get_my_profile();
create function public.get_my_profile()
returns table (id uuid, role public.user_role, status public.account_status,
               verification public.verification_status, full_name text, avatar_path text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.role, p.status, p.verification, p.full_name, p.avatar_path, p.updated_at
  from public.profiles p
  where p.id = (select auth.uid())
$$;
revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

-- Trigger functions must not be callable from the browser (every new function needs its own revoke).
revoke all on function public.auto_sold_out() from public, anon, authenticated;

-- A new listing with no stock is switched to sold_out by the trigger above, so inserts must allow that status.
drop policy products_insert on public.products;
create policy products_insert on public.products for insert to authenticated
  with check (farmer_id = (select auth.uid()) and (select public.app_role()) = 'farmer'
              and status in ('active', 'inactive', 'sold_out'));
