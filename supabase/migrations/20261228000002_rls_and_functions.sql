-- Phase 2: Functions, Triggers, Column Privileges, and Row Level Security (RLS)

-- 1. Helper: check whether current authenticated user is an admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2. Auto-create profile row when a new auth.users record is created
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(new.email, 'Pengguna'), '@', 1)
  );

  insert into public.profiles (id, full_name, role)
  values (new.id, v_full_name, 'user')
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Prevent circular hierarchy in positions (serialized via advisory lock)
create or replace function public.prevent_position_cycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.parent_position_id is null then
    return new;
  end if;

  -- Prevent concurrent updates from forming a cycle
  perform pg_advisory_xact_lock(hashtext('positions_hierarchy'));

  if new.parent_position_id = new.id or exists (
    with recursive up as (
      select id, parent_position_id
      from public.positions
      where id = new.parent_position_id
      union
      select p.id, p.parent_position_id
      from public.positions p
      join up on p.id = up.parent_position_id
    )
    select 1 from up where id = new.id
  ) then
    raise exception 'position hierarchy cycle';
  end if;

  return new;
end;
$$;

create trigger positions_no_cycle
  before insert or update of parent_position_id on public.positions
  for each row execute function public.prevent_position_cycle();

-- 4. Atomic publish of a draft Job Description (archives current active version)
create or replace function public.publish_job_description(p_jd_id uuid)
returns public.job_descriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.job_descriptions;
  v_result public.job_descriptions;
begin
  if not public.is_admin() then
    raise exception 'Hanya Admin yang dapat memublikasikan Job Description.'
      using errcode = '42501';
  end if;

  select *
  into v_target
  from public.job_descriptions
  where id = p_jd_id
  for update;

  if not found then
    raise exception 'Job Description tidak ditemukan.';
  end if;

  if v_target.status <> 'draft' then
    raise exception 'Hanya Job Description berstatus draft yang dapat dipublikasikan.';
  end if;

  -- Archive currently active JD for the same position (if any)
  update public.job_descriptions
  set status = 'archived',
      updated_by = auth.uid()
  where position_id = v_target.position_id
    and status = 'active';

  -- Activate target draft
  update public.job_descriptions
  set status = 'active',
      updated_by = auth.uid()
  where id = p_jd_id
  returning * into v_result;

  return v_result;
end;
$$;

revoke execute on function public.publish_job_description(uuid) from public, anon;
grant execute on function public.publish_job_description(uuid) to authenticated;

-- 5. Enable Row Level Security on ALL tables
alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.positions enable row level security;
alter table public.employees enable row level security;
alter table public.job_descriptions enable row level security;
alter table public.company_settings enable row level security;

-- 6. Column-level protection on profiles.role
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- RLS: profiles
create policy profiles_select_own_or_admin
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- RLS: departments
create policy departments_select_authenticated
  on public.departments
  for select
  to authenticated
  using (true);

create policy departments_insert_admin
  on public.departments
  for insert
  to authenticated
  with check (public.is_admin());

create policy departments_update_admin
  on public.departments
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy departments_delete_admin
  on public.departments
  for delete
  to authenticated
  using (public.is_admin());

-- RLS: positions
create policy positions_select_authenticated
  on public.positions
  for select
  to authenticated
  using (true);

create policy positions_insert_admin
  on public.positions
  for insert
  to authenticated
  with check (public.is_admin());

create policy positions_update_admin
  on public.positions
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy positions_delete_admin
  on public.positions
  for delete
  to authenticated
  using (public.is_admin());

-- RLS: employees
create policy employees_select_authenticated
  on public.employees
  for select
  to authenticated
  using (true);

create policy employees_insert_admin
  on public.employees
  for insert
  to authenticated
  with check (public.is_admin());

create policy employees_update_admin
  on public.employees
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy employees_delete_admin
  on public.employees
  for delete
  to authenticated
  using (public.is_admin());

-- RLS: job_descriptions
create policy jd_select_active_or_admin
  on public.job_descriptions
  for select
  to authenticated
  using (status = 'active' or public.is_admin());

create policy jd_insert_draft_admin
  on public.job_descriptions
  for insert
  to authenticated
  with check (status = 'draft' and public.is_admin());

create policy jd_update_draft_admin
  on public.job_descriptions
  for update
  to authenticated
  using (status = 'draft' and public.is_admin())
  with check (status = 'draft' and public.is_admin());

create policy jd_delete_draft_admin
  on public.job_descriptions
  for delete
  to authenticated
  using (status = 'draft' and public.is_admin());

-- RLS: company_settings
create policy company_settings_select_authenticated
  on public.company_settings
  for select
  to authenticated
  using (true);

create policy company_settings_update_admin
  on public.company_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
