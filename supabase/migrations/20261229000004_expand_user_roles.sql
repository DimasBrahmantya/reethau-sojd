-- Expand user roles from ('admin', 'user') to 4 roles:
--   - 'superadmin'      : Full access including user & role management
--   - 'admin_od'        : Organization Development admin (SO/JD/master data management)
--   - 'leader_approval' : Leader who reviews/approves SO & JD submissions
--   - 'user'            : Standard user (view/export active SO & JD, can submit proposals)

-- 1. Drop existing role check constraint safely
do $$
declare
  v_constraint text;
begin
  select c.conname
    into v_constraint
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'profiles'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%role%';

  if v_constraint is not null then
    execute format('alter table public.profiles drop constraint %I', v_constraint);
  end if;
end
$$;

-- 2. Migrate existing 'admin' accounts to 'superadmin'
update public.profiles
set role = 'superadmin'
where role = 'admin';

-- 3. Add updated role check constraint
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('superadmin', 'admin_od', 'leader_approval', 'user'));

-- 4. Update helper functions for RLS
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
      and role in ('superadmin', 'admin_od')
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.is_superadmin()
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
      and role = 'superadmin'
  );
$$;

revoke execute on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

create or replace function public.is_leader_approval()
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
      and role = 'leader_approval'
  );
$$;

revoke execute on function public.is_leader_approval() from public, anon;
grant execute on function public.is_leader_approval() to authenticated;
