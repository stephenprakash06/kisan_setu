-- Phase 5 / migration 1: extensions, enums, shared helpers, privilege baseline.

create extension if not exists pg_trgm with schema extensions;

-- Deny by default: objects created later in this schema are NOT reachable by the browser
-- roles until a migration grants access explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create type public.user_role           as enum ('farmer','buyer','company','admin');
create type public.account_status      as enum ('active','suspended');
create type public.verification_status as enum ('unverified','pending','verified','rejected');
create type public.availability_status as enum ('available','limited','unavailable');
create type public.product_unit        as enum ('kg','quintal','tonne','dozen','piece','litre','bag');
create type public.quality_grade       as enum ('ungraded','grade_a','grade_b','grade_c','organic');
create type public.product_status      as enum ('active','inactive','sold_out','archived','removed');
create type public.offer_status        as enum ('open','accepted','rejected','withdrawn','expired');
create type public.negotiation_party   as enum ('farmer','buyer');
create type public.offer_action        as enum ('offer','counteroffer','accept','reject','withdraw','expire');
create type public.order_status        as enum ('confirmed','completed','cancelled');
create type public.job_type            as enum ('full_time','seasonal','contract','daily_wage');
create type public.pay_period          as enum ('day','month','season','contract_total');
create type public.job_status          as enum ('draft','open','closed','removed');
create type public.application_source  as enum ('applied','invited');
create type public.application_status  as enum ('submitted','shortlisted','offered','accepted','rejected','withdrawn');
create type public.invitation_status   as enum ('pending','accepted','declined','withdrawn','expired');
create type public.report_reason       as enum ('fraud','spam','inappropriate','misleading','harassment','other');
create type public.report_status       as enum ('open','investigating','resolved','dismissed');
create type public.reg_type            as enum ('gst','udyam','cin');

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;
