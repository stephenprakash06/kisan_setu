# KisanSetu

Secure agricultural marketplace and farmer employment platform. React + Vite + Tailwind CSS on the front end, Supabase (PostgreSQL, Auth, Storage) behind it. Built with free tools only.

**Status:** Phases 4, 5a and 5b are done: project setup, the database (19 tables, signup rule, integrity rules, demo data, tests) and sign-up, login, logout, password reset and role-based dashboard shells. Phase 6 (access rules) is done too. See `docs/access-rules.md`.

## What you need now (all free)

- Node.js 22 LTS
- Git and a GitHub account
- Docker Desktop, running (the local Supabase database runs in containers)
- VS Code

## First run

```bash
npm install
npm run db:start        # first run downloads container images; Docker must be running
```

`db:start` prints the local API URL and keys. Run `npm run db:status` to see them again. Then:

```bash
cp .env.example .env.local      # on Windows PowerShell: Copy-Item .env.example .env.local
# open .env.local and paste the PUBLISHABLE (anon) key. Nothing else.
npm run dev
```

Open http://localhost:5173/setup-check. It should say "Connected".

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the website locally |
| `npm test` | Unit and component tests |
| `npm run lint` | Code checks |
| `npm run secrets` | Fails if a secret key or a service-role key is in the project |
| `npm run build` | Production build |
| `npm run db:start`, `db:stop`, `db:status` | Local database control |
| `npm run db:reset` | Rebuilds the local database from the migration files and loads the demo data |
| `npm run db:test` | Runs the database tests in `supabase/tests/database` |

## First commit

```bash
git init
git add .
git commit -m "Phase 4: project setup"
# create an empty repository on GitHub, then:
git remote add origin <your repository address>
git push -u origin main
```

GitHub Actions then runs the secret check, lint, tests and build on every push.

## Rules that protect the project

1. Only the public (publishable / anon) key is ever used in the browser. The app refuses to start with a secret or service-role key.
2. `.env.local` is never committed (it is git-ignored). `npm run secrets` and CI check this.
3. Database changes are only made through files in `supabase/migrations/`, never by clicking in a dashboard. The database can always be rebuilt with `npm run db:reset`.
4. Only files named `features/*/api` will talk to Supabase (from Phase 5). Screens never call it directly.
5. The local configuration turns off automatic access for new tables (`auto_expose_new_tables: false`), so every table needs explicit permissions. The cloud project's default differs, so every migration will also set permissions explicitly.

## Accounts for later (not needed yet)

| When | What | Free option |
|---|---|---|
| End of Phase 5 | Supabase cloud project (demo and deployment) | Supabase free plan |
| Phase 5 | Email sending for sign-up and password reset | Brevo or Resend free tier |
| Phase 5 | Bot protection on sign-up | Cloudflare Turnstile or hCaptcha |
| Phase 12 | Hosting | Vercel Hobby (academic use) |

Check each provider's current free limits when you create the account.

## Folder map

```
supabase/        local database config, migrations, seed, database tests
src/app/         App, router, providers
src/lib/         Supabase client (anon key only), env validation, constants
src/features/    one folder per business area (empty until its phase)
src/components/  ui, layout, feedback
src/pages/       Landing, NotFound, SetupCheck (development only)
scripts/         secret scanner
.github/         CI and the keep-alive workflow (manual until Phase 5)
vercel.json      single-page-app routing and security headers
```

Notes: `vercel.json` has a strict Content-Security-Policy. It will need small additions when the CAPTCHA widget is added. The keep-alive workflow stays manual until Phase 5 adds a real database health check.

## Database (Phase 5a)

- `supabase/migrations/` holds seven ordered files: extensions and enums, identity tables, marketplace tables, recruitment tables, communication and governance tables, triggers and the signup rule, and the deny-by-default lockdown.
- **Signup rule:** a new login gets a profile only if its signup data says farmer, buyer or company. Anything else, including admin, creates no profile and therefore no access.
- **Verification gate in the database:** an unverified farmer cannot list a product and an unverified company cannot publish a job, whatever the website does.
- **Deny by default:** Row Level Security is on for all 19 tables and the browser roles have no table privileges. Phase 6 adds policies and grants one table at a time. RLS is enabled but not forced, because the security-definer functions that come in later phases rely on the table owner bypassing it. Phase 6 tests prove the policies.
- `db:reset` also loads `supabase/seed.sql`: 10 farmers, 5 companies, 6 buyers, 32 products, one confirmed order (the tomato example), jobs, applications, invitations, a conversation and a report.
- Demo logins (local only): `farmer1@example.com` to `farmer10@example.com`, `company1@example.com` to `company5@example.com`, `buyer1@example.com` to `buyer6@example.com`. Password for all: `Demo#12345`. Farmers 1 to 8 and companies 1 to 3 are verified, farmer 9 and company 4 are pending, farmer 10 is unverified and company 5 was rejected.
- The first administrator is created by hand: see `docs/create-admin.md`.

## Sign-up and login (Phase 5b)

After updating to this version, apply the new migration and the new local auth settings:

```bash
npm install
npm run db:stop
npm run db:start
npm run db:reset
npm run db:test      # 515 database tests
npm test             # 36 front-end tests
npm run dev
```

Then try it in the browser at http://localhost:5173:

1. **Register** as a farmer (or buyer or company). Local Supabase requires email confirmation, like the real project. The confirmation email never leaves your laptop. Open the local mail inbox at http://127.0.0.1:54324 (shown as the Mailpit/Inbucket URL by `npm run db:status`), click the link, then log in.
2. **Log in** with a demo account, for example `farmer1@example.com` with `Demo#12345`, and with your admin account. Each lands on its own dashboard shell.
3. **Forgot password** sends a reset link to the same local inbox.
4. Try the wrong role: while logged in as a farmer, open http://localhost:5173/admin. You should see "Not allowed".
5. The dashboards are shells. Only "Overview" is live; other menu items are greyed out until their phase.

What is deliberately not done yet:

- **CAPTCHA** on sign-up (needs a Cloudflare Turnstile or hCaptcha account) and **real email delivery** (needs a free SMTP provider). Both are set up together with the cloud project.
- **Table permissions** (Phase 6). Dashboards cannot show real data until then.

Auth settings changed in `supabase/config.jsonc`: password at least 8 characters with letters and digits, site address `http://localhost:5173`, redirect addresses for login and password reset, email confirmation on.

## Warning: db:reset deletes logins you created by hand

`npm run db:reset` rebuilds the local database from scratch. Demo accounts come back from `supabase/seed.sql`, but anything created by hand, including an administrator and any account you registered through the website, is deleted.

To get a local administrator back after every reset, copy `supabase/examples/seed.local.example.sql` to `supabase/seed.local.sql` (git-ignored). It creates `admin@example.com` with the throwaway password in that file. Use it for local development only. The real administrator on the cloud project is created by hand once (`docs/create-admin.md`) and a reset never touches it.

## Access rules (Phase 6)

- Migrations 9 to 11 add the helper functions, table permissions and policies, and storage buckets and rules. Summary table: `docs/access-rules.md`.
- `npm run db:test` now includes 116 attack-style tests (`003_access_rules.test.sql`). Each one runs a query as a real database role (visitor, farmer, buyer, company, admin, suspended user) and checks it is allowed or refused.
- After pulling this version run `npm run db:reset` and then `npm run db:test`. All 515 should pass. Local API row limit is now 100.
- Not covered yet (needs the functions built in later phases): offers, orders, hiring changes, verification decisions and admin actions. Until then those tables are read-only for everyone.

## Verification (Phase 6b)

- Farmers and companies open **Verification** in their dashboard, choose a proof document (companies also give a GST, Udyam or CIN number) and send it. Only administrators can see the file, and it is deleted after the decision.
- Administrators open **Verification** in the admin dashboard: queue, view the document (link works for 1 minute), tick the two checks, approve or reject (a reason is required to reject). The user gets a notification record and an audit entry is written.
- Until approved, a farmer cannot list products and a company cannot publish jobs. The database enforces this.
- If the file deletion step fails after a decision, the decision is still saved. Use **Delete pending documents** on the admin page to retry.
- Known limitation: if a request is refused after the file was uploaded (for example a rate limit), the uploaded file stays in private storage because users cannot delete files. The screen checks for this case before uploading. A maintenance clean-up comes in Phase 12.
- New migration `20260101000012_verification_functions.sql`. New tests: `004_verification.test.sql` (54 checks, including approve then list a product) and `005_function_privileges.test.sql`, which lists exactly which database functions the browser may call. Every new function must revoke public access and be added to that list.

## Farmer dashboard (Phase 7)

- **Profile:** `/farmer/profile`. Picture, name, mobile number (private), state, district, village, experience, crops, skills, resources, availability. The picture is cropped to a 256 px square in the browser and stored at `<user id>/avatar.webp`.
- **My products:** `/farmer/products`. List with status filter; add, edit, activate, deactivate, archive and restore. Only verified farmers can add products. Archiving needs a second click.
- **Product form:** up to 3 pictures per product, resized in the browser (longest side 1280 px). Crop name and unit lock once a buyer has made an offer. A listing with zero stock becomes "sold out" automatically.
- **Overview:** active listings, open offers and confirmed orders for the signed-in farmer.
- New migration `20260101000013_products_support.sql` and tests `006_products_support.test.sql`.
- Fixed a bug found by the tests: submitting a form without touching a text box showed "Invalid input: expected string, received undefined". All forms now have complete defaults and show plain messages.

## Marketplace and negotiation (Phase 8)

- **Public pages (no login):** `/products` (search by crop, state, district, quality, price range, minimum quantity; sort; 12 per page), `/products/:id` (details, pictures, public farmer card) and `/farmers` (public farmer cards). Making an offer needs a buyer login; visitors are sent to log in and come back to the same product.
- **Buyers:** make an offer on a product page, then follow it under **My offers**. Revise, accept the farmer's counteroffer, or withdraw (any time while it is open). **Orders** shows confirmed orders. **Profile** edits name, phone (private), location, buyer type and the crops they want.
- **Farmers:** **Offers** shows negotiations grouped by whose turn it is. Accept, counter or decline. **Orders** lets either side mark an order completed or cancel it with a reason (cancelling returns the stock).
- **Rules (all enforced by the database):** one open negotiation per buyer and product; only the side whose turn it is can answer; at most 10 rounds; 7 days to answer (the clock restarts at each answer); at most 20 open negotiations per buyer; accepting locks the product, checks the stock, creates the order and reduces the stock in one step, so the last stock can never be sold twice.
- Migration `20260101000014_negotiation_functions.sql`; tests `007_negotiation.test.sql` (82 checks). A real two-session test confirmed that two simultaneous acceptances for the last stock give exactly one order.
- Not yet: messaging between buyer and farmer (Phase 10), the notification bell (Phase 10). Notifications are already saved in the database.

## Company hiring (Phase 9)

- **Companies:** *Company profile* (with logo picture), *Find farmers* (filter by crop, skill, state, district, experience, availability, verified), *My jobs* (drafts, publish, close, reopen; publishing needs a verified company), *Applications* (shortlist, make offer, decline) and *Invitations* (withdraw).
- **Farmers:** *Jobs* (open jobs board and detail page, apply with a note) and *Applications* (accept or decline invitations, accept an offer, withdraw).
- **Public:** `/farmers` has the same filters and each farmer has a profile page. Village and phone are never shown.
- **Rules (enforced by the database):** one application per farmer and job; a farmer accepts only after an offer; a job with N openings closes when N are hired, so the last place cannot be taken twice; one invitation per farmer and job, which expires after 14 days and can be sent again after a decline, withdrawal or expiry; at most 30 invitations per company per day; verification is not needed to apply.
- Migration `20260101000015_hiring_functions.sql`; tests `008_hiring.test.sql` (109 checks). A real two-session test confirmed two farmers cannot both take the last place.

## Messaging and notifications (Phase 10)

- **Message** buttons on offers, orders, applications and invitations open a conversation. A conversation can start only between people who already have an offer, application or invitation between them; admins are never a partner.
- Messages are plain text (up to 2,000 characters), cannot be edited or deleted, and are limited to 20 per minute. Open screens refresh every 10 seconds.
- **Notifications** in the dashboard header show the unread count (checked every 30 seconds). Opening one marks it read and goes to the right page.
- Migration `20260101000016_messaging_functions.sql`; tests `009_messaging.test.sql` (32 checks).

## Administration and reporting (Phase 11)

- **Admin dashboard:** Overview counts, Verification, Users (suspend, reactivate, remove verified badge, remove picture), Listings and Jobs (remove with a reason), Activity (negotiations and orders), Reports and Audit log.
- **Private data:** administrators see phone numbers and messages only through functions that write an audit entry for every look. Direct table access stays closed.
- **Reports:** logged-in users can report a listing, job or person. One open report per target, at most 10 a day.
- Administrator accounts cannot be suspended or changed from the screens.
- Known limitation: a removed listing is hidden from the site, but its picture files remain reachable by their direct address until a later clean-up.
- Migration `20260101000017_admin_functions.sql`; tests `010_admin.test.sql` (55 checks).
