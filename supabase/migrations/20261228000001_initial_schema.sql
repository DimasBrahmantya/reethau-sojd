-- Phase 2: Initial Schema for SO & JD Management (PT Reethau Cipta Energi)
-- Tables: profiles, departments, positions, employees, job_descriptions, company_settings

-- 1. profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. departments
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null
);

-- Case-insensitive unique department name
create unique index departments_name_unique_idx
  on public.departments (lower(trim(name)));

-- 3. positions
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  parent_position_id uuid references public.positions(id) on delete restrict,
  name text not null check (length(trim(name)) > 0),
  level integer,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  constraint positions_no_self_parent check (
    parent_position_id is null or parent_position_id <> id
  )
);

create index positions_department_id_idx on public.positions (department_id);
create index positions_parent_position_id_idx on public.positions (parent_position_id);

-- 4. employees (position holders; 0, 1, or many per position)
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.positions(id) on delete restrict,
  full_name text not null check (length(trim(full_name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null
);

create index employees_position_id_idx on public.employees (position_id);

-- 5. job_descriptions (versioned per position, max 1 active)
create table public.job_descriptions (
  id uuid primary key default gen_random_uuid(),
  position_id uuid not null references public.positions(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  job_purpose text not null,
  responsibilities jsonb not null default '[]'::jsonb
    check (jsonb_typeof(responsibilities) = 'array'),
  authorities jsonb not null default '[]'::jsonb
    check (jsonb_typeof(authorities) = 'array'),
  qualifications jsonb not null default '[]'::jsonb
    check (jsonb_typeof(qualifications) = 'array'),
  work_relationships jsonb not null default '{"internal":[],"external":[]}'::jsonb
    check (
      jsonb_typeof(work_relationships) = 'object'
      and jsonb_typeof(work_relationships->'internal') = 'array'
      and jsonb_typeof(work_relationships->'external') = 'array'
    ),
  performance_indicators jsonb
    check (performance_indicators is null or jsonb_typeof(performance_indicators) = 'array'),
  document_code text,
  effective_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  constraint job_descriptions_position_version_unique unique (position_id, version_number)
);

create unique index job_descriptions_one_active
  on public.job_descriptions (position_id)
  where status = 'active';

create index job_descriptions_position_id_idx on public.job_descriptions (position_id);

-- 6. company_settings (single-row configuration)
create table public.company_settings (
  id integer primary key check (id = 1),
  company_name text not null,
  address text,
  logo_path text,
  primary_color text not null,
  prepared_by text,
  reviewed_by text,
  approved_by text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger departments_set_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

create trigger positions_set_updated_at
  before update on public.positions
  for each row execute function public.set_updated_at();

create trigger employees_set_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

create trigger job_descriptions_set_updated_at
  before update on public.job_descriptions
  for each row execute function public.set_updated_at();

create trigger company_settings_set_updated_at
  before update on public.company_settings
  for each row execute function public.set_updated_at();
