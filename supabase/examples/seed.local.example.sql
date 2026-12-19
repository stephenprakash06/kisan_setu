-- LOCAL ADMIN FOR DEVELOPMENT ONLY.
-- "npm run db:reset" wipes every login, including an admin you made by hand. To get a local admin back
-- automatically after every reset:
--   1. Copy this file to supabase/seed.local.sql   (that name is git-ignored and never committed)
--   2. Optionally change the email and password below.
-- Use a throwaway password here. NEVER reuse your real admin password, and never use this on the cloud project.
-- The real (cloud) admin is created by hand: see docs/create-admin.md.

do $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := 'admin@example.com';
  v_password text := 'LocalAdmin#12345';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(v_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now());
  insert into public.profiles (id, role, status, verification, full_name)
  values (v_id, 'admin', 'active', 'verified', 'Local Administrator');
end $$;
