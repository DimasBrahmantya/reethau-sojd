-- Add employee_code (ID Karyawan) to employees and unit_type + parent_id to departments

-- 1. employees.employee_code (ID Karyawan / NIK)
alter table public.employees
  add column if not exists employee_code text;

create unique index if not exists employees_employee_code_unique_idx
  on public.employees (upper(trim(employee_code)))
  where employee_code is not null and length(trim(employee_code)) > 0;

-- 2. departments.unit_type (direktorat | divisi | departemen) & parent_id
alter table public.departments
  add column if not exists unit_type text not null default 'divisi',
  add column if not exists parent_id uuid references public.departments(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'departments_unit_type_check'
  ) then
    alter table public.departments
      add constraint departments_unit_type_check
      check (unit_type in ('direktorat', 'divisi', 'departemen'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'departments_no_self_parent'
  ) then
    alter table public.departments
      add constraint departments_no_self_parent
      check (parent_id is null or parent_id <> id);
  end if;
end
$$;

create index if not exists departments_parent_id_idx on public.departments (parent_id);

-- Update existing seeded units
update public.departments
set unit_type = 'direktorat'
where lower(trim(name)) = 'direksi';

update public.departments
set unit_type = 'divisi',
    parent_id = (select id from public.departments where lower(trim(name)) = 'direksi' limit 1)
where lower(trim(name)) = 'human capital'
  and parent_id is null;
