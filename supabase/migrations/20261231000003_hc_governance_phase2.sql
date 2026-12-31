-- HC Governance Phase 2:
-- 1. Monthly Department Work Plan document header (Draft / Finalized + commitment)
-- 2. Action Item tracker_id, document_number, and private evidence_files attachments
-- 3. Culture Session private media_files attachments

create table if not exists public.hc_department_work_plans (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  month_period text not null check (month_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  department_head_id uuid references public.profiles(id) on delete set null,
  meeting_date date,
  priorities text,
  support_needed text,
  head_notes text,
  status text not null default 'draft' check (status in ('draft', 'finalized')),
  finalized_by uuid references public.profiles(id) on delete set null,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, month_period)
);

create index if not exists hc_dept_work_plans_dept_month_idx
  on public.hc_department_work_plans(department_id, month_period);

drop trigger if exists hc_department_work_plans_touch on public.hc_department_work_plans;
create trigger hc_department_work_plans_touch
  before update on public.hc_department_work_plans
  for each row execute function public.hc_touch_updated_at();

alter table public.hc_department_work_plans enable row level security;

drop policy if exists hc_department_work_plans_select on public.hc_department_work_plans;
create policy hc_department_work_plans_select
  on public.hc_department_work_plans for select to authenticated
  using (public.is_hc_member());

drop policy if exists hc_department_work_plans_write on public.hc_department_work_plans;
create policy hc_department_work_plans_write
  on public.hc_department_work_plans for all to authenticated
  using (public.is_hc_validator())
  with check (public.is_hc_validator());

-- Action Items: tracker_id, document_number, and evidence_files metadata
alter table public.hc_action_items
  add column if not exists tracker_id text,
  add column if not exists document_number text,
  add column if not exists evidence_files jsonb not null default '[]'::jsonb;

create unique index if not exists hc_action_items_tracker_id_uidx
  on public.hc_action_items(tracker_id)
  where tracker_id is not null;

-- Culture Sessions: media_files metadata
alter table public.hc_culture_sessions
  add column if not exists media_files jsonb not null default '[]'::jsonb;
