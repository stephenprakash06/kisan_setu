-- Migration 5: communication and governance tables.

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  participant_a   uuid not null references public.profiles(id) on delete cascade,
  participant_b   uuid not null references public.profiles(id) on delete cascade,
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  check (participant_a < participant_b),
  unique (participant_a, participant_b)
);
create index on public.conversations (participant_b);

create table public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  body            text not null check (char_length(btrim(body)) between 1 and 2000),
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index on public.messages (conversation_id, id desc);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  type       text not null check (type in ('offer_received','offer_countered','offer_accepted',
             'offer_rejected','order_update','application_received','application_update',
             'invitation_received','invitation_response','message_received',
             'verification_decision','moderation_notice')),
  title      text not null check (char_length(title) <= 120),
  body       text check (char_length(body) <= 300),
  link_path  text check (link_path like '/%' and char_length(link_path) <= 200),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, read_at, created_at desc);

create table public.reports (
  id                  uuid primary key default gen_random_uuid(),
  reporter_id         uuid not null references public.profiles(id) on delete cascade,
  reported_user_id    uuid references public.profiles(id) on delete cascade,
  reported_product_id uuid references public.products(id) on delete cascade,
  reported_job_id     uuid references public.jobs(id) on delete cascade,
  reason              public.report_reason not null,
  details             text check (char_length(details) <= 1000),
  status              public.report_status not null default 'open',
  resolution_note     text check (char_length(resolution_note) <= 1000),
  resolved_by         uuid references public.profiles(id),
  resolved_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (num_nonnulls(reported_user_id, reported_product_id, reported_job_id) = 1)
);
create index on public.reports (status, created_at desc);

create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles(id),
  action       text not null check (char_length(action) <= 80),
  target_table text not null,
  target_id    uuid,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);
