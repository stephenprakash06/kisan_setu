-- DEMO DATA for LOCAL development only. Runs on "npm run db:reset".
-- Every account uses a fake example.com address and the demo password Demo#12345.
-- No admin account is created here: create it with docs/create-admin.md.
-- Seed phone numbers are fake placeholders.

create function pg_temp.mk_user(p_email text, p_role text, p_name text, p_extra jsonb default '{}'::jsonb)
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('Demo#12345', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('role', p_role, 'full_name', p_name) || p_extra, now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true),
    'email', now(), now(), now());
  return v_id;
end $$;

do $$
declare
  districts text[] := array['Kurnool','Anantapur','Kadapa','Chittoor','Guntur','Krishna','Nellore','Prakasam','Srikakulam','Visakhapatnam'];
  crop_list text[] := array['Tomato','Maize','Groundnut','Paddy','Chilli','Cotton','Banana','Onion','Turmeric','Sunflower'];
  f uuid[] := '{}'; c uuid[] := '{}'; b uuid[] := '{}'; co uuid[] := '{}';
  i int; k int; v_id uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid; o1 uuid; o2 uuid; o3 uuid; o4 uuid;
  j1 uuid; j2 uuid; j3 uuid; a1 uuid; ca uuid; cb uuid;
begin
  -- accounts
  for i in 1..10 loop f := f || pg_temp.mk_user(format('farmer%s@example.com', i), 'farmer', format('Demo Farmer %s', i)); end loop;
  for i in 1..5  loop
    v_id := pg_temp.mk_user(format('company%s@example.com', i), 'company', format('Demo Company Contact %s', i),
                            jsonb_build_object('company_name', format('Demo Agro Company %s', i)));
    c := c || v_id;
  end loop;
  for i in 1..6  loop b := b || pg_temp.mk_user(format('buyer%s@example.com', i), 'buyer', format('Demo Buyer %s', i)); end loop;

  -- farmers
  for i in 1..10 loop
    update public.profiles set state = 'Andhra Pradesh', district = districts[i], village = format('Demo Village %s', i),
      verification = case when i <= 8 then 'verified' when i = 9 then 'pending' else 'unverified' end::public.verification_status
      where id = f[i];
    update public.farmer_profiles set experience_years = 2 + i, crops = array[crop_list[i], crop_list[1 + (i % 10)]],
      skills = array['Drip irrigation','Organic methods'], resources = array['Tractor','Borewell'],
      availability = (case when i % 3 = 0 then 'limited' else 'available' end)::public.availability_status
      where profile_id = f[i];
    insert into public.profile_contacts (profile_id, phone) values (f[i], format('60000000%s', lpad(i::text, 2, '0')));
    if i <= 8 then
      insert into public.verification_requests (profile_id, document_type, status, document_deleted_at, reviewed_at)
      values (f[i], 'land_record', 'verified', now(), now());
    elsif i = 9 then
      insert into public.verification_requests (profile_id, document_type, document_path)
      values (f[i], 'land_record', 'seed-placeholder-no-file');
    end if;
  end loop;

  -- companies
  for i in 1..5 loop
    update public.profiles set state = 'Andhra Pradesh', district = districts[i],
      verification = case when i <= 3 then 'verified' when i = 4 then 'pending' else 'rejected' end::public.verification_status
      where id = c[i];
    update public.companies set description = 'Demo company that hires farmers for seasonal and contract work.',
      state = 'Andhra Pradesh', district = districts[i], contact_email = format('hr%s@example.com', i)
      where owner_id = c[i] returning id into v_id;
    co := co || v_id;
    insert into public.profile_contacts (profile_id, phone) values (c[i], format('61000000%s', lpad(i::text, 2, '0')));
    if i <= 3 then
      insert into public.verification_requests (profile_id, document_type, registration_type, registration_number, status, document_deleted_at, reviewed_at)
      values (c[i], 'gst_certificate', 'gst', '37AAAAA0000A1Z5', 'verified', now(), now());
    elsif i = 4 then
      insert into public.verification_requests (profile_id, document_type, registration_type, registration_number, document_path)
      values (c[i], 'udyam_certificate', 'udyam', 'UDYAM-AP-01-0000001', 'seed-placeholder-no-file');
    else
      insert into public.verification_requests (profile_id, document_type, registration_type, registration_number, status, reject_reason, document_deleted_at, reviewed_at)
      values (c[i], 'gst_certificate', 'gst', '37BBBBB0000B1Z5', 'rejected', 'Certificate did not match the company name.', now(), now());
    end if;
  end loop;

  -- buyers
  for i in 1..6 loop
    update public.profiles set state = 'Andhra Pradesh', district = districts[i] where id = b[i];
    update public.buyer_profiles set buyer_type = (array['retailer','wholesaler','processor','individual','exporter','retailer'])[i],
      business_name = format('Demo Trading %s', i) where profile_id = b[i];
  end loop;

  -- products: 4 per verified farmer; farmer 1 product 1 is the Tomato example (Rs 30 per kg, 400 kg)
  for i in 1..8 loop
    for k in 1..4 loop
      if i = 1 and k = 1 then
        insert into public.products (farmer_id, crop_name, quantity_available, unit, quality_grade, expected_price, state, district)
        values (f[i], 'Tomato', 400, 'kg', 'grade_a', 30, 'Andhra Pradesh', districts[i]);
      else
        insert into public.products (farmer_id, crop_name, quantity_available, unit, quality_grade, expected_price, state, district, village, status)
        values (f[i], crop_list[1 + ((i + k) % 10)], 100 + ((i * k * 50) % 900), (case when k = 4 then 'quintal' else 'kg' end)::public.product_unit,
          (array['ungraded','grade_a','grade_b','organic'])[k]::public.quality_grade, 15 + ((i * 7 + k * 5) % 60),
          'Andhra Pradesh', districts[i], format('Demo Village %s', i), (case when k = 3 and i = 5 then 'inactive' else 'active' end)::public.product_status);
      end if;
    end loop;
  end loop;

  -- negotiations
  select id into p1 from public.products where farmer_id = f[1] and crop_name = 'Tomato';
  select id into p2 from public.products where farmer_id = f[2] order by crop_name, id limit 1;
  select id into p3 from public.products where farmer_id = f[3] order by crop_name, id limit 1;
  select id into p4 from public.products where farmer_id = f[4] order by crop_name, id limit 1;

  -- tomato example: offer 25, counter 28, accepted, order for 100 kg
  insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, status, awaiting, round_count, expires_at)
  values (p1, f[1], b[1], 100, 28, 'accepted', 'farmer', 2, now() + interval '7 days') returning id into o1;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit) values
    (o1, b[1], 'offer', 100, 25), (o1, f[1], 'counteroffer', 100, 28), (o1, b[1], 'accept', 100, 28);
  insert into public.orders (offer_id, product_id, farmer_id, buyer_id, quantity, agreed_price_per_unit)
  values (o1, p1, f[1], b[1], 100, 28);
  update public.products set quantity_available = quantity_available - 100 where id = p1;

  insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, awaiting, expires_at)
  values (p2, f[2], b[2], 50, 20, 'farmer', now() + interval '7 days') returning id into o2;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit) values (o2, b[2], 'offer', 50, 20);

  insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, awaiting, round_count, expires_at)
  values (p3, f[3], b[3], 80, 30, 'buyer', 2, now() + interval '7 days') returning id into o3;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit) values
    (o3, b[3], 'offer', 80, 24), (o3, f[3], 'counteroffer', 80, 30);

  insert into public.offers (product_id, farmer_id, buyer_id, quantity, price_per_unit, status, round_count, expires_at)
  values (p4, f[4], b[4], 40, 10, 'rejected', 1, now() + interval '7 days') returning id into o4;
  insert into public.offer_history (offer_id, actor_id, action, quantity, price_per_unit) values
    (o4, b[4], 'offer', 40, 10), (o4, f[4], 'reject', null, null);

  -- jobs, applications, invitations
  insert into public.jobs (company_id, title, description, job_type, state, district, pay_amount, pay_period, skills_required, status)
  values (co[1], 'Seasonal harvest supervisor', 'Supervise a harvest team for the season.', 'seasonal', 'Andhra Pradesh', districts[1], 600, 'day', array['Harvesting'], 'open') returning id into j1;
  insert into public.jobs (company_id, title, description, job_type, state, district, status)
  values (co[1], 'Contract tomato growers needed', 'Grow tomatoes for us under a buy-back contract.', 'contract', 'Andhra Pradesh', districts[1], 'open') returning id into j2;
  insert into public.jobs (company_id, title, description, job_type, state, district, pay_amount, pay_period, status)
  values (co[2], 'Drip irrigation technician', 'Install and maintain drip irrigation.', 'full_time', 'Andhra Pradesh', districts[2], 18000, 'month', 'open') returning id into j3;
  insert into public.jobs (company_id, title, description, job_type, state, status)
  values (co[2], 'Packing line helper', 'Seasonal packing work.', 'daily_wage', 'Andhra Pradesh', 'open'),
         (co[3], 'Organic farming trainer', 'Train farmers in organic methods.', 'contract', 'Andhra Pradesh', 'open'),
         (co[3], 'Closed example job', 'This job is closed.', 'seasonal', 'Andhra Pradesh', 'closed');

  insert into public.applications (job_id, farmer_id, cover_note, status) values
    (j1, f[1], 'I have supervised harvests for years.', 'submitted'),
    (j1, f[2], null, 'shortlisted'),
    (j2, f[3], null, 'offered'),
    (j3, f[4], null, 'rejected');
  insert into public.invitations (job_id, company_id, farmer_id, message, expires_at)
  values (j1, co[1], f[5], 'We think you would be a good fit.', now() + interval '14 days');
  insert into public.applications (job_id, farmer_id, source, status) values (j2, f[6], 'invited', 'accepted') returning id into a1;
  insert into public.invitations (job_id, company_id, farmer_id, status, expires_at, application_id)
  values (j2, co[1], f[6], 'accepted', now() + interval '14 days', a1);

  -- one conversation with messages, one open report
  insert into public.conversations (participant_a, participant_b) values (least(f[1], b[1]), greatest(f[1], b[1])) returning id into v_id;
  insert into public.messages (conversation_id, sender_id, body) values
    (v_id, b[1], 'Hello, is the tomato still available?'),
    (v_id, f[1], 'Yes. I can deliver this week.');
  insert into public.reports (reporter_id, reported_product_id, reason, details)
  select b[2], id, 'misleading', 'Demo report: the description does not match the price.'
  from public.products where farmer_id = f[8] limit 1;
end $$;
