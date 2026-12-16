# KisanSetu

Secure agricultural marketplace and farmer employment platform. React + Vite + Tailwind CSS on the front end, Supabase (PostgreSQL, Auth, Storage) behind it. Built with free tools only.

**Status:** Phase 4 (project setup) is done. There are no database tables or features yet; those come in later phases, in the order of the roadmap.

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
| `npm run db:start`, `db:stop`, `db:status`, `db:reset` | Local database control. `db:reset` rebuilds it from the migration files |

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
