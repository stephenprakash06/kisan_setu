-- Migration 4: recruitment tables.

create table public.jobs (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references public.companies(id) on delete restrict,
  title                 text not null check (char_length(btrim(title)) between 5 and 120),
  description           text not null check (char_length(description) <= 5000),
  requirements          text check (char_length(requirements) <= 3000),
  skills_required       text[] not null default '{}' check (cardinality(skills_required) <= 20),
  job_type              public.job_type not null,
  state                 text not null check (char_length(state) <= 60),
  district              text check (char_length(district) <= 60),
  pay_amount            numeric(12,2) check (pay_amount > 0),
  pay_period            public.pay_period,
  contract_terms        text check (char_length(contract_terms) <= 3000),
  availability_required text check (char_length(availability_required) <= 300),
  openings              smallint not null default 1 check (openings between 1 and 1000),
  start_date            date,
  application_deadline  date,
  status                public.job_status not null default 'draft',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (id, company_id),
  check ((pay_amount is null) = (pay_period is null))
);
create index on public.jobs (status, state, district);
create index on public.jobs (company_id);
create index on public.jobs using gin (skills_required);

create table public.applications (
  id                uuid primary key default gen_random_uuid(),
  job_id            uuid not null references public.jobs(id) on delete restrict,
  farmer_id         uuid not null references public.farmer_profiles(profile_id) on delete cascade,
  source            public.application_source not null default 'applied',
  cover_note        text check (char_length(cover_note) <= 1000),
  status            public.application_status not null default 'submitted',
  status_changed_at timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (job_id, farmer_id)
);
create index on public.applications (farmer_id, status);

create table public.invitations (
  id             uuid primary key default gen_random_uuid(),
  job_id         uuid not null,
  company_id     uuid not null,
  farmer_id      uuid not null references public.farmer_profiles(profile_id) on delete cascade,
  message        text check (char_length(message) <= 1000),
  status         public.invitation_status not null default 'pending',
  expires_at     timestamptz not null,
  application_id uuid unique references public.applications(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (job_id, company_id) references public.jobs(id, company_id) on delete restrict,
  unique (job_id, farmer_id)
);
create index on public.invitations (farmer_id, status);
