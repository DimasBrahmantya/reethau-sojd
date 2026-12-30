-- HC Planning Module — Phase 1: Database Schema, RLS, Atomic RPCs, and Private Storage
-- Non-destructive extension on top of existing SO & JD schema.
-- All new tables are prefixed with `hc_` and protected with strict Row Level Security.

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- 1.1 hc_members (Hak Akses Khusus Modul HC)
create table if not exists public.hc_members (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  hc_role text not null check (hc_role in ('hc_head', 'hc_supervisor', 'hc_pic')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);

-- 1.2 hc_planning_years (Siklus Tahun Perencanaan & Strategi HC)
create table if not exists public.hc_planning_years (
  id uuid primary key default gen_random_uuid(),
  year integer not null unique check (year between 2020 and 2100),
  title text not null check (length(trim(title)) > 0),
  strategy_summary text,
  status text not null default 'draft' check (status in ('draft', 'in_review', 'locked', 'closed')),
  on_track_min_pct numeric(5,2) not null default 100.00 check (on_track_min_pct > 0 and on_track_min_pct <= 100),
  at_risk_min_pct numeric(5,2) not null default 70.00 check (at_risk_min_pct >= 0 and at_risk_min_pct < on_track_min_pct),
  locked_at timestamptz,
  locked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null
);

-- 1.3 hc_objectives (HC Objectives & Priorities)
create table if not exists public.hc_objectives (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  code text,
  title text not null check (length(trim(title)) > 0),
  description text,
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  sort_order integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);

-- 1.4 hc_workstreams (Workstream HC)
create table if not exists public.hc_workstreams (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  objective_id uuid references public.hc_objectives(id) on delete set null,
  code text,
  name text not null check (length(trim(name)) > 0),
  description text,
  sort_order integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null
);

-- 1.5 hc_programs (Annual Programs Proposal)
create table if not exists public.hc_programs (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  workstream_id uuid not null references public.hc_workstreams(id) on delete restrict,
  code text,
  title text not null check (length(trim(title)) > 0),
  description text,
  deliverables jsonb not null default '[]'::jsonb,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  approval_status text not null default 'draft' check (
    approval_status in ('draft', 'submitted', 'revision_required', 'approved_locked')
  ),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  progress_pct numeric(5,2) not null default 0.00 check (progress_pct between 0 and 100),
  budget_plan_total numeric(15,2) not null default 0.00 check (budget_plan_total >= 0),
  budget_actual_total numeric(15,2) not null default 0.00 check (budget_actual_total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null
);

-- 1.6 hc_program_kpis (KPI Bulanan & Tahunan)
create table if not exists public.hc_program_kpis (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.hc_programs(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  tracking_frequency text not null check (tracking_frequency in ('monthly', 'annual')),
  unit text not null default '%' check (length(trim(unit)) > 0),
  target_value numeric(15,2) not null,
  actual_value numeric(15,2) not null default 0.00,
  achievement_pct numeric(6,2) not null default 0.00,
  performance_status text not null default 'on_track' check (
    performance_status in ('on_track', 'at_risk', 'critical')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.7 hc_kpi_monthly_entries (Target & Realisasi KPI per Bulan)
create table if not exists public.hc_kpi_monthly_entries (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references public.hc_program_kpis(id) on delete cascade,
  month integer not null check (month between 1 and 12),
  target_value numeric(15,2) not null default 0.00,
  actual_value numeric(15,2) not null default 0.00,
  achievement_pct numeric(6,2) not null default 0.00,
  performance_status text not null default 'on_track' check (
    performance_status in ('on_track', 'at_risk', 'critical')
  ),
  notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  constraint hc_kpi_monthly_entries_kpi_month_unique unique (kpi_id, month)
);

-- 1.8 hc_activities (Aktivitas & Rincian Budget per Aktivitas)
create table if not exists public.hc_activities (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.hc_programs(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  pic_profile_id uuid references public.profiles(id) on delete set null,
  supervisor_profile_id uuid references public.profiles(id) on delete set null,
  start_date date not null,
  due_date date not null check (due_date >= start_date),
  weight numeric(5,2) not null default 1.00 check (weight > 0),
  budget_plan numeric(15,2) not null default 0.00 check (budget_plan >= 0),
  budget_actual numeric(15,2) not null default 0.00 check (budget_actual >= 0),
  progress_pct numeric(5,2) not null default 0.00 check (progress_pct between 0 and 100),
  status text not null default 'not_started' check (
    status in (
      'not_started',
      'in_progress',
      'submitted_for_validation',
      'needs_correction',
      'completed'
    )
  ),
  last_validation_note text,
  validated_by uuid references public.profiles(id) on delete set null,
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.9 hc_activity_updates (Riwayat Submit Progress & Validasi Supervisor)
create table if not exists public.hc_activity_updates (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.hc_activities(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  reported_progress_pct numeric(5,2) not null check (reported_progress_pct between 0 and 100),
  reported_budget_actual numeric(15,2) not null default 0.00 check (reported_budget_actual >= 0),
  progress_note text not null check (length(trim(progress_note)) > 0),
  validation_status text not null default 'pending' check (
    validation_status in ('pending', 'approved', 'returned')
  ),
  validated_by uuid references public.profiles(id) on delete set null,
  validated_at timestamptz,
  validation_note text,
  created_at timestamptz not null default now()
);

-- 1.10 hc_activity_evidences (Metadata File Bukti di Storage Bucket hc-evidences)
create table if not exists public.hc_activity_evidences (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.hc_activities(id) on delete cascade,
  activity_update_id uuid references public.hc_activity_updates(id) on delete cascade,
  file_name text not null check (length(trim(file_name)) > 0),
  file_type text not null check (
    file_type in (
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel'
    )
  ),
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  storage_path text not null check (length(trim(storage_path)) > 0),
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 1.11 hc_monthly_reviews (Konsolidasi Review Bulanan & Deviasi)
create table if not exists public.hc_monthly_reviews (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  month integer not null check (month between 1 and 12),
  summary text,
  deviations_notes text,
  overall_status text not null default 'on_track' check (
    overall_status in ('on_track', 'at_risk', 'critical')
  ),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hc_monthly_reviews_year_month_unique unique (planning_year_id, month)
);

-- 1.12 hc_corrective_actions (Recovery Action & Escalation)
create table if not exists public.hc_corrective_actions (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  monthly_review_id uuid references public.hc_monthly_reviews(id) on delete set null,
  program_id uuid references public.hc_programs(id) on delete cascade,
  kpi_id uuid references public.hc_program_kpis(id) on delete set null,
  action_type text not null check (action_type in ('recovery', 'escalation')),
  trigger_status text not null check (trigger_status in ('at_risk', 'critical')),
  issue_description text not null check (length(trim(issue_description)) > 0),
  action_plan text not null check (length(trim(action_plan)) > 0),
  owner_profile_id uuid not null references public.profiles(id) on delete restrict,
  deadline date not null,
  status text not null default 'open' check (
    status in ('open', 'in_progress', 'resolved_pending_check', 'escalated', 'closed')
  ),
  escalated_to_hc_head boolean not null default false,
  resolution_note text,
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.13 hc_quarterly_reviews (Strategic Review Q1-Q4)
create table if not exists public.hc_quarterly_reviews (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  quarter integer not null check (quarter between 1 and 4),
  strategic_summary text,
  priority_updates text,
  next_cycle_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hc_quarterly_reviews_year_quarter_unique unique (planning_year_id, quarter)
);

-- 1.14 hc_audit_logs (Append-Only Audit Trail Modul HC)
create table if not exists public.hc_audit_logs (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid references public.hc_planning_years(id) on delete set null,
  entity_type text not null check (length(trim(entity_type)) > 0),
  entity_id uuid not null,
  action text not null check (length(trim(action)) > 0),
  note text,
  metadata jsonb not null default '{}'::jsonb,
  actor_profile_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists hc_members_role_active_idx
  on public.hc_members (hc_role, is_active);

create index if not exists hc_objectives_year_sort_idx
  on public.hc_objectives (planning_year_id, sort_order);

create index if not exists hc_workstreams_year_sort_idx
  on public.hc_workstreams (planning_year_id, sort_order);

create index if not exists hc_workstreams_objective_idx
  on public.hc_workstreams (objective_id);

create index if not exists hc_programs_year_idx
  on public.hc_programs (planning_year_id);

create index if not exists hc_programs_workstream_idx
  on public.hc_programs (workstream_id);

create index if not exists hc_programs_approval_status_idx
  on public.hc_programs (approval_status);

create index if not exists hc_program_kpis_program_idx
  on public.hc_program_kpis (program_id);

create index if not exists hc_program_kpis_status_idx
  on public.hc_program_kpis (performance_status);

create index if not exists hc_kpi_monthly_entries_kpi_idx
  on public.hc_kpi_monthly_entries (kpi_id);

create index if not exists hc_activities_program_idx
  on public.hc_activities (program_id);

create index if not exists hc_activities_pic_idx
  on public.hc_activities (pic_profile_id);

create index if not exists hc_activities_supervisor_idx
  on public.hc_activities (supervisor_profile_id);

create index if not exists hc_activities_status_idx
  on public.hc_activities (status);

create index if not exists hc_activities_due_date_idx
  on public.hc_activities (due_date);

create index if not exists hc_activity_updates_activity_idx
  on public.hc_activity_updates (activity_id, created_at desc);

create index if not exists hc_activity_updates_status_idx
  on public.hc_activity_updates (validation_status);

create index if not exists hc_activity_updates_submitted_by_idx
  on public.hc_activity_updates (submitted_by);

create index if not exists hc_activity_evidences_activity_idx
  on public.hc_activity_evidences (activity_id);

create index if not exists hc_activity_evidences_update_idx
  on public.hc_activity_evidences (activity_update_id);

create index if not exists hc_monthly_reviews_year_idx
  on public.hc_monthly_reviews (planning_year_id);

create index if not exists hc_corrective_actions_year_status_idx
  on public.hc_corrective_actions (planning_year_id, status);

create index if not exists hc_corrective_actions_owner_idx
  on public.hc_corrective_actions (owner_profile_id);

create index if not exists hc_corrective_actions_program_idx
  on public.hc_corrective_actions (program_id);

create index if not exists hc_quarterly_reviews_year_idx
  on public.hc_quarterly_reviews (planning_year_id);

create index if not exists hc_audit_logs_year_created_idx
  on public.hc_audit_logs (planning_year_id, created_at desc);

create index if not exists hc_audit_logs_entity_idx
  on public.hc_audit_logs (entity_type, entity_id);

-- ============================================================================
-- 3. UPDATED_AT TRIGGERS
-- ============================================================================

drop trigger if exists hc_members_set_updated_at on public.hc_members;
create trigger hc_members_set_updated_at
  before update on public.hc_members
  for each row execute function public.set_updated_at();

drop trigger if exists hc_planning_years_set_updated_at on public.hc_planning_years;
create trigger hc_planning_years_set_updated_at
  before update on public.hc_planning_years
  for each row execute function public.set_updated_at();

drop trigger if exists hc_objectives_set_updated_at on public.hc_objectives;
create trigger hc_objectives_set_updated_at
  before update on public.hc_objectives
  for each row execute function public.set_updated_at();

drop trigger if exists hc_workstreams_set_updated_at on public.hc_workstreams;
create trigger hc_workstreams_set_updated_at
  before update on public.hc_workstreams
  for each row execute function public.set_updated_at();

drop trigger if exists hc_programs_set_updated_at on public.hc_programs;
create trigger hc_programs_set_updated_at
  before update on public.hc_programs
  for each row execute function public.set_updated_at();

drop trigger if exists hc_program_kpis_set_updated_at on public.hc_program_kpis;
create trigger hc_program_kpis_set_updated_at
  before update on public.hc_program_kpis
  for each row execute function public.set_updated_at();

drop trigger if exists hc_kpi_monthly_entries_set_updated_at on public.hc_kpi_monthly_entries;
create trigger hc_kpi_monthly_entries_set_updated_at
  before update on public.hc_kpi_monthly_entries
  for each row execute function public.set_updated_at();

drop trigger if exists hc_activities_set_updated_at on public.hc_activities;
create trigger hc_activities_set_updated_at
  before update on public.hc_activities
  for each row execute function public.set_updated_at();

drop trigger if exists hc_monthly_reviews_set_updated_at on public.hc_monthly_reviews;
create trigger hc_monthly_reviews_set_updated_at
  before update on public.hc_monthly_reviews
  for each row execute function public.set_updated_at();

drop trigger if exists hc_corrective_actions_set_updated_at on public.hc_corrective_actions;
create trigger hc_corrective_actions_set_updated_at
  before update on public.hc_corrective_actions
  for each row execute function public.set_updated_at();

drop trigger if exists hc_quarterly_reviews_set_updated_at on public.hc_quarterly_reviews;
create trigger hc_quarterly_reviews_set_updated_at
  before update on public.hc_quarterly_reviews
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. RLS HELPER FUNCTIONS
-- ============================================================================

-- True if current user is superadmin OR active member of hc_members
create or replace function public.is_hc_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.hc_members
    where profile_id = (select auth.uid())
      and is_active = true
  );
$$;

revoke execute on function public.is_hc_member() from public, anon;
grant execute on function public.is_hc_member() to authenticated;

-- True if current user is superadmin OR active hc_head
create or replace function public.is_hc_head()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_superadmin() or exists (
    select 1
    from public.hc_members
    where profile_id = (select auth.uid())
      and is_active = true
      and hc_role = 'hc_head'
  );
$$;

revoke execute on function public.is_hc_head() from public, anon;
grant execute on function public.is_hc_head() to authenticated;

-- True if current user is superadmin OR active hc_head / hc_supervisor
create or replace function public.is_hc_validator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_hc_head() or exists (
    select 1
    from public.hc_members
    where profile_id = (select auth.uid())
      and is_active = true
      and hc_role = 'hc_supervisor'
  );
$$;

revoke execute on function public.is_hc_validator() from public, anon;
grant execute on function public.is_hc_validator() to authenticated;

-- ============================================================================
-- 5. ATOMIC RPC FUNCTIONS & ROLLUP TRIGGER
-- ============================================================================

-- 5.1 Recalculate program budget_plan_total, budget_actual_total, and weighted progress_pct
create or replace function public.recalculate_hc_program_rollups(p_program_id uuid)
returns public.hc_programs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_budget_plan numeric(15,2);
  v_budget_actual numeric(15,2);
  v_progress numeric(5,2);
  v_program public.hc_programs;
begin
  if auth.uid() is not null and not public.is_hc_member() then
    raise exception 'Akses ditolak. Hanya anggota tim HC yang dapat menghitung ulang program.'
      using errcode = '42501';
  end if;

  select
    coalesce(sum(budget_plan), 0.00),
    coalesce(sum(budget_actual), 0.00),
    coalesce(
      round(
        sum(progress_pct * weight) / nullif(sum(weight), 0),
        2
      ),
      0.00
    )
  into v_budget_plan, v_budget_actual, v_progress
  from public.hc_activities
  where program_id = p_program_id;

  update public.hc_programs
  set budget_plan_total = v_budget_plan,
      budget_actual_total = v_budget_actual,
      progress_pct = least(100.00, greatest(0.00, v_progress))
  where id = p_program_id
  returning * into v_program;

  return v_program;
end;
$$;

revoke execute on function public.recalculate_hc_program_rollups(uuid) from public, anon;
grant execute on function public.recalculate_hc_program_rollups(uuid) to authenticated;

-- Trigger wrapper so adding/updating/deleting activities automatically refreshes program rollups
create or replace function public.hc_activities_rollup_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_hc_program_rollups(old.program_id);
    return old;
  end if;

  if tg_op = 'UPDATE' and old.program_id is distinct from new.program_id then
    perform public.recalculate_hc_program_rollups(old.program_id);
  end if;

  perform public.recalculate_hc_program_rollups(new.program_id);
  return new;
end;
$$;

drop trigger if exists hc_activities_after_change_rollup on public.hc_activities;
create trigger hc_activities_after_change_rollup
  after insert or update of budget_plan, budget_actual, progress_pct, weight, program_id or delete
  on public.hc_activities
  for each row execute function public.hc_activities_rollup_trigger();

-- 5.2 Atomic validation of a PIC activity progress update by Supervisor / HC Head
create or replace function public.validate_hc_activity_update(
  p_update_id uuid,
  p_decision text,
  p_note text default null
)
returns public.hc_activity_updates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
  v_update public.hc_activity_updates;
  v_activity public.hc_activities;
  v_planning_year_id uuid;
  v_clean_note text;
  v_new_activity_status text;
  v_result public.hc_activity_updates;
begin
  v_actor := auth.uid();
  if v_actor is null or not public.is_hc_validator() then
    raise exception 'Akses ditolak. Hanya HC Head atau HC Supervisor yang dapat memvalidasi progres aktivitas.'
      using errcode = '42501';
  end if;

  if p_decision not in ('approved', 'returned') then
    raise exception 'Keputusan validasi tidak valid. Gunakan "approved" atau "returned".';
  end if;

  v_clean_note := nullif(trim(coalesce(p_note, '')), '');

  if p_decision = 'returned' and v_clean_note is null then
    raise exception 'Catatan koreksi wajib diisi saat mengembalikan progres aktivitas.';
  end if;

  select *
  into v_update
  from public.hc_activity_updates
  where id = p_update_id
  for update;

  if not found then
    raise exception 'Kiriman progres aktivitas tidak ditemukan.';
  end if;

  if v_update.validation_status <> 'pending' then
    raise exception 'Kiriman progres ini sudah pernah divalidasi sebelumnya.';
  end if;

  select *
  into v_activity
  from public.hc_activities
  where id = v_update.activity_id
  for update;

  if not found then
    raise exception 'Aktivitas terkait tidak ditemukan.';
  end if;

  select planning_year_id
  into v_planning_year_id
  from public.hc_programs
  where id = v_activity.program_id;

  update public.hc_activity_updates
  set validation_status = p_decision,
      validated_by = v_actor,
      validated_at = now(),
      validation_note = v_clean_note
  where id = p_update_id
  returning * into v_result;

  if p_decision = 'approved' then
    v_new_activity_status := case
      when v_update.reported_progress_pct >= 100 then 'completed'
      else 'in_progress'
    end;

    update public.hc_activities
    set progress_pct = v_update.reported_progress_pct,
        budget_actual = v_update.reported_budget_actual,
        status = v_new_activity_status,
        last_validation_note = v_clean_note,
        validated_by = v_actor,
        validated_at = now()
    where id = v_activity.id;

    perform public.recalculate_hc_program_rollups(v_activity.program_id);
  else
    update public.hc_activities
    set status = 'needs_correction',
        last_validation_note = v_clean_note,
        validated_by = v_actor,
        validated_at = now()
    where id = v_activity.id;
  end if;

  insert into public.hc_audit_logs (
    planning_year_id,
    entity_type,
    entity_id,
    action,
    note,
    metadata,
    actor_profile_id
  )
  values (
    v_planning_year_id,
    'activity_update',
    p_update_id,
    case when p_decision = 'approved' then 'approve_activity_update' else 'return_activity_update' end,
    v_clean_note,
    jsonb_build_object(
      'activity_id', v_activity.id,
      'program_id', v_activity.program_id,
      'reported_progress_pct', v_update.reported_progress_pct,
      'reported_budget_actual', v_update.reported_budget_actual
    ),
    v_actor
  );

  return v_result;
end;
$$;

revoke execute on function public.validate_hc_activity_update(uuid, text, text) from public, anon;
grant execute on function public.validate_hc_activity_update(uuid, text, text) to authenticated;

-- 5.3 Atomic lock of an Annual Planning Year (HC Head / Superadmin only)
create or replace function public.lock_hc_planning_year(p_planning_year_id uuid)
returns public.hc_planning_years
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
  v_year public.hc_planning_years;
  v_unapproved_count integer;
  v_result public.hc_planning_years;
begin
  v_actor := auth.uid();
  if v_actor is null or not public.is_hc_head() then
    raise exception 'Akses ditolak. Hanya HC Head atau Superadmin yang dapat mengunci Annual Work Plan.'
      using errcode = '42501';
  end if;

  select *
  into v_year
  from public.hc_planning_years
  where id = p_planning_year_id
  for update;

  if not found then
    raise exception 'Tahun perencanaan HC tidak ditemukan.';
  end if;

  if v_year.status = 'locked' then
    raise exception 'Tahun perencanaan ini sudah dalam status terkunci.';
  end if;

  if v_year.status = 'closed' then
    raise exception 'Tahun perencanaan yang sudah ditutup tidak dapat dikunci ulang.';
  end if;

  select count(*)
  into v_unapproved_count
  from public.hc_programs
  where planning_year_id = p_planning_year_id
    and approval_status <> 'approved_locked';

  if v_unapproved_count > 0 then
    raise exception 'Masih ada % program yang belum berstatus approved_locked. Setujui seluruh program terlebih dahulu sebelum mengunci Annual Work Plan.', v_unapproved_count;
  end if;

  update public.hc_planning_years
  set status = 'locked',
      locked_at = now(),
      locked_by = v_actor,
      updated_by = v_actor
  where id = p_planning_year_id
  returning * into v_result;

  insert into public.hc_audit_logs (
    planning_year_id,
    entity_type,
    entity_id,
    action,
    note,
    metadata,
    actor_profile_id
  )
  values (
    p_planning_year_id,
    'planning_year',
    p_planning_year_id,
    'lock_plan',
    null,
    jsonb_build_object('year', v_year.year),
    v_actor
  );

  return v_result;
end;
$$;

revoke execute on function public.lock_hc_planning_year(uuid) from public, anon;
grant execute on function public.lock_hc_planning_year(uuid) to authenticated;

-- 5.4 Atomic unlock of an Annual Planning Year with mandatory audit reason (HC Head / Superadmin only)
create or replace function public.unlock_hc_planning_year(
  p_planning_year_id uuid,
  p_reason text
)
returns public.hc_planning_years
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid;
  v_year public.hc_planning_years;
  v_clean_reason text;
  v_result public.hc_planning_years;
begin
  v_actor := auth.uid();
  if v_actor is null or not public.is_hc_head() then
    raise exception 'Akses ditolak. Hanya HC Head atau Superadmin yang dapat membuka kunci Annual Work Plan.'
      using errcode = '42501';
  end if;

  v_clean_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_clean_reason is null then
    raise exception 'Alasan pembukaan kunci Annual Work Plan wajib diisi.';
  end if;

  select *
  into v_year
  from public.hc_planning_years
  where id = p_planning_year_id
  for update;

  if not found then
    raise exception 'Tahun perencanaan HC tidak ditemukan.';
  end if;

  if v_year.status <> 'locked' then
    raise exception 'Hanya tahun perencanaan berstatus locked yang dapat dibuka kuncinya.';
  end if;

  update public.hc_planning_years
  set status = 'in_review',
      locked_at = null,
      locked_by = null,
      updated_by = v_actor
  where id = p_planning_year_id
  returning * into v_result;

  insert into public.hc_audit_logs (
    planning_year_id,
    entity_type,
    entity_id,
    action,
    note,
    metadata,
    actor_profile_id
  )
  values (
    p_planning_year_id,
    'planning_year',
    p_planning_year_id,
    'unlock_plan',
    v_clean_reason,
    jsonb_build_object('year', v_year.year),
    v_actor
  );

  return v_result;
end;
$$;

revoke execute on function public.unlock_hc_planning_year(uuid, text) from public, anon;
grant execute on function public.unlock_hc_planning_year(uuid, text) to authenticated;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) ON ALL HC_* TABLES
-- ============================================================================

alter table public.hc_members enable row level security;
alter table public.hc_planning_years enable row level security;
alter table public.hc_objectives enable row level security;
alter table public.hc_workstreams enable row level security;
alter table public.hc_programs enable row level security;
alter table public.hc_program_kpis enable row level security;
alter table public.hc_kpi_monthly_entries enable row level security;
alter table public.hc_activities enable row level security;
alter table public.hc_activity_updates enable row level security;
alter table public.hc_activity_evidences enable row level security;
alter table public.hc_monthly_reviews enable row level security;
alter table public.hc_corrective_actions enable row level security;
alter table public.hc_quarterly_reviews enable row level security;
alter table public.hc_audit_logs enable row level security;

-- 6.1 hc_members: HC members can read; only Superadmin can manage
drop policy if exists "hc_members_select" on public.hc_members;
create policy "hc_members_select"
  on public.hc_members for select to authenticated
  using (public.is_hc_member() or profile_id = (select auth.uid()));

drop policy if exists "hc_members_insert_superadmin" on public.hc_members;
create policy "hc_members_insert_superadmin"
  on public.hc_members for insert to authenticated
  with check (public.is_superadmin());

drop policy if exists "hc_members_update_superadmin" on public.hc_members;
create policy "hc_members_update_superadmin"
  on public.hc_members for update to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

drop policy if exists "hc_members_delete_superadmin" on public.hc_members;
create policy "hc_members_delete_superadmin"
  on public.hc_members for delete to authenticated
  using (public.is_superadmin());

-- 6.2 hc_planning_years: HC members read; HC Head / Superadmin manage
drop policy if exists "hc_planning_years_select" on public.hc_planning_years;
create policy "hc_planning_years_select"
  on public.hc_planning_years for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_planning_years_insert_head" on public.hc_planning_years;
create policy "hc_planning_years_insert_head"
  on public.hc_planning_years for insert to authenticated
  with check (public.is_hc_head());

drop policy if exists "hc_planning_years_update_head" on public.hc_planning_years;
create policy "hc_planning_years_update_head"
  on public.hc_planning_years for update to authenticated
  using (public.is_hc_head())
  with check (public.is_hc_head());

drop policy if exists "hc_planning_years_delete_head" on public.hc_planning_years;
create policy "hc_planning_years_delete_head"
  on public.hc_planning_years for delete to authenticated
  using (public.is_hc_head() and status = 'draft');

-- 6.3 hc_objectives: HC members read; HC Head / Superadmin manage
drop policy if exists "hc_objectives_select" on public.hc_objectives;
create policy "hc_objectives_select"
  on public.hc_objectives for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_objectives_insert_head" on public.hc_objectives;
create policy "hc_objectives_insert_head"
  on public.hc_objectives for insert to authenticated
  with check (public.is_hc_head());

drop policy if exists "hc_objectives_update_head" on public.hc_objectives;
create policy "hc_objectives_update_head"
  on public.hc_objectives for update to authenticated
  using (public.is_hc_head())
  with check (public.is_hc_head());

drop policy if exists "hc_objectives_delete_head" on public.hc_objectives;
create policy "hc_objectives_delete_head"
  on public.hc_objectives for delete to authenticated
  using (public.is_hc_head());

-- 6.4 hc_workstreams: HC members read; HC Head / Superadmin manage
drop policy if exists "hc_workstreams_select" on public.hc_workstreams;
create policy "hc_workstreams_select"
  on public.hc_workstreams for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_workstreams_insert_head" on public.hc_workstreams;
create policy "hc_workstreams_insert_head"
  on public.hc_workstreams for insert to authenticated
  with check (public.is_hc_head());

drop policy if exists "hc_workstreams_update_head" on public.hc_workstreams;
create policy "hc_workstreams_update_head"
  on public.hc_workstreams for update to authenticated
  using (public.is_hc_head())
  with check (public.is_hc_head());

drop policy if exists "hc_workstreams_delete_head" on public.hc_workstreams;
create policy "hc_workstreams_delete_head"
  on public.hc_workstreams for delete to authenticated
  using (public.is_hc_head());

-- 6.5 hc_programs: HC members read; validators can create/edit draft/revision_required; HC Head full
drop policy if exists "hc_programs_select" on public.hc_programs;
create policy "hc_programs_select"
  on public.hc_programs for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_programs_insert_validator" on public.hc_programs;
create policy "hc_programs_insert_validator"
  on public.hc_programs for insert to authenticated
  with check (
    public.is_hc_validator()
    and exists (
      select 1
      from public.hc_planning_years y
      where y.id = planning_year_id
        and y.status in ('draft', 'in_review')
    )
  );

drop policy if exists "hc_programs_update_validator" on public.hc_programs;
create policy "hc_programs_update_validator"
  on public.hc_programs for update to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and approval_status <> 'approved_locked'
      and exists (
        select 1
        from public.hc_planning_years y
        where y.id = planning_year_id
          and y.status in ('draft', 'in_review')
      )
    )
  )
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and approval_status in ('draft', 'submitted', 'revision_required')
      and exists (
        select 1
        from public.hc_planning_years y
        where y.id = planning_year_id
          and y.status in ('draft', 'in_review')
      )
    )
  );

drop policy if exists "hc_programs_delete_head" on public.hc_programs;
create policy "hc_programs_delete_head"
  on public.hc_programs for delete to authenticated
  using (public.is_hc_head() and approval_status <> 'approved_locked');

-- 6.6 hc_program_kpis: HC members read; validators write (plan edits blocked if locked unless HC Head)
drop policy if exists "hc_program_kpis_select" on public.hc_program_kpis;
create policy "hc_program_kpis_select"
  on public.hc_program_kpis for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_program_kpis_insert_validator" on public.hc_program_kpis;
create policy "hc_program_kpis_insert_validator"
  on public.hc_program_kpis for insert to authenticated
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_programs p
        where p.id = program_id
          and p.approval_status <> 'approved_locked'
      )
    )
  );

drop policy if exists "hc_program_kpis_update_validator" on public.hc_program_kpis;
create policy "hc_program_kpis_update_validator"
  on public.hc_program_kpis for update to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

drop policy if exists "hc_program_kpis_delete_head" on public.hc_program_kpis;
create policy "hc_program_kpis_delete_head"
  on public.hc_program_kpis for delete to authenticated
  using (
    public.is_hc_head()
    and exists (
      select 1
      from public.hc_programs p
      where p.id = program_id
        and p.approval_status <> 'approved_locked'
    )
  );

-- 6.7 hc_kpi_monthly_entries: HC members read; validators write
drop policy if exists "hc_kpi_monthly_entries_select" on public.hc_kpi_monthly_entries;
create policy "hc_kpi_monthly_entries_select"
  on public.hc_kpi_monthly_entries for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_kpi_monthly_entries_insert_validator" on public.hc_kpi_monthly_entries;
create policy "hc_kpi_monthly_entries_insert_validator"
  on public.hc_kpi_monthly_entries for insert to authenticated
  with check (public.is_hc_validator());

drop policy if exists "hc_kpi_monthly_entries_update_validator" on public.hc_kpi_monthly_entries;
create policy "hc_kpi_monthly_entries_update_validator"
  on public.hc_kpi_monthly_entries for update to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

drop policy if exists "hc_kpi_monthly_entries_delete_head" on public.hc_kpi_monthly_entries;
create policy "hc_kpi_monthly_entries_delete_head"
  on public.hc_kpi_monthly_entries for delete to authenticated
  using (public.is_hc_head());

-- 6.8 hc_activities: HC members read; validators create/edit unlocked plans; HC Head full
drop policy if exists "hc_activities_select" on public.hc_activities;
create policy "hc_activities_select"
  on public.hc_activities for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_activities_insert_validator" on public.hc_activities;
create policy "hc_activities_insert_validator"
  on public.hc_activities for insert to authenticated
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_programs p
        where p.id = program_id
          and p.approval_status <> 'approved_locked'
      )
    )
  );

drop policy if exists "hc_activities_update_validator" on public.hc_activities;
create policy "hc_activities_update_validator"
  on public.hc_activities for update to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_programs p
        where p.id = program_id
          and p.approval_status <> 'approved_locked'
      )
    )
  )
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_programs p
        where p.id = program_id
          and p.approval_status <> 'approved_locked'
      )
    )
  );

drop policy if exists "hc_activities_delete_head" on public.hc_activities;
create policy "hc_activities_delete_head"
  on public.hc_activities for delete to authenticated
  using (
    public.is_hc_head()
    and exists (
      select 1
      from public.hc_programs p
      where p.id = program_id
        and p.approval_status <> 'approved_locked'
    )
  );

-- 6.9 hc_activity_updates: HC members read; assigned PIC (or validator) submits pending; validator updates
drop policy if exists "hc_activity_updates_select" on public.hc_activity_updates;
create policy "hc_activity_updates_select"
  on public.hc_activity_updates for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_activity_updates_insert_pic" on public.hc_activity_updates;
create policy "hc_activity_updates_insert_pic"
  on public.hc_activity_updates for insert to authenticated
  with check (
    public.is_hc_member()
    and submitted_by = (select auth.uid())
    and validation_status = 'pending'
    and validated_by is null
    and validated_at is null
    and (
      public.is_hc_validator()
      or exists (
        select 1
        from public.hc_activities a
        where a.id = activity_id
          and a.pic_profile_id = (select auth.uid())
      )
    )
  );

drop policy if exists "hc_activity_updates_update_validator" on public.hc_activity_updates;
create policy "hc_activity_updates_update_validator"
  on public.hc_activity_updates for update to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

drop policy if exists "hc_activity_updates_delete_head" on public.hc_activity_updates;
create policy "hc_activity_updates_delete_head"
  on public.hc_activity_updates for delete to authenticated
  using (public.is_hc_head());

-- 6.10 hc_activity_evidences: HC members read; assigned PIC (or validator) uploads; head or uploader deletes
drop policy if exists "hc_activity_evidences_select" on public.hc_activity_evidences;
create policy "hc_activity_evidences_select"
  on public.hc_activity_evidences for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_activity_evidences_insert_pic" on public.hc_activity_evidences;
create policy "hc_activity_evidences_insert_pic"
  on public.hc_activity_evidences for insert to authenticated
  with check (
    public.is_hc_member()
    and uploaded_by = (select auth.uid())
    and (
      public.is_hc_validator()
      or exists (
        select 1
        from public.hc_activities a
        where a.id = activity_id
          and a.pic_profile_id = (select auth.uid())
      )
    )
  );

drop policy if exists "hc_activity_evidences_delete" on public.hc_activity_evidences;
create policy "hc_activity_evidences_delete"
  on public.hc_activity_evidences for delete to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_member()
      and uploaded_by = (select auth.uid())
    )
  );

-- 6.11 hc_monthly_reviews: HC members read; validators manage; HC Head deletes
drop policy if exists "hc_monthly_reviews_select" on public.hc_monthly_reviews;
create policy "hc_monthly_reviews_select"
  on public.hc_monthly_reviews for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_monthly_reviews_insert_validator" on public.hc_monthly_reviews;
create policy "hc_monthly_reviews_insert_validator"
  on public.hc_monthly_reviews for insert to authenticated
  with check (public.is_hc_validator());

drop policy if exists "hc_monthly_reviews_update_validator" on public.hc_monthly_reviews;
create policy "hc_monthly_reviews_update_validator"
  on public.hc_monthly_reviews for update to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

drop policy if exists "hc_monthly_reviews_delete_head" on public.hc_monthly_reviews;
create policy "hc_monthly_reviews_delete_head"
  on public.hc_monthly_reviews for delete to authenticated
  using (public.is_hc_head());

-- 6.12 hc_corrective_actions: HC members read; validators create; validators or owner update; head deletes
drop policy if exists "hc_corrective_actions_select" on public.hc_corrective_actions;
create policy "hc_corrective_actions_select"
  on public.hc_corrective_actions for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_corrective_actions_insert_validator" on public.hc_corrective_actions;
create policy "hc_corrective_actions_insert_validator"
  on public.hc_corrective_actions for insert to authenticated
  with check (
    public.is_hc_validator()
    and created_by = (select auth.uid())
  );

drop policy if exists "hc_corrective_actions_update_validator_or_owner" on public.hc_corrective_actions;
create policy "hc_corrective_actions_update_validator_or_owner"
  on public.hc_corrective_actions for update to authenticated
  using (
    public.is_hc_validator()
    or (public.is_hc_member() and owner_profile_id = (select auth.uid()))
  )
  with check (
    public.is_hc_validator()
    or (public.is_hc_member() and owner_profile_id = (select auth.uid()))
  );

drop policy if exists "hc_corrective_actions_delete_head" on public.hc_corrective_actions;
create policy "hc_corrective_actions_delete_head"
  on public.hc_corrective_actions for delete to authenticated
  using (public.is_hc_head());

-- 6.13 hc_quarterly_reviews: HC members read; HC Head manages
drop policy if exists "hc_quarterly_reviews_select" on public.hc_quarterly_reviews;
create policy "hc_quarterly_reviews_select"
  on public.hc_quarterly_reviews for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_quarterly_reviews_insert_head" on public.hc_quarterly_reviews;
create policy "hc_quarterly_reviews_insert_head"
  on public.hc_quarterly_reviews for insert to authenticated
  with check (public.is_hc_head());

drop policy if exists "hc_quarterly_reviews_update_head" on public.hc_quarterly_reviews;
create policy "hc_quarterly_reviews_update_head"
  on public.hc_quarterly_reviews for update to authenticated
  using (public.is_hc_head())
  with check (public.is_hc_head());

drop policy if exists "hc_quarterly_reviews_delete_head" on public.hc_quarterly_reviews;
create policy "hc_quarterly_reviews_delete_head"
  on public.hc_quarterly_reviews for delete to authenticated
  using (public.is_hc_head());

-- 6.14 hc_audit_logs: Append-only — HC members read & insert own actor rows; NO update/delete
drop policy if exists "hc_audit_logs_select" on public.hc_audit_logs;
create policy "hc_audit_logs_select"
  on public.hc_audit_logs for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_audit_logs_insert" on public.hc_audit_logs;
create policy "hc_audit_logs_insert"
  on public.hc_audit_logs for insert to authenticated
  with check (
    public.is_hc_member()
    and actor_profile_id = (select auth.uid())
  );

-- ============================================================================
-- 7. PRIVATE STORAGE BUCKET `hc-evidences` & STORAGE RLS POLICIES
-- ============================================================================

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'hc-evidences',
  'hc-evidences',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "hc_evidences_storage_select" on storage.objects;
create policy "hc_evidences_storage_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'hc-evidences'
    and public.is_hc_member()
  );

drop policy if exists "hc_evidences_storage_insert" on storage.objects;
create policy "hc_evidences_storage_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'hc-evidences'
    and public.is_hc_member()
  );

drop policy if exists "hc_evidences_storage_update" on storage.objects;
create policy "hc_evidences_storage_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'hc-evidences'
    and public.is_hc_member()
  )
  with check (
    bucket_id = 'hc-evidences'
    and public.is_hc_member()
  );

drop policy if exists "hc_evidences_storage_delete" on storage.objects;
create policy "hc_evidences_storage_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'hc-evidences'
    and (
      public.is_hc_head()
      or (public.is_hc_member() and owner = (select auth.uid()))
    )
  );
