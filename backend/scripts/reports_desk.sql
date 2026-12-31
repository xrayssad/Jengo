-- Report handling for /admin/reports. Run after admin_setup.sql. Safe to run more than once.
begin;
alter table public.reports
  add column if not exists status text not null default 'open',
  add column if not exists resolution text,
  add column if not exists resolution_note text,
  add column if not exists resolved_by uuid,
  add column if not exists resolved_at timestamptz;
create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_target_idx on public.reports (target_type, target_id);
commit;
notify pgrst, 'reload schema';
