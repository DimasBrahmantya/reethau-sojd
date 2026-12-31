-- HC Governance Phase 3:
-- 1. KPI Exceptions (`hc_kpi_exceptions`) for Week-4 cross-department review
-- 2. Meeting Management (`hc_meetings`) & Exception Reviews (`hc_meeting_exception_reviews`)
-- 3. Link `hc_action_items` to source meeting & KPI exception

-- ============================================================================
-- 1. KPI EXCEPTIONS
-- ============================================================================

create table if not exists public.hc_kpi_exceptions (
  id uuid primary key default gen_random_uuid(),
  kpi_id uuid not null references public.hc_kpis(id) on delete cascade,
  monitoring_id uuid references public.hc_kpi_monitoring(id) on delete set null,
  department_id uuid not null references public.departments(id) on delete restrict,
  month_period text not null check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  related_department_ids jsonb not null default '[]'::jsonb,
  facts text not null check (length(trim(facts)) > 0),
  impact_urgency text,
  status_snapshot text check (status_snapshot in ('on_track', 'at_risk', 'off_track')),
  needs_cross_dept_support boolean not null default true,
  attempted_solution text,
  proposed_support text,
  decision_requested text,
  proposer_profile_id uuid references public.profiles(id) on delete set null,
  priority text not null default 'high' check (priority in ('high', 'medium', 'low')),
  evidence_url text,
  document_id uuid references public.hc_documents(id) on delete set null,
  status text not null default 'proposed' check (
    status in ('draft', 'proposed', 'reviewed', 'closed')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hc_kpi_exceptions_period_idx
  on public.hc_kpi_exceptions(month_period, status);
create index if not exists hc_kpi_exceptions_kpi_idx
  on public.hc_kpi_exceptions(kpi_id);

-- ============================================================================
-- 2. MEETINGS & EXCEPTION REVIEWS
-- ============================================================================

create table if not exists public.hc_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  meeting_type text not null default 'department' check (
    meeting_type in ('department', 'cross_dept_kpi_review')
  ),
  is_cross_department boolean not null default false,
  month_period text check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  meeting_date date not null,
  start_time text,
  end_time text,
  location text,
  department_id uuid references public.departments(id) on delete set null,
  organizer_profile_id uuid references public.profiles(id) on delete set null,
  leader_profile_id uuid references public.profiles(id) on delete set null,
  notetaker_profile_id uuid references public.profiles(id) on delete set null,
  objective text,
  summary text,
  agenda text,
  minutes text,
  decisions text,
  minutes_status text not null default 'draft' check (minutes_status in ('draft', 'completed')),
  next_review_date date,
  escalation_issues text,
  escalation_recipient text,
  leader_notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hc_meetings_date_idx on public.hc_meetings(meeting_date desc);
create index if not exists hc_meetings_period_idx on public.hc_meetings(month_period);

create table if not exists public.hc_meeting_exception_reviews (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.hc_meetings(id) on delete cascade,
  exception_id uuid not null references public.hc_kpi_exceptions(id) on delete cascade,
  discussion_notes text,
  options text,
  decision text,
  decided_by_profile_id uuid references public.profiles(id) on delete set null,
  primary_pic_profile_id uuid references public.profiles(id) on delete set null,
  due_date date,
  linked_action_id uuid references public.hc_action_items(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, exception_id)
);

create index if not exists hc_meeting_exc_reviews_meeting_idx
  on public.hc_meeting_exception_reviews(meeting_id);

-- Link Action Items to Meeting & Exception
alter table public.hc_action_items
  add column if not exists source_meeting_id uuid references public.hc_meetings(id) on delete set null,
  add column if not exists exception_id uuid references public.hc_kpi_exceptions(id) on delete set null;

create index if not exists hc_action_items_meeting_idx on public.hc_action_items(source_meeting_id);
create index if not exists hc_action_items_exception_idx on public.hc_action_items(exception_id);

-- ============================================================================
-- 3. updated_at TRIGGERS & RLS
-- ============================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'hc_kpi_exceptions', 'hc_meetings', 'hc_meeting_exception_reviews'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.hc_touch_updated_at()',
      t || '_touch', t
    );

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
