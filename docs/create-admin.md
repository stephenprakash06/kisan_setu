# Creating the first administrator

Administrators are never created through the website. The project owner does this once, by hand,
for the local database and again for the cloud project.

1. Open the Supabase dashboard. Locally this is Studio at http://127.0.0.1:54323 (shown by `npm run db:status`).
2. Go to Authentication, Users, Add user. Enter the administrator's email address and a strong password
   that you choose yourself. Tick "Auto confirm user". Do not create this user through the website
   sign-up page, and never share the password.
3. Because this user was created without a role in its sign-up data, the database creates no profile for it.
4. Open the SQL editor and run the statement below, replacing the placeholder with the same email address.
   This runs with owner rights and cannot be reached from the website.

```sql
insert into public.profiles (id, role, status, verification, full_name)
select id, 'admin', 'active', 'verified', 'Administrator'
from auth.users
where email = 'REPLACE_WITH_ADMIN_EMAIL'
on conflict (id) do nothing;

select id, role from public.profiles where role = 'admin';
```

The last line should show exactly one row. Do not save the real email address in any file in this
repository. Before any public demo, turn on two-factor authentication for this account (planned for Phase 12).
A profile's role can never be changed afterwards, so if you used the website sign-up by mistake, delete
that user and start again with a different email.
