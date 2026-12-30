-- ============================================================================
-- Migration: HC Monthly Planning & Single Active HC Head Constraint
-- Date: 2026-12-30
-- Purpose:
--   1. Enforce at most 1 active `hc_head` (Head of Human Capital) in `hc_members`.
--   2. Add `hc_monthly_plans` and `hc_monthly_plan_programs` tables to support
--      the complete Monthly Planning workflow:
--      Start of Month -> Retrieve Approved Annual Programs -> Review Previous Month
--      -> Identify Monthly Priorities -> Select Programs & Milestones
--      -> Define Monthly Activities (PIC & Due Dates) -> Confirm KPI & Budget
--      -> HC Head Reviews Monthly Plan -> Publish Monthly Work Plan / Revise.
--   3. Link `hc_activities.monthly_plan_id` -> `hc_monthly_plans.id` and update
--      RLS policies so validators can manage monthly activities while the
--      monthly plan is in `draft` or `revision_required`.
-- ============================================================================

-- 1. Single active HC Head constraint (Head of Human Capital = 1 person)
create unique index if not exists uq_hc_members_single_active_head
  on public.hc_members (hc_role)
  where hc_role = 'hc_head' and is_active = true;

-- 2. Monthly Plans table (`hc_monthly_plans`)
create table if not exists public.hc_monthly_plans (
  id uuid primary key default gen_random_uuid(),
  planning_year_id uuid not null references public.hc_planning_years(id) on delete cascade,
  month integer not null check (month between 1 and 12),
  title text not null,
  previous_month_notes text,
  monthly_priorities jsonb not null default '[]'::jsonb,
  kpi_budget_confirmed boolean not null default false,
  kpi_budget_notes text,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'revision_required', 'published')),
  review_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  unique (planning_year_id, month)
);

create index if not exists idx_hc_monthly_plans_year_month
  on public.hc_monthly_plans (planning_year_id, month);

create index if not exists idx_hc_monthly_plans_status
  on public.hc_monthly_plans (status);

-- 3. Monthly Plan Selected Programs & Milestones (`hc_monthly_plan_programs`)
create table if not exists public.hc_monthly_plan_programs (
  id uuid primary key default gen_random_uuid(),
  monthly_plan_id uuid not null references public.hc_monthly_plans(id) on delete cascade,
  program_id uuid not null references public.hc_programs(id) on delete cascade,
  milestones jsonb not null default '[]'::jsonb,
  budget_allocation numeric(15,2) not null default 0 check (budget_allocation >= 0),
  kpi_focus_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (monthly_plan_id, program_id)
);

create index if not exists idx_hc_monthly_plan_programs_plan
  on public.hc_monthly_plan_programs (monthly_plan_id);

create index if not exists idx_hc_monthly_plan_programs_program
  on public.hc_monthly_plan_programs (program_id);

-- 4. Link `hc_activities` to `hc_monthly_plans`
alter table public.hc_activities
  add column if not exists monthly_plan_id uuid references public.hc_monthly_plans(id) on delete set null;

create index if not exists idx_hc_activities_monthly_plan_id
  on public.hc_activities (monthly_plan_id);

-- 5. Updated-at triggers
drop trigger if exists trg_hc_monthly_plans_updated_at on public.hc_monthly_plans;
create trigger trg_hc_monthly_plans_updated_at
  before update on public.hc_monthly_plans
  for each row execute function public.set_updated_at();

drop trigger if exists trg_hc_monthly_plan_programs_updated_at on public.hc_monthly_plan_programs;
create trigger trg_hc_monthly_plan_programs_updated_at
  before update on public.hc_monthly_plan_programs
  for each row execute function public.set_updated_at();

-- 6. Enable RLS on new tables
alter table public.hc_monthly_plans enable row level security;
alter table public.hc_monthly_plan_programs enable row level security;

-- 6.1 hc_monthly_plans policies
drop policy if exists "hc_monthly_plans_select" on public.hc_monthly_plans;
create policy "hc_monthly_plans_select"
  on public.hc_monthly_plans for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_monthly_plans_insert_validator" on public.hc_monthly_plans;
create policy "hc_monthly_plans_insert_validator"
  on public.hc_monthly_plans for insert to authenticated
  with check (
    public.is_hc_validator()
    and status in ('draft', 'submitted')
  );

drop policy if exists "hc_monthly_plans_update_validator" on public.hc_monthly_plans;
create policy "hc_monthly_plans_update_validator"
  on public.hc_monthly_plans for update to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and status in ('draft', 'revision_required')
    )
  )
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and status in ('draft', 'submitted', 'revision_required')
    )
  );

drop policy if exists "hc_monthly_plans_delete_head" on public.hc_monthly_plans;
create policy "hc_monthly_plans_delete_head"
  on public.hc_monthly_plans for delete to authenticated
  using (public.is_hc_head() and status <> 'published');

-- 6.2 hc_monthly_plan_programs policies
drop policy if exists "hc_monthly_plan_programs_select" on public.hc_monthly_plan_programs;
create policy "hc_monthly_plan_programs_select"
  on public.hc_monthly_plan_programs for select to authenticated
  using (public.is_hc_member());

drop policy if exists "hc_monthly_plan_programs_insert_validator" on public.hc_monthly_plan_programs;
create policy "hc_monthly_plan_programs_insert_validator"
  on public.hc_monthly_plan_programs for insert to authenticated
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_monthly_plans mp
        where mp.id = monthly_plan_id
          and mp.status in ('draft', 'revision_required')
      )
    )
  );

drop policy if exists "hc_monthly_plan_programs_update_validator" on public.hc_monthly_plan_programs;
create policy "hc_monthly_plan_programs_update_validator"
  on public.hc_monthly_plan_programs for update to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_monthly_plans mp
        where mp.id = monthly_plan_id
          and mp.status in ('draft', 'revision_required')
      )
    )
  )
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_monthly_plans mp
        where mp.id = monthly_plan_id
          and mp.status in ('draft', 'revision_required')
      )
    )
  );

drop policy if exists "hc_monthly_plan_programs_delete_validator" on public.hc_monthly_plan_programs;
create policy "hc_monthly_plan_programs_delete_validator"
  on public.hc_monthly_plan_programs for delete to authenticated
  using (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and exists (
        select 1
        from public.hc_monthly_plans mp
        where mp.id = monthly_plan_id
          and mp.status in ('draft', 'revision_required')
      )
    )
  );

-- 6.3 Extend hc_activities policies to allow managing monthly activities
--     attached to an editable monthly plan (draft / revision_required) even
--     after the parent Annual Program is `approved_locked`.
drop policy if exists "hc_activities_insert_validator" on public.hc_activities;
create policy "hc_activities_insert_validator"
  on public.hc_activities for insert to authenticated
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and (
        exists (
          select 1
          from public.hc_programs p
          where p.id = program_id
            and p.approval_status <> 'approved_locked'
        )
        or (
          monthly_plan_id is not null
          and exists (
            select 1
            from public.hc_monthly_plans mp
            where mp.id = monthly_plan_id
              and mp.status in ('draft', 'revision_required')
          )
        )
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
      and (
        exists (
          select 1
          from public.hc_programs p
          where p.id = program_id
            and p.approval_status <> 'approved_locked'
        )
        or (
          monthly_plan_id is not null
          and exists (
            select 1
            from public.hc_monthly_plans mp
            where mp.id = monthly_plan_id
              and mp.status in ('draft', 'revision_required')
          )
        )
      )
    )
  )
  with check (
    public.is_hc_head()
    or (
      public.is_hc_validator()
      and (
        exists (
          select 1
          from public.hc_programs p
          where p.id = program_id
            and p.approval_status <> 'approved_locked'
        )
        or (
          monthly_plan_id is not null
          and exists (
            select 1
            from public.hc_monthly_plans mp
            where mp.id = monthly_plan_id
              and mp.status in ('draft', 'revision_required')
          )
        )
      )
    )
  );

drop policy if exists "hc_activities_delete_head" on public.hc_activities;
create policy "hc_activities_delete_head"
  on public.hc_activities for delete to authenticated
  using (
    (
      public.is_hc_head()
      and exists (
        select 1
        from public.hc_programs p
        where p.id = program_id
          and p.approval_status <> 'approved_locked'
      )
    )
    or (
      public.is_hc_validator()
      and monthly_plan_id is not null
      and status = 'not_started'
      and exists (
        select 1
        from public.hc_monthly_plans mp
        where mp.id = monthly_plan_id
          and mp.status in ('draft', 'revision_required')
      )
    )
  );
