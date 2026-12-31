-- HC Governance Polish (100% MIR parity):
-- 1. Dynamic governance settings (culture values, weekly schedule)
-- 2. Governance audit logs for key workflow transitions
-- 3. Meeting participants & private media_files attachments
-- 4. KPI Exception required_participant_ids

create table if not exists public.hc_governance_settings (
  key text primary key check (length(trim(key)) > 0),
  value text not null default '',
  description text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists hc_governance_settings_touch on public.hc_governance_settings;
create trigger hc_governance_settings_touch
  before update on public.hc_governance_settings
  for each row execute function public.hc_touch_updated_at();

alter table public.hc_governance_settings enable row level security;

drop policy if exists hc_governance_settings_select on public.hc_governance_settings;
create policy hc_governance_settings_select
  on public.hc_governance_settings for select to authenticated
  using (public.is_hc_member());

drop policy if exists hc_governance_settings_write on public.hc_governance_settings;
create policy hc_governance_settings_write
  on public.hc_governance_settings for all to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

insert into public.hc_governance_settings (key, value, description) values
  ('culture_values', 'Integrity, Ownership, Collaboration, Excellence, Customer Focus', 'Daftar nilai budaya Reethau (pisahkan dengan koma)'),
  ('culture_session_week', '3', 'Minggu pelaksanaan rutin Culture Session setiap bulan (1-4)'),
  ('kpi_review_week', '4', 'Minggu pelaksanaan rutin Cross-Dept KPI Review setiap bulan (1-4)')
on conflict (key) do nothing;

-- Governance Audit Logs
create table if not exists public.hc_governance_audit_logs (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (length(trim(entity_type)) > 0),
  entity_id uuid,
  action text not null check (length(trim(action)) > 0),
  summary text not null check (length(trim(summary)) > 0),
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists hc_governance_audit_logs_created_idx
  on public.hc_governance_audit_logs(created_at desc);
create index if not exists hc_governance_audit_logs_entity_idx
  on public.hc_governance_audit_logs(entity_type, entity_id);

alter table public.hc_governance_audit_logs enable row level security;

drop policy if exists hc_governance_audit_logs_select on public.hc_governance_audit_logs;
create policy hc_governance_audit_logs_select
  on public.hc_governance_audit_logs for select to authenticated
  using (public.is_hc_member());

drop policy if exists hc_governance_audit_logs_write on public.hc_governance_audit_logs;
create policy hc_governance_audit_logs_write
  on public.hc_governance_audit_logs for all to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

-- Meeting participants & media attachments
alter table public.hc_meetings
  add column if not exists participant_ids jsonb not null default '[]'::jsonb,
  add column if not exists media_files jsonb not null default '[]'::jsonb;

-- KPI Exception required participants
alter table public.hc_kpi_exceptions
  add column if not exists required_participant_ids jsonb not null default '[]'::jsonb;
