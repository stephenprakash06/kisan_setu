-- Migration 2: identity tables.

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          public.user_role not null,
  status        public.account_status not null default 'active',
  verification  public.verification_status not null default 'unverified',
  full_name     text not null check (char_length(btrim(full_name)) between 2 and 100),
  avatar_path   text check (avatar_path is null or avatar_path = id::text || '/avatar.webp'),
  state         text check (char_length(state) <= 60),
  district      text check (char_length(district) <= 60),
  village       text check (char_length(village) <= 80),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.profiles (role, status);

create table public.profile_contacts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  phone      text not null check (phone ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.farmer_profiles (
  profile_id        uuid primary key references public.profiles(id) on delete cascade,
  experience_years  smallint check (experience_years between 0 and 70),
  bio               text check (char_length(bio) <= 1000),
  crops             text[] not null default '{}' check (cardinality(crops) <= 30),
  skills            text[] not null default '{}' check (cardinality(skills) <= 30),
  resources         text[] not null default '{}' check (cardinality(resources) <= 30),
  availability      public.availability_status not null default 'available',
  availability_note text check (char_length(availability_note) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index on public.farmer_profiles using gin (crops);
create index on public.farmer_profiles using gin (skills);

create table public.buyer_profiles (
  profile_id       uuid primary key references public.profiles(id) on delete cascade,
  buyer_type       text not null default 'individual'
                   check (buyer_type in ('individual','retailer','wholesaler','processor','exporter')),
  business_name    text check (char_length(business_name) <= 120),
  about            text check (char_length(about) <= 1000),
  interested_crops text[] not null default '{}' check (cardinality(interested_crops) <= 30),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.companies (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null unique references public.profiles(id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 2 and 120),
  description   text check (char_length(description) <= 3000),
  state         text check (char_length(state) <= 60),
  district      text check (char_length(district) <= 60),
  address       text check (char_length(address) <= 300),
  website       text check (website ~* '^https://' and char_length(website) <= 200),
  contact_email text check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 200),
  contact_phone text check (contact_phone ~ '^[6-9][0-9]{9}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.verification_requests (
  id                  uuid primary key default gen_random_uuid(),
  profile_id          uuid not null references public.profiles(id) on delete cascade,
  document_type       text not null check (document_type in (
                        'land_record','producer_group_certificate','agriculture_office_letter',
                        'gst_certificate','udyam_certificate','cin_certificate')),
  registration_type   public.reg_type,
  registration_number text,
  document_path       text check (char_length(document_path) <= 300),
  document_deleted_at timestamptz,
  status              text not null default 'pending' check (status in ('pending','verified','rejected')),
  reject_reason       text check (char_length(reject_reason) <= 500),
  reviewed_by         uuid references public.profiles(id),
  reviewed_at         timestamptz,
  created_at          timestamptz not null default now(),
  check (
    (registration_type is null and registration_number is null)
    or (registration_type = 'gst'   and registration_number ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$')
    or (registration_type = 'udyam' and registration_number ~ '^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$')
    or (registration_type = 'cin'   and registration_number ~ '^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$')
  ),
  check (status <> 'rejected' or reject_reason is not null)
);
create unique index one_pending_verification on public.verification_requests (profile_id)
  where status = 'pending';
create index on public.verification_requests (status, created_at);
