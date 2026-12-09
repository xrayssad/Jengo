-- Ramani: orders paid outside Jengo, licences, verified reviews, saved designers.
-- Apply after plans.sql and plans_hardening.sql. Strictly additive (create ... if not
-- exists, add column if not exists). Safe to run more than once.

-- ------------------------------------------------------------ 1. orders

create table if not exists public.plan_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  -- Plans are only soft-deleted; restrict keeps order records if a row is removed by hand.
  plan_id uuid not null references public.plans (id) on delete restrict,
  -- Packages are rewritten when a plan is edited, so the package as ordered is in snapshot.
  package_id uuid,
  buyer_id uuid not null,
  seller_id uuid not null,
  snapshot jsonb not null default '{}'::jsonb,
  license text not null,
  price bigint not null default 0,
  currency text not null default 'TZS',
  status text not null default 'requested',
  buyer_note text not null default '',
  seller_note text not null default '',
  buyer_paid_at timestamptz,
  buyer_paid_note text not null default '',
  granted_at timestamptz,
  completed_at timestamptz,
  closed_by uuid,
  close_note text not null default '',
  dispute_by uuid,
  dispute_from text,
  dispute_reason text,
  dispute_note text not null default '',
  disputed_at timestamptz,
  resolution text,
  resolution_note text not null default '',
  resolved_by uuid,
  resolved_at timestamptz,
  refunded_at timestamptz,
  licence_no text,
  licence_path text,
  licence_void boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plan_orders_license_check check (license in ('single_build', 'unlimited_build', 'study_set')),
  constraint plan_orders_status_check check (
    status in ('requested', 'awaiting_payment', 'granted', 'completed', 'declined', 'cancelled', 'expired', 'disputed', 'refunded', 'revoked')
  ),
  constraint plan_orders_price_check check (price >= 0),
  constraint plan_orders_not_own_check check (buyer_id <> seller_id)
);
create unique index if not exists plan_orders_code_uidx on public.plan_orders (code);
create unique index if not exists plan_orders_licence_uidx on public.plan_orders (licence_no) where licence_no is not null;
create index if not exists plan_orders_buyer_idx on public.plan_orders (buyer_id, created_at desc);
create index if not exists plan_orders_seller_idx on public.plan_orders (seller_id, created_at desc);
create index if not exists plan_orders_status_idx on public.plan_orders (status, created_at desc);

-- Every transition, for disputes. Actions and ids only.
create table if not exists public.plan_order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.plan_orders (id) on delete restrict,
  actor_id uuid,
  kind text not null,
  from_status text,
  to_status text,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists plan_order_events_order_idx on public.plan_order_events (order_id, created_at);

-- ------------------------------------------------------------ 2. verified reviews

create table if not exists public.plan_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.plan_orders (id) on delete restrict,
  request_id uuid references public.plan_requests (id) on delete restrict,
  plan_id uuid,
  designer_id uuid not null,
  reviewer_id uuid not null,
  accuracy smallint not null,
  quality smallint not null,
  communication smallint not null,
  speed smallint not null,
  body text not null default '',
  reply text,
  replied_at timestamptz,
  status text not null default 'visible',
  hidden_note text,
  created_at timestamptz not null default now(),
  constraint plan_reviews_source_check check ((order_id is not null) <> (request_id is not null)),
  constraint plan_reviews_scores_check check (
    accuracy between 1 and 5 and quality between 1 and 5 and communication between 1 and 5 and speed between 1 and 5
  ),
  constraint plan_reviews_status_check check (status in ('visible', 'hidden'))
);
create unique index if not exists plan_reviews_order_uidx on public.plan_reviews (order_id) where order_id is not null;
create unique index if not exists plan_reviews_request_uidx on public.plan_reviews (request_id) where request_id is not null;
create index if not exists plan_reviews_designer_idx on public.plan_reviews (designer_id, created_at desc);
create index if not exists plan_reviews_plan_idx on public.plan_reviews (plan_id, created_at desc);

-- ------------------------------------------------------------ 3. saved designers, requests

create table if not exists public.designer_saves (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create unique index if not exists designer_saves_unique_idx on public.designer_saves (designer_id, user_id);
create index if not exists designer_saves_user_idx on public.designer_saves (user_id, created_at desc);

alter table public.plan_requests add column if not exists completed_at timestamptz;
alter table public.plan_requests add column if not exists engaged_at timestamptz;

-- ------------------------------------------------------------ 4. access

alter table public.plan_orders enable row level security;
alter table public.plan_order_events enable row level security;
alter table public.plan_reviews enable row level security;
alter table public.designer_saves enable row level security;
-- No policies: only the backend (service_role) reads and writes these tables.
