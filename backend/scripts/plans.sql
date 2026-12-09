-- Ramani: house plans marketplace and designer profiles (Phase A).
-- Run once in the Supabase SQL editor AFTER the backend that contains app/plans is deployed,
-- and BEFORE PLANS_ENABLED is set to true. Safe to re-run.
-- Buckets: create plan-previews (PUBLIC) and plan-files (PRIVATE) in Supabase Storage.
-- The API also tries to create them on first upload. Never make plan-files public.
-- The API uses the service role key, so these tables keep RLS on with no policies:
-- the anon and authenticated roles cannot read or write them directly.

create table if not exists public.designer_profiles (
  id uuid primary key,
  seller_type text not null,
  display_name text not null,
  firm_name text not null default '',
  bio text not null default '',
  logo_url text not null default '',
  regions jsonb not null default '[]'::jsonb,
  services jsonb not null default '[]'::jsonb,
  languages jsonb not null default '["sw"]'::jsonb,
  price_from bigint,
  turnaround_days integer,
  phone text not null default '',
  whatsapp text not null default '',
  portfolio jsonb not null default '[]'::jsonb,
  response_minutes numeric,
  response_samples integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.designer_registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  body text not null,
  body_other text not null default '',
  number text not null,
  holder_name text not null default '',
  expires_on date not null,
  doc_key text,
  status text not null default 'pending',
  reviewer uuid,
  reviewer_note text,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists designer_registrations_user_idx on public.designer_registrations (user_id, submitted_at desc);
create index if not exists designer_registrations_status_idx on public.designer_registrations (status, submitted_at);

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null,
  code text not null,
  status text not null default 'draft',
  removed_by text,
  title text not null default '',
  description text not null default '',
  style text not null default '',
  readiness text not null default 'concept',
  floors integer,
  bedrooms integer,
  bathrooms integer,
  toilets integer,
  built_area_m2 numeric,
  footprint_w numeric,
  footprint_d numeric,
  min_plot_w numeric,
  min_plot_d numeric,
  min_plot_area numeric,
  ceiling_height numeric,
  cost_low bigint,
  cost_high bigint,
  price_from bigint,
  cover_url text,
  attributes jsonb not null default '{}'::jsonb,
  views_count integer not null default 0,
  saves_count integer not null default 0,
  inquiries_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint plans_status_check check (status in ('draft', 'published', 'paused', 'removed')),
  constraint plans_readiness_check check (readiness in ('concept', 'developed_design', 'permit_set_signed', 'construction_set'))
);
create unique index if not exists plans_code_idx on public.plans (code);
create index if not exists plans_seller_idx on public.plans (seller_id, updated_at desc);
create index if not exists plans_published_idx on public.plans (status, published_at desc);

create table if not exists public.plan_packages (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  name text not null,
  price bigint not null,
  license text not null,
  formats jsonb not null default '[]'::jsonb,
  modifications boolean not null default false,
  revisions integer not null default 0,
  delivery_days integer not null default 0,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint plan_packages_license_check check (license in ('single_build', 'unlimited_build', 'study_set'))
);
create index if not exists plan_packages_plan_idx on public.plan_packages (plan_id, position);

create table if not exists public.plan_media (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  seller_id uuid not null,
  kind text not null,
  url text not null,
  path text not null,
  source_key text not null default '',
  page integer not null default 0,
  position integer not null default 0,
  hash text,
  created_at timestamptz not null default now()
);
create index if not exists plan_media_plan_idx on public.plan_media (plan_id, position);
create index if not exists plan_media_hash_idx on public.plan_media (kind) where hash is not null;

create table if not exists public.plan_files (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  seller_id uuid not null,
  path text not null,
  name text not null,
  size bigint not null default 0,
  downloads integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists plan_files_plan_idx on public.plan_files (plan_id);

create table if not exists public.plan_saves (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create unique index if not exists plan_saves_unique_idx on public.plan_saves (plan_id, user_id);

create table if not exists public.plan_inquiries (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  seller_id uuid not null,
  buyer_id uuid not null,
  channel text not null default 'message',
  message text not null default '',
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index if not exists plan_inquiries_seller_idx on public.plan_inquiries (seller_id, created_at desc);

create table if not exists public.plan_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null,
  designer_id text not null default '',
  region text not null,
  plot_w numeric,
  plot_d numeric,
  plot_area numeric,
  bedrooms integer not null default 0,
  floors integer not null default 1,
  budget_low bigint,
  budget_high bigint,
  style_notes text not null default '',
  timeline text not null default '',
  sketch_url text not null default '',
  status text not null default 'open',
  accepted_quote_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists plan_requests_buyer_idx on public.plan_requests (buyer_id, created_at desc);
create index if not exists plan_requests_status_idx on public.plan_requests (status, created_at desc);

create table if not exists public.plan_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.plan_requests (id) on delete cascade,
  designer_id uuid not null,
  price bigint not null,
  days integer not null,
  message text not null default '',
  status text not null default 'sent',
  created_at timestamptz not null default now()
);
create unique index if not exists plan_quotes_unique_idx on public.plan_quotes (request_id, designer_id);

create table if not exists public.plan_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid,
  target_type text not null,
  target_id text not null,
  reason text not null,
  note text not null default '',
  claimant_name text,
  claimant_contact text,
  source text not null default 'user',
  status text not null default 'open',
  resolution text,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists plan_reports_status_idx on public.plan_reports (status, created_at desc);

create table if not exists public.plan_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_type text not null,
  target_id text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists plan_audit_target_idx on public.plan_audit (target_id, created_at desc);

alter table public.designer_profiles enable row level security;
alter table public.designer_registrations enable row level security;
alter table public.plans enable row level security;
alter table public.plan_packages enable row level security;
alter table public.plan_media enable row level security;
alter table public.plan_files enable row level security;
alter table public.plan_saves enable row level security;
alter table public.plan_inquiries enable row level security;
alter table public.plan_requests enable row level security;
alter table public.plan_quotes enable row level security;
alter table public.plan_reports enable row level security;
alter table public.plan_audit enable row level security;
