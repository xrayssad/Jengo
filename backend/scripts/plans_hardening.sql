-- Ramani hardening. Run AFTER backend/scripts/plans.sql. Safe to run more than once.
-- Adds: private request attachments, scan status on files, atomic counters,
-- a shared rate-limit table and plan chat blocks.
-- Every function here is for the API's service role only: execute is revoked from
-- public, anon and authenticated so nobody can call them through PostgREST.

-- ------------------------------------------------------------ 1. request attachments (private bucket)

create table if not exists public.plan_request_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.plan_requests (id) on delete cascade,
  owner_id uuid not null,
  path text not null,
  name text not null,
  mime text not null,
  size bigint not null default 0,
  scan_status text not null default 'pending',
  scan_note text not null default '',
  scanned_at timestamptz,
  created_at timestamptz not null default now(),
  constraint plan_request_files_scan_chk check (scan_status in ('pending', 'clean', 'rejected'))
);
create index if not exists plan_request_files_request_idx on public.plan_request_files (request_id, created_at);

-- Sketches were a public URL in the first draft. Attachments replace them. The old
-- sketch_url column (if any) is left in place and unused: migrations here are additive only.

-- ------------------------------------------------------------ 4. scan status

alter table public.plan_files add column if not exists scan_status text not null default 'pending';
alter table public.plan_files add column if not exists scan_note text not null default '';
alter table public.plan_files add column if not exists scanned_at timestamptz;
alter table public.plan_media add column if not exists scan_status text not null default 'clean';
alter table public.designer_registrations add column if not exists doc_scan_status text not null default 'pending';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plan_files_scan_chk') then
    alter table public.plan_files add constraint plan_files_scan_chk check (scan_status in ('pending', 'clean', 'rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'designer_registrations_scan_chk') then
    alter table public.designer_registrations add constraint designer_registrations_scan_chk check (doc_scan_status in ('pending', 'clean', 'rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'plan_media_scan_chk') then
    alter table public.plan_media add constraint plan_media_scan_chk check (scan_status in ('pending', 'clean', 'rejected'));
  end if;
end $$;

-- ------------------------------------------------------------ 2. atomic counters

create table if not exists public.plan_view_marks (
  plan_id uuid not null references public.plans (id) on delete cascade,
  viewer_key text not null,
  window_start timestamptz not null,
  primary key (plan_id, viewer_key, window_start)
);

-- First run only: existing rows get the day they were made, not today. If one buyer
-- asked twice on the same day by the same channel, the unique index below fails; the
-- runbook has the query that finds those rows before this script runs.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'plan_inquiries' and column_name = 'day') then
    alter table public.plan_inquiries add column day date;
    update public.plan_inquiries set day = (created_at at time zone 'UTC')::date;
    alter table public.plan_inquiries alter column day set default current_date;
    alter table public.plan_inquiries alter column day set not null;
  end if;
end $$;
create unique index if not exists plan_inquiries_daily_uidx on public.plan_inquiries (plan_id, buyer_id, channel, day);

create or replace function public.plan_record_view(p_plan uuid, p_viewer text, p_window_minutes int default 30)
returns table(counted boolean, views_count integer)
language plpgsql
as $$
declare
  mins integer := greatest(1, least(coalesce(p_window_minutes, 30), 1440));
  start_at timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / (mins * 60)) * (mins * 60));
  inserted integer;
  total integer;
begin
  insert into public.plan_view_marks (plan_id, viewer_key, window_start)
  values (p_plan, left(p_viewer, 200), start_at)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 1 then
    update public.plans p set views_count = p.views_count + 1 where p.id = p_plan returning p.views_count into total;
  else
    select p.views_count into total from public.plans p where p.id = p_plan;
  end if;
  if random() < 0.01 then
    delete from public.plan_view_marks m where m.window_start < now() - interval '2 days';
  end if;
  return query select inserted = 1, coalesce(total, 0);
end $$;

create or replace function public.plan_set_saved(p_plan uuid, p_user uuid, p_on boolean)
returns table(changed boolean, saves_count integer)
language plpgsql
as $$
declare
  n integer := 0;
  total integer;
begin
  if p_on then
    insert into public.plan_saves (plan_id, user_id) values (p_plan, p_user)
    on conflict (plan_id, user_id) do nothing;
    get diagnostics n = row_count;
    if n = 1 then
      update public.plans p set saves_count = p.saves_count + 1 where p.id = p_plan returning p.saves_count into total;
    end if;
  else
    delete from public.plan_saves s where s.plan_id = p_plan and s.user_id = p_user;
    get diagnostics n = row_count;
    if n > 0 then
      update public.plans p set saves_count = greatest(0, p.saves_count - n) where p.id = p_plan returning p.saves_count into total;
    end if;
  end if;
  if total is null then
    select p.saves_count into total from public.plans p where p.id = p_plan;
  end if;
  return query select n > 0, coalesce(total, 0);
end $$;

create or replace function public.plan_record_inquiry(p_plan uuid, p_seller uuid, p_buyer uuid, p_channel text, p_message text)
returns table(counted boolean, inquiries_count integer)
language plpgsql
as $$
declare
  is_new boolean;
  total integer;
begin
  insert into public.plan_inquiries as i (plan_id, seller_id, buyer_id, channel, message, day)
  values (p_plan, p_seller, p_buyer, p_channel, coalesce(p_message, ''), current_date)
  on conflict (plan_id, buyer_id, channel, day)
  do update set message = case when excluded.message <> '' then excluded.message else i.message end
  returning (xmax = 0) into is_new;
  if is_new then
    update public.plans p set inquiries_count = p.inquiries_count + 1 where p.id = p_plan returning p.inquiries_count into total;
  else
    select p.inquiries_count into total from public.plans p where p.id = p_plan;
  end if;
  return query select is_new, coalesce(total, 0);
end $$;

create or replace function public.plan_take_download(p_table text, p_file uuid, p_limit int)
returns table(allowed boolean, remaining integer)
language plpgsql
as $$
declare
  used integer;
begin
  if p_table <> 'plan_files' then
    raise exception 'unsupported table %', p_table;
  end if;
  update public.plan_files f set downloads = f.downloads + 1
  where f.id = p_file and f.downloads < p_limit
  returning f.downloads into used;
  if used is null then
    return query select false, 0;
  else
    return query select true, greatest(0, p_limit - used);
  end if;
end $$;

-- ------------------------------------------------------------ 3. shared rate limits

create table if not exists public.plan_throttle (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

create or replace function public.plan_throttle_hit(p_key text, p_limit int, p_seconds int)
returns table(allowed boolean, hits integer, retry_after integer)
language plpgsql
as $$
declare
  secs integer := greatest(1, coalesce(p_seconds, 60));
  now_at timestamptz := clock_timestamp();
  start_at timestamptz := to_timestamp(floor(extract(epoch from now_at) / secs) * secs);
  total integer;
begin
  insert into public.plan_throttle as t (key, window_start, hits)
  values (left(p_key, 200), start_at, 1)
  on conflict (key, window_start) do update set hits = t.hits + 1
  returning t.hits into total;
  if random() < 0.01 then
    delete from public.plan_throttle t where t.window_start < now_at - interval '2 days';
  end if;
  return query select total <= p_limit, total,
    greatest(1, ceil(extract(epoch from (start_at + make_interval(secs => secs) - now_at))))::integer;
end $$;

-- ------------------------------------------------------------ 5. plan chat blocks

create table if not exists public.plan_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null,
  blocked_id uuid not null,
  created_at timestamptz not null default now()
);
create unique index if not exists plan_blocks_pair_uidx on public.plan_blocks (blocker_id, blocked_id);

-- ------------------------------------------------------------ access

alter table public.plan_request_files enable row level security;
alter table public.plan_view_marks enable row level security;
alter table public.plan_throttle enable row level security;
alter table public.plan_blocks enable row level security;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.plan_record_view(uuid, text, integer)',
    'public.plan_set_saved(uuid, uuid, boolean)',
    'public.plan_record_inquiry(uuid, uuid, uuid, text, text)',
    'public.plan_take_download(text, uuid, integer)',
    'public.plan_throttle_hit(text, integer, integer)'
  ] loop
    execute format('revoke all on function %s from public', fn);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon', fn);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on function %s from authenticated', fn);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', fn);
    end if;
  end loop;
end $$;
