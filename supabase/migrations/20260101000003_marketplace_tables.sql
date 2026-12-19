-- Migration 3: marketplace tables.

create table public.products (
  id                 uuid primary key default gen_random_uuid(),
  farmer_id          uuid not null references public.farmer_profiles(profile_id) on delete restrict,
  crop_name          text not null check (char_length(btrim(crop_name)) between 2 and 80),
  crop_name_norm     text generated always as (lower(btrim(crop_name))) stored,
  variety            text check (char_length(variety) <= 80),
  description        text check (char_length(description) <= 2000),
  quantity_available numeric(12,2) not null check (quantity_available >= 0),
  unit               public.product_unit not null,
  quality_grade      public.quality_grade not null default 'ungraded',
  expected_price     numeric(12,2) not null check (expected_price > 0),
  state              text not null check (char_length(state) <= 60),
  district           text not null check (char_length(district) <= 60),
  village            text check (char_length(village) <= 80),
  harvest_date       date,
  available_from     date,
  available_until    date,
  status             public.product_status not null default 'active',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, farmer_id),
  check (available_until is null or available_from is null or available_until >= available_from)
);
create index products_browse on public.products (status, state, district, crop_name_norm);
create index products_crop_trgm on public.products using gin (crop_name_norm extensions.gin_trgm_ops);
create index on public.products (farmer_id);

create table public.product_images (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  sort_order   smallint not null default 0 check (sort_order between 0 and 2),   -- at most 3 images
  created_at   timestamptz not null default now(),
  unique (product_id, sort_order)
);

create table public.offers (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null,
  farmer_id      uuid not null,
  buyer_id       uuid not null references public.buyer_profiles(profile_id) on delete restrict,
  quantity       numeric(12,2) not null check (quantity > 0),
  price_per_unit numeric(12,2) not null check (price_per_unit > 0),
  status         public.offer_status not null default 'open',
  awaiting       public.negotiation_party not null default 'farmer',
  round_count    smallint not null default 1 check (round_count between 1 and 10),
  expires_at     timestamptz not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (product_id, farmer_id) references public.products(id, farmer_id) on delete restrict,
  unique (id, product_id, farmer_id, buyer_id)
);
create unique index one_open_offer_per_buyer_product on public.offers (product_id, buyer_id)
  where status = 'open';
create index on public.offers (farmer_id, status);
create index on public.offers (buyer_id, status);

create table public.offer_history (
  id             bigint generated always as identity primary key,
  offer_id       uuid not null references public.offers(id) on delete restrict,
  actor_id       uuid references public.profiles(id),
  action         public.offer_action not null,
  quantity       numeric(12,2) check (quantity > 0),
  price_per_unit numeric(12,2) check (price_per_unit > 0),
  note           text check (char_length(note) <= 500),
  created_at     timestamptz not null default now()
);
create index on public.offer_history (offer_id, id);

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  offer_id              uuid not null unique,
  product_id            uuid not null,
  farmer_id             uuid not null,
  buyer_id              uuid not null,
  quantity              numeric(12,2) not null check (quantity > 0),
  agreed_price_per_unit numeric(12,2) not null check (agreed_price_per_unit > 0),
  total_amount          numeric(14,2) generated always as (round(quantity * agreed_price_per_unit, 2)) stored,
  status                public.order_status not null default 'confirmed',
  cancelled_by          uuid references public.profiles(id),
  cancel_reason         text check (char_length(cancel_reason) <= 500),
  completed_at          timestamptz,
  cancelled_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  foreign key (offer_id, product_id, farmer_id, buyer_id)
    references public.offers(id, product_id, farmer_id, buyer_id) on delete restrict,
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check ((status = 'completed') = (completed_at is not null))
);
create index on public.orders (farmer_id, status);
create index on public.orders (buyer_id, status);
