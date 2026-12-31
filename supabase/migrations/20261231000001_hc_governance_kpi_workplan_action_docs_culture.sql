iya-- HC Governance extension: department KPI monitoring, work plans, action items,
-- document control (versions + approvals) and culture sessions.
-- Merged from the legacy Prisma "reethaumir" database into the HC module.
-- All tables are prefixed `hc_`; read access = any HC member, write = HC validator.
-- Server actions use the service-role client; RLS is the second line of defence.

-- ============================================================================
-- 1. KPI
-- ============================================================================

create table if not exists public.hc_kpi_units (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  symbol text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name)
);

create table if not exists public.hc_kpis (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  department_id uuid not null references public.departments(id) on delete restrict,
  owner_profile_id uuid references public.profiles(id) on delete set null,
  unit text not null default '%',
  period text not null default 'monthly' check (period in ('monthly', 'quarterly', 'annually')),
  direction text not null default 'higher_better' check (direction in ('higher_better', 'lower_better')),
  target_value numeric(15,2) not null,
  actual_value numeric(15,2),
  gap_value numeric(15,2),
  achievement_pct numeric(7,2),
  status text check (status in ('on_track', 'at_risk', 'off_track')),
  weight_pct numeric(5,2),
  on_track_threshold numeric(5,2) not null default 100,
  at_risk_threshold numeric(5,2) not null default 80,
  critical_rule text,
  data_frequency text,
  formula_notes text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);
create index if not exists hc_kpis_department_idx on public.hc_kpis(department_id);

create table if not exists public.hc_kpi_monitoring (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references public.hc_kpis(id) on delete cascade,
  month_period text not null check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  target_value numeric(15,2) not null,
  actual_value numeric(15,2),
  gap_value numeric(15,2),
  achievement_pct numeric(7,2),
  data_status text not null default 'no_data' check (data_status in ('recorded', 'not_due', 'no_data')),
  status text check (status in ('on_track', 'at_risk', 'off_track')),
  trend text not null default 'na' check (trend in ('improving', 'stable', 'worsening', 'na')),
  root_cause text,
  risk text,
  impact text,
  next_action text,
  notes text,
  prepared_by uuid references public.profiles(id) on delete set null,
  review_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kpi_id, month_period)
);
create index if not exists hc_kpi_monitoring_period_idx on public.hc_kpi_monitoring(month_period);

-- ============================================================================
-- 2. DEPARTMENT WORK PLANS
-- ============================================================================

create table if not exists public.hc_work_plans (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  month_period text not null check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  title text not null check (length(trim(title)) > 0),
  description text,
  owner_profile_id uuid references public.profiles(id) on delete set null,
  kpi_id uuid references public.hc_kpis(id) on delete set null,
  monthly_plan_id uuid references public.hc_monthly_plans(id) on delete set null,
  awp_ref text,
  start_date date not null,
  due_date date not null check (due_date >= start_date),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'not_started' check (
    status in ('not_started', 'in_progress', 'completed', 'delayed', 'cancelled')
  ),
  progress_pct integer not null default 0 check (progress_pct between 0 and 100),
  expected_result text,
  success_metric text,
  risk_support text,
  is_previous_review boolean not null default false,
  review_actual text,
  review_obstacles text,
  review_follow_up text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);
create index if not exists hc_work_plans_dept_month_idx on public.hc_work_plans(department_id, month_period);

-- ============================================================================
-- 3. ACTION ITEMS
-- ============================================================================

create table if not exists public.hc_action_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  department_id uuid not null references public.departments(id) on delete restrict,
  assignee_profile_id uuid not null references public.profiles(id) on delete restrict,
  due_date date not null,
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'open' check (
    status in ('open', 'in_progress', 'completed', 'blocked', 'verified')
  ),
  progress_pct integer not null default 0 check (progress_pct between 0 and 100),
  kpi_id uuid references public.hc_kpis(id) on delete set null,
  work_plan_id uuid references public.hc_work_plans(id) on delete set null,
  corrective_action_id uuid references public.hc_corrective_actions(id) on delete set null,
  expected_outcome text,
  escalation_notes text,
  escalated_at timestamptz,
  escalated_to text,
  completed_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references public.profiles(id) on delete set null,
  verification_notes text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hc_action_items_dept_status_idx on public.hc_action_items(department_id, status);
create index if not exists hc_action_items_assignee_idx on public.hc_action_items(assignee_profile_id);

-- ============================================================================
-- 4. DOCUMENT CONTROL
-- ============================================================================

create table if not exists public.hc_document_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.hc_documents (
  id uuid primary key default gen_random_uuid(),
  doc_code text not null unique check (length(trim(doc_code)) > 0),
  title text not null check (length(trim(title)) > 0),
  description text,
  category_id uuid references public.hc_document_categories(id) on delete set null,
  department_id uuid not null references public.departments(id) on delete restrict,
  owner_profile_id uuid not null references public.profiles(id) on delete restrict,
  kpi_id uuid references public.hc_kpis(id) on delete set null,
  current_version text,
  status text not null default 'draft' check (
    status in ('draft', 'in_review', 'approved', 'rejected', 'archived')
  ),
  effective_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hc_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.hc_documents(id) on delete cascade,
  version_number text not null,
  file_name text,
  file_url text,
  change_notes text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (document_id, version_number)
);

create table if not exists public.hc_document_approvals (
  id uuid primary key default gen_random_uuid(),
  document_version_id uuid not null references public.hc_document_versions(id) on delete cascade,
  approver_profile_id uuid not null references public.profiles(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  comment text,
  decided_at timestamptz not null default now()
);

-- ============================================================================
-- 5. CULTURE
-- ============================================================================

create table if not exists public.hc_culture_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  session_date date not null,
  department_id uuid references public.departments(id) on delete set null,
  organizer_profile_id uuid references public.profiles(id) on delete set null,
  category text,
  location text,
  month_period text check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'draft' check (status in ('draft', 'finalized')),
  culture_value text,
  theme_value text,
  behavior_focus text,
  objective text,
  participant_group text,
  attendance integer check (attendance >= 0),
  summary text,
  good_points text,
  improvement_areas text,
  next_session_topic text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hc_culture_cases (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.hc_culture_sessions(id) on delete cascade,
  situation text not null check (length(trim(situation)) > 0),
  expected_behavior text,
  observed_behavior text,
  impact text,
  key_learning text,
  reflection_questions text,
  agreement text,
  facilitator_notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hc_culture_commitments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.hc_culture_sessions(id) on delete cascade,
  action_text text not null check (length(trim(action_text)) > 0),
  culture_value text,
  pic_profile_id uuid references public.profiles(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  target_application text,
  evidence_indicator text,
  review_date date,
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'verified')),
  notes text,
  linked_action_id uuid references public.hc_action_items(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 6. updated_at TRIGGERS
-- ============================================================================

create or replace function public.hc_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'hc_kpis', 'hc_kpi_monitoring', 'hc_work_plans', 'hc_action_items',
    'hc_documents', 'hc_culture_sessions', 'hc_culture_cases', 'hc_culture_commitments'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.hc_touch_updated_at()',
      t || '_touch', t
    );
  end loop;
end $$;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (read: HC member, write: HC validator)
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'hc_kpi_units', 'hc_kpis', 'hc_kpi_monitoring', 'hc_work_plans', 'hc_action_items',
    'hc_document_categories', 'hc_documents', 'hc_document_versions', 'hc_document_approvals',
    'hc_culture_sessions', 'hc_culture_cases', 'hc_culture_commitments'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_hc_member())',
      t || '_select', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_hc_validator()) with check (public.is_hc_validator())',
      t || '_write', t
    );
  end loop;
end $$;

-- ============================================================================
-- 8. SEED: master data from legacy system
-- ============================================================================

insert into public.hc_kpi_units (name, symbol) values
  ('Persen', '%'), ('Hari', 'hari'), ('Jumlah', 'org'), ('Rupiah', 'Rp'), ('Skor', 'skor')
on conflict (name) do nothing;

insert into public.hc_document_categories (name) values
  ('SOP'), ('Kebijakan'), ('Formulir'), ('Instruksi Kerja'), ('Laporan')
on conflict (name) do nothing;
