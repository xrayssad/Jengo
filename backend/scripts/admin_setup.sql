-- Admin desk: verification storage, account status, and closing the public REST API.
-- Safe to run more than once. It deletes no rows.
--
-- The app reads and writes tables only through the backend (service_role). The browser uses
-- Supabase for sign-in only, so anon and authenticated need no table access. Before this file,
-- the *_all policies let anyone holding the public anon key set profiles.role to 'admin'.

begin;

alter table public.profiles
  add column if not exists status text,
  add column if not exists is_verified boolean not null default false,
  add column if not exists verified_type text,
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid,
  add column if not exists verified_name text,
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_reason text;

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  type text not null,
  legal_name text not null,
  doc_type text not null,
  fingerprint text,
  front_key text,
  back_key text,
  selfie_key text,
  business_doc_key text,
  shop_key text,
  status text not null default 'pending',
  reason_code text,
  reviewer_note text,
  reviewer uuid,
  flagged boolean not null default false,
  face_check jsonb,
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  delete_after timestamptz
);
create index if not exists verification_requests_status_idx
  on public.verification_requests (status, submitted_at);
create index if not exists verification_requests_fingerprint_idx
  on public.verification_requests (fingerprint);

create table if not exists public.verification_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  user_id uuid,
  request_id uuid,
  action text not null,
  reason_code text,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid,
  target_type text not null,
  target_id text not null,
  reason_code text not null,
  note text,
  created_at timestamptz not null default now()
);

-- Every public table: RLS on, no blanket policies, no anon/authenticated grants.
do $$
declare
  item record;
begin
  for item in
    select c.oid::regclass as rel
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  loop
    execute format('alter table %s enable row level security', item.rel);
    execute format('revoke all on table %s from public, anon, authenticated', item.rel);
    execute format('grant all on table %s to service_role', item.rel);
  end loop;
  for item in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and (policyname = tablename || '_all'
        or policyname in ('listings_update_all', 'listings_insert_all', 'listings_select_all'))
  loop
    execute format('drop policy %I on public.%I', item.policyname, item.tablename);
  end loop;
  if to_regprocedure('public.record_listing_view(uuid,text,integer)') is not null then
    revoke execute on function public.record_listing_view(uuid, text, integer) from public, anon, authenticated;
    grant execute on function public.record_listing_view(uuid, text, integer) to service_role;
  end if;
end $$;

-- Tables created later start closed too.
alter default privileges in schema public revoke all on tables from anon, authenticated;

commit;

notify pgrst, 'reload schema';
