-- Add dynamic custom_fields (JSONB) on employees and archive table for uploaded Excel files

-- 1. employees.custom_fields for storing arbitrary extra columns from uploaded Excel files
alter table public.employees
  add column if not exists custom_fields jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'employees_custom_fields_object_check'
  ) then
    alter table public.employees
      add constraint employees_custom_fields_object_check
      check (jsonb_typeof(custom_fields) = 'object');
  end if;
end
$$;

-- 2. employee_import_logs: stores every uploaded Excel/CSV file & metadata so admin/developer can download & inspect it
create table if not exists public.employee_import_logs (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size >= 0),
  file_base64 text not null,
  headers jsonb not null default '[]'::jsonb,
  mapping jsonb,
  row_count integer not null default 0,
  summary jsonb,
  status text not null default 'parsed' check (status in ('parsed', 'imported')),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists employee_import_logs_created_at_idx
  on public.employee_import_logs (created_at desc);

alter table public.employee_import_logs enable row level security;

drop policy if exists "employee_import_logs_admin_all" on public.employee_import_logs;
create policy "employee_import_logs_admin_all"
  on public.employee_import_logs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
