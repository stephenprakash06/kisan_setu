-- Migration 7: deny-by-default baseline for every table. Phase 6 adds the policies and grants.
--
-- Row Level Security is ENABLED (not FORCED): browser roles are never table owners, and the
-- security-definer functions rely on the owner bypassing RLS. Phase 6 tests prove the policies.

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on table public.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;

revoke all on all sequences in schema public from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Public health check, used by the keep-alive workflow. Returns no data.
create function public.health() returns text
language sql stable set search_path = '' as $$ select 'ok'::text $$;
grant execute on function public.health() to anon, authenticated;
