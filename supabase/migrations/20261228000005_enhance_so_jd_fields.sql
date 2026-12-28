-- Phase 8 Enhancement: Corporate SO & JD Supporting Fields
-- Backward-compatible additive migration for departments, positions, job_descriptions, company_settings

-- 1. departments: short code for automatic document numbering (e.g. DIR, HRD, OPS)
alter table public.departments
  add column if not exists code text;

create unique index if not exists departments_code_unique_idx
  on public.departments (upper(trim(code)))
  where code is not null and length(trim(code)) > 0;

update public.departments
set code = 'DIR'
where lower(trim(name)) = 'direksi'
  and (code is null or length(trim(code)) = 0);

-- 2. positions: code, grade, work_location, node_type (structural/assistant), functional_parent_id (dotted line)
alter table public.positions
  add column if not exists code text,
  add column if not exists grade text,
  add column if not exists work_location text,
  add column if not exists node_type text not null default 'structural',
  add column if not exists functional_parent_id uuid references public.positions(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'positions_node_type_check'
  ) then
    alter table public.positions
      add constraint positions_node_type_check
      check (node_type in ('structural', 'assistant'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'positions_functional_parent_valid_check'
  ) then
    alter table public.positions
      add constraint positions_functional_parent_valid_check
      check (
        functional_parent_id is null
        or (
          functional_parent_id <> id
          and (parent_position_id is null or functional_parent_id <> parent_position_id)
        )
      );
  end if;
end
$$;

create unique index if not exists positions_code_unique_idx
  on public.positions (upper(trim(code)))
  where code is not null and length(trim(code)) > 0;

create index if not exists positions_functional_parent_id_idx
  on public.positions (functional_parent_id);

-- 3. job_descriptions: job_dimensions, competencies, next_review_date, change_summary
alter table public.job_descriptions
  add column if not exists job_dimensions jsonb,
  add column if not exists competencies jsonb,
  add column if not exists next_review_date date,
  add column if not exists change_summary text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'job_descriptions_job_dimensions_check'
  ) then
    alter table public.job_descriptions
      add constraint job_descriptions_job_dimensions_check
      check (job_dimensions is null or jsonb_typeof(job_dimensions) = 'array');
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'job_descriptions_competencies_check'
  ) then
    alter table public.job_descriptions
      add constraint job_descriptions_competencies_check
      check (competencies is null or jsonb_typeof(competencies) = 'object');
  end if;
end
$$;

-- 4. company_settings: document_code_prefix, so_version, so_effective_date, standard_hse_clause
alter table public.company_settings
  add column if not exists document_code_prefix text not null default 'RCE',
  add column if not exists so_version text,
  add column if not exists so_effective_date date,
  add column if not exists standard_hse_clause text;
