-- Phase 9 Enhancement: Mercer IPE (International Position Evaluation) JD Template Fields
-- Backward-compatible additive migration for job_descriptions

alter table public.job_descriptions
  add column if not exists key_challenges jsonb,
  add column if not exists working_conditions text,
  add column if not exists mercer_ipe_profile jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'job_descriptions_key_challenges_check'
  ) then
    alter table public.job_descriptions
      add constraint job_descriptions_key_challenges_check
      check (key_challenges is null or jsonb_typeof(key_challenges) = 'array');
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'job_descriptions_mercer_ipe_profile_check'
  ) then
    alter table public.job_descriptions
      add constraint job_descriptions_mercer_ipe_profile_check
      check (mercer_ipe_profile is null or jsonb_typeof(mercer_ipe_profile) = 'object');
  end if;
end
$$;
