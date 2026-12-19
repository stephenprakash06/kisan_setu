-- Migration 10: table permissions and Row Level Security policies.
-- Principles: deny by default; identity only from auth.uid(); role only from public.profiles;
-- suspended accounts lose all write access (app_role() is NULL for them);
-- agreements (offers, orders, applications, invitations) have NO client write access at all;
-- admin reads most tables directly, but never messages, conversations or phone numbers
-- (those go through logged functions in a later phase).

-- ---------- profiles ----------
grant select (id, role, status, verification, full_name, avatar_path, state, district, created_at) on public.profiles to anon;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_path, state, district, village) on public.profiles to authenticated;

create policy profiles_select_public on public.profiles for select to anon
  using (role = 'farmer' and status = 'active');
create policy profiles_select_auth on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin())
         or (status = 'active' and (select public.app_role()) is not null));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.app_role()) is not null)
  with check (id = (select auth.uid()));

-- ---------- profile_contacts (private phone numbers) ----------
grant select, insert, update (phone), delete on public.profile_contacts to authenticated;
create policy contacts_select_own on public.profile_contacts for select to authenticated
  using (profile_id = (select auth.uid()));
create policy contacts_insert_own on public.profile_contacts for insert to authenticated
  with check (profile_id = (select auth.uid()) and (select public.app_role()) is not null);
create policy contacts_update_own on public.profile_contacts for update to authenticated
  using (profile_id = (select auth.uid()) and (select public.app_role()) is not null)
  with check (profile_id = (select auth.uid()));
create policy contacts_delete_own on public.profile_contacts for delete to authenticated
  using (profile_id = (select auth.uid()) and (select public.app_role()) is not null);

-- ---------- farmer_profiles (public farmer cards) ----------
grant select on public.farmer_profiles to anon, authenticated;
grant update (experience_years, bio, crops, skills, resources, availability, availability_note)
  on public.farmer_profiles to authenticated;
create policy farmers_select on public.farmer_profiles for select to anon, authenticated
  using ((select public.is_active_profile(profile_id)) or profile_id = (select auth.uid()) or (select public.is_admin()));
create policy farmers_update_own on public.farmer_profiles for update to authenticated
  using (profile_id = (select auth.uid()) and (select public.app_role()) = 'farmer')
  with check (profile_id = (select auth.uid()));

-- ---------- buyer_profiles ----------
grant select on public.buyer_profiles to authenticated;
grant update (buyer_type, business_name, about, interested_crops) on public.buyer_profiles to authenticated;
create policy buyers_select on public.buyer_profiles for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin())
         or exists (select 1 from public.offers o where o.buyer_id = profile_id and o.farmer_id = (select auth.uid())));
create policy buyers_update_own on public.buyer_profiles for update to authenticated
  using (profile_id = (select auth.uid()) and (select public.app_role()) = 'buyer')
  with check (profile_id = (select auth.uid()));

-- ---------- companies ----------
grant select on public.companies to authenticated;
grant update (name, description, state, district, address, website, contact_email, contact_phone)
  on public.companies to authenticated;
create policy companies_select on public.companies for select to authenticated
  using (owner_id = (select auth.uid()) or (select public.is_admin())
         or ((select public.is_active_profile(owner_id)) and (select public.app_role()) is not null));
create policy companies_update_own on public.companies for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.app_role()) = 'company')
  with check (owner_id = (select auth.uid()));

-- ---------- verification_requests (created by a function in the verification slice) ----------
grant select on public.verification_requests to authenticated;
create policy verification_select on public.verification_requests for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- products ----------
grant select on public.products to anon, authenticated;
grant insert (farmer_id, crop_name, variety, description, quantity_available, unit, quality_grade,
              expected_price, state, district, village, harvest_date, available_from, available_until, status)
  on public.products to authenticated;
grant update (crop_name, variety, description, quantity_available, unit, quality_grade, expected_price,
              state, district, village, harvest_date, available_from, available_until, status)
  on public.products to authenticated;
create policy products_select on public.products for select to anon, authenticated
  using ((status = 'active' and (select public.is_active_profile(farmer_id)))
         or farmer_id = (select auth.uid()) or (select public.is_admin()));
create policy products_insert on public.products for insert to authenticated
  with check (farmer_id = (select auth.uid()) and (select public.app_role()) = 'farmer'
              and status in ('active','inactive'));
create policy products_update on public.products for update to authenticated
  using (farmer_id = (select auth.uid()) and status <> 'removed' and (select public.app_role()) = 'farmer')
  with check (farmer_id = (select auth.uid()) and status in ('active','inactive','sold_out','archived'));

-- ---------- product_images (visible exactly when the product is visible) ----------
grant select on public.product_images to anon, authenticated;
grant insert (product_id, storage_path, sort_order), delete on public.product_images to authenticated;
grant update (sort_order) on public.product_images to authenticated;
create policy images_select on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy images_insert on public.product_images for insert to authenticated
  with check ((select public.app_role()) = 'farmer'
              and exists (select 1 from public.products p where p.id = product_id and p.farmer_id = (select auth.uid()))
              and storage_path like (select auth.uid())::text || '/' || product_id::text || '/%');
create policy images_update on public.product_images for update to authenticated
  using ((select public.app_role()) = 'farmer'
         and exists (select 1 from public.products p where p.id = product_id and p.farmer_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.farmer_id = (select auth.uid())));
create policy images_delete on public.product_images for delete to authenticated
  using ((select public.app_role()) = 'farmer'
         and exists (select 1 from public.products p where p.id = product_id and p.farmer_id = (select auth.uid())));

-- ---------- offers, offer_history, orders: read only for the parties and admin ----------
grant select on public.offers, public.offer_history, public.orders to authenticated;
create policy offers_select on public.offers for select to authenticated
  using (farmer_id = (select auth.uid()) or buyer_id = (select auth.uid()) or (select public.is_admin()));
create policy offer_history_select on public.offer_history for select to authenticated
  using (exists (select 1 from public.offers o where o.id = offer_id));
create policy orders_select on public.orders for select to authenticated
  using (farmer_id = (select auth.uid()) or buyer_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- jobs (logged-in farmers see open jobs; companies see their own) ----------
grant select on public.jobs to authenticated;
grant insert (company_id, title, description, requirements, skills_required, job_type, state, district,
              pay_amount, pay_period, contract_terms, availability_required, openings, start_date,
              application_deadline, status) on public.jobs to authenticated;
grant update (title, description, requirements, skills_required, job_type, state, district, pay_amount,
              pay_period, contract_terms, availability_required, openings, start_date,
              application_deadline, status) on public.jobs to authenticated;
create policy jobs_select on public.jobs for select to authenticated
  using ((select public.is_admin())
         or company_id = (select public.my_company_id())
         or (status = 'open' and (select public.app_role()) = 'farmer' and (select public.company_is_active(company_id))));
create policy jobs_insert on public.jobs for insert to authenticated
  with check (company_id = (select public.my_company_id()) and (select public.app_role()) = 'company'
              and status in ('draft','open'));
create policy jobs_update on public.jobs for update to authenticated
  using (company_id = (select public.my_company_id()) and status <> 'removed' and (select public.app_role()) = 'company')
  with check (company_id = (select public.my_company_id()) and status in ('draft','open','closed'));

-- ---------- applications, invitations: read only; changes go through functions ----------
grant select on public.applications, public.invitations to authenticated;
create policy applications_select on public.applications for select to authenticated
  using (farmer_id = (select auth.uid()) or (select public.is_admin())
         or exists (select 1 from public.jobs j where j.id = job_id and j.company_id = (select public.my_company_id())));
create policy invitations_select on public.invitations for select to authenticated
  using (farmer_id = (select auth.uid()) or company_id = (select public.my_company_id()) or (select public.is_admin()));

-- ---------- conversations and messages (participants only; no admin direct access) ----------
grant select on public.conversations to authenticated;
grant select, insert (conversation_id, sender_id, body) on public.messages to authenticated;
create policy conversations_select on public.conversations for select to authenticated
  using ((select auth.uid()) in (participant_a, participant_b));
create policy messages_select on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c
                 where c.id = conversation_id and (select auth.uid()) in (c.participant_a, c.participant_b)));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and (select public.app_role()) is not null
              and exists (select 1 from public.conversations c
                          where c.id = conversation_id and (select auth.uid()) in (c.participant_a, c.participant_b)));

-- ---------- notifications ----------
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- reports ----------
grant select on public.reports to authenticated;
grant insert (reporter_id, reported_user_id, reported_product_id, reported_job_id, reason, details) on public.reports to authenticated;
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and (select public.app_role()) is not null
              and (reported_user_id is null or reported_user_id <> (select auth.uid())));

-- ---------- audit_logs: admin read only; entries are written by functions ----------
grant select on public.audit_logs to authenticated;
create policy audit_select on public.audit_logs for select to authenticated using ((select public.is_admin()));
