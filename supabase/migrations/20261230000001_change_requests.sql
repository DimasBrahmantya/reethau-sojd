-- Phase 9: Change Requests & Leader Approval Workflow for SO & JD
-- Enables standard users to submit SO/JD change proposals and leader_approval / admin_od / superadmin to review them.

create or replace function public.can_approve_so_jd()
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
      and role in ('superadmin', 'admin_od', 'leader_approval')
  );
$$;

revoke execute on function public.can_approve_so_jd() from public, anon;
grant execute on function public.can_approve_so_jd() to authenticated;

create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null check (request_type in ('so', 'jd')),
  title text not null check (length(trim(title)) > 0),
  department_id uuid references public.departments(id) on delete set null,
  position_id uuid references public.positions(id) on delete set null,
  description text not null check (length(trim(description)) > 0),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists change_requests_status_idx
  on public.change_requests (status);

create index if not exists change_requests_submitted_by_idx
  on public.change_requests (submitted_by);

create index if not exists change_requests_created_at_idx
  on public.change_requests (created_at desc);

drop trigger if exists change_requests_set_updated_at on public.change_requests;
create trigger change_requests_set_updated_at
  before update on public.change_requests
  for each row execute function public.set_updated_at();

alter table public.change_requests enable row level security;

-- Authenticated users can read their own requests; approvers can read all requests
drop policy if exists "change_requests_select" on public.change_requests;
create policy "change_requests_select"
  on public.change_requests
  for select
  to authenticated
  using (
    submitted_by = (select auth.uid())
    or public.can_approve_so_jd()
  );

-- Any authenticated user can submit a new pending request as themselves
drop policy if exists "change_requests_insert" on public.change_requests;
create policy "change_requests_insert"
  on public.change_requests
  for insert
  to authenticated
  with check (
    submitted_by = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
  );

-- Approvers can review (approve/reject) any request
drop policy if exists "change_requests_update_approver" on public.change_requests;
create policy "change_requests_update_approver"
  on public.change_requests
  for update
  to authenticated
  using (public.can_approve_so_jd())
  with check (public.can_approve_so_jd());

-- Submitters can cancel their own pending request
drop policy if exists "change_requests_update_owner_cancel" on public.change_requests;
create policy "change_requests_update_owner_cancel"
  on public.change_requests
  for update
  to authenticated
  using (
    submitted_by = (select auth.uid())
    and status = 'pending'
  )
  with check (
    submitted_by = (select auth.uid())
    and status = 'cancelled'
  );

-- Only admins can delete change requests
drop policy if exists "change_requests_delete_admin" on public.change_requests;
create policy "change_requests_delete_admin"
  on public.change_requests
  for delete
  to authenticated
  using (public.is_admin());
