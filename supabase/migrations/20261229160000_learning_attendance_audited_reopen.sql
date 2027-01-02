begin;

create table if not exists public.learning_attendance_register_reopen_audit (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  organization_id uuid not null,
  class_group_id uuid not null,
  attendance_session_id uuid not null,
  attendance_date date not null,
  reopened_by uuid not null,
  correction_reason text not null,
  original_session_status text not null,
  original_records jsonb not null default '[]'::jsonb,
  reopened_at timestamptz not null default now()
);

create index if not exists learning_attendance_reopen_audit_session_idx
  on public.learning_attendance_register_reopen_audit
  (organization_id, attendance_session_id, reopened_at desc);

alter table public.learning_attendance_register_reopen_audit enable row level security;
revoke all on table public.learning_attendance_register_reopen_audit from public, anon, authenticated;

create or replace function public.reopen_learning_attendance_register(
  p_session_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_session record;
  v_snapshot jsonb;
  v_audit_id uuid;
begin
  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_user_id is null then
    raise exception 'Authenticated user profile not found';
  end if;

  if p_session_id is null then
    raise exception 'An attendance register is required';
  end if;

  if length(trim(coalesce(p_reason, ''))) < 10
     or length(trim(coalesce(p_reason, ''))) > 500 then
    raise exception 'A correction reason between 10 and 500 characters is required';
  end if;

  select s.id, s.tenant_id, s.organization_id, s.class_group_id,
         s.attendance_date, s.status
    into v_session
  from public.learning_attendance_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'Attendance register not found';
  end if;

  if v_session.status <> 'submitted' then
    raise exception 'Only submitted attendance registers can be reopened';
  end if;

  if not exists (
    select 1
    from public.organization_memberships om
    join public.roles r
      on r.id = om.role_id
     and r.tenant_id = om.tenant_id
    where om.user_id = v_user_id
      and om.organization_id = v_session.organization_id
      and om.status = 'active'
      and upper(trim(r.name)) in ('OWNER', 'MANAGER')
      and public.learning_can_manage_academic_records(v_session.organization_id)
  ) then
    raise exception 'You do not have permission to reopen attendance registers';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'student_user_id', r.student_user_id,
        'attendance_status', r.attendance_status,
        'note', r.note,
        'marked_by', r.marked_by,
        'marked_at', r.marked_at
      )
      order by r.student_user_id
    ),
    '[]'::jsonb
  )
  into v_snapshot
  from public.learning_attendance_records r
  where r.organization_id = v_session.organization_id
    and r.attendance_session_id = v_session.id;

  insert into public.learning_attendance_register_reopen_audit (
    tenant_id,
    organization_id,
    class_group_id,
    attendance_session_id,
    attendance_date,
    reopened_by,
    correction_reason,
    original_session_status,
    original_records
  )
  values (
    v_session.tenant_id,
    v_session.organization_id,
    v_session.class_group_id,
    v_session.id,
    v_session.attendance_date,
    v_user_id,
    trim(p_reason),
    v_session.status,
    v_snapshot
  )
  returning id into v_audit_id;

  update public.learning_attendance_sessions
  set status = 'open',
      updated_at = now()
  where id = v_session.id
    and organization_id = v_session.organization_id;

  return v_audit_id;
end;
$function$;

revoke all on function public.reopen_learning_attendance_register(uuid, text) from public, anon;
grant execute on function public.reopen_learning_attendance_register(uuid, text) to authenticated;


-- Permit the audited reopen RPC to transition a submitted register to open.
-- The audit row must have been created by the current user in this same transaction;
-- direct table updates cannot manufacture this authorization because the audit table
-- has no client grants and RLS is enabled.
create or replace function public.learning_guard_attendance_session_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'open' then
      raise exception 'New attendance registers must start open and be submitted through the validated workflow';
    end if;
    new.submitted_at := null;
    return new;
  end if;

  if new.tenant_id is distinct from old.tenant_id
    or new.organization_id is distinct from old.organization_id
    or new.class_group_id is distinct from old.class_group_id
    or new.attendance_date is distinct from old.attendance_date then
    raise exception 'An attendance register cannot be moved to another school, class, or date';
  end if;

  if old.status = 'submitted'
    and new.status = 'open'
    and exists (
      select 1
      from public.learning_attendance_register_reopen_audit audit
      where audit.attendance_session_id = old.id
        and audit.organization_id = old.organization_id
        and audit.reopened_by = public.learning_current_user_id()
        and audit.reopened_at = transaction_timestamp()
    ) then
    new.submitted_at := null;
    return new;
  end if;

  if old.status = 'submitted' then
    new.status := 'submitted';
    new.submitted_at := old.submitted_at;
  elsif new.status = 'submitted' then
    if not (
      (
        exists (
          select 1
          from public.get_current_user_permissions() permission
          where permission.permission_code = 'learning.academic.manage'
        )
        and public.is_organization_member(new.organization_id)
      )
      or exists (
        select 1
        from public.learning_class_memberships cm
        where cm.tenant_id = new.tenant_id
          and cm.organization_id = new.organization_id
          and cm.class_group_id = new.class_group_id
          and cm.user_id = public.learning_current_user_id()
          and cm.membership_type = 'teacher'
          and cm.status = 'active'
      )
    ) then
      raise exception 'You do not have permission to submit this attendance register';
    end if;

    if exists (
      select 1
      from public.learning_class_memberships cm
      where cm.tenant_id = new.tenant_id
        and cm.organization_id = new.organization_id
        and cm.class_group_id = new.class_group_id
        and cm.membership_type = 'student'
        and cm.status = 'active'
        and not exists (
          select 1
          from public.learning_attendance_records r
          where r.tenant_id = new.tenant_id
            and r.organization_id = new.organization_id
            and r.attendance_session_id = new.id
            and r.student_user_id = cm.user_id
        )
    ) then
      raise exception 'Mark every active student before submitting the attendance register';
    end if;

    new.submitted_at := coalesce(new.submitted_at, now());
  else
    new.submitted_at := null;
  end if;

  return new;
end;
$function$;
revoke all on function public.learning_guard_attendance_session_update() from public, anon, authenticated;

-- Assert the audited correction path remains protected and connected to the
-- existing submitted-only Parent Portal attendance summary.
do $verification$
declare
  v_reopen_definition text;
  v_guard_definition text;
  v_parent_summary_definition text;
begin
  if not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'learning_attendance_register_reopen_audit'
      and c.relrowsecurity
  ) then
    raise exception 'Attendance reopen audit table must have row-level security enabled';
  end if;

  if has_table_privilege('anon', 'public.learning_attendance_register_reopen_audit', 'SELECT')
     or has_table_privilege('authenticated', 'public.learning_attendance_register_reopen_audit', 'SELECT') then
    raise exception 'Attendance reopen audit snapshots must not be readable by client roles';
  end if;

  if not has_function_privilege('authenticated', 'public.reopen_learning_attendance_register(uuid,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.reopen_learning_attendance_register(uuid,text)', 'EXECUTE') then
    raise exception 'Attendance reopen RPC grants are not restricted to authenticated users';
  end if;

  select pg_get_functiondef('public.reopen_learning_attendance_register(uuid,text)'::regprocedure)
    into v_reopen_definition;
  if v_reopen_definition not like '%learning_can_manage_academic_records%'
     or v_reopen_definition not like '%OWNER%'
     or v_reopen_definition not like '%MANAGER%' then
    raise exception 'Attendance reopen RPC must enforce organization-scoped academic permission and OWNER/MANAGER role';
  end if;

  select pg_get_functiondef('public.learning_guard_attendance_session_update()'::regprocedure)
    into v_guard_definition;
  if v_guard_definition not like '%learning_attendance_register_reopen_audit%'
     or v_guard_definition not like '%transaction_timestamp()%' then
    raise exception 'Attendance session guard must require the current transaction audit record for reopening';
  end if;

  if not exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'learning_attendance_sessions'
      and t.tgname = 'learning_attendance_session_integrity'
      and not t.tgisinternal
  ) then
    raise exception 'Attendance session integrity trigger is missing';
  end if;

  select pg_get_functiondef('public.get_learning_parent_attendance_summary(uuid,integer)'::regprocedure)
    into v_parent_summary_definition;
  if v_parent_summary_definition not like '%submitted%'
     or v_parent_summary_definition not like '%learning_parent_student_links%' then
    raise exception 'Parent attendance summary must remain limited to submitted registers and active parent links';
  end if;
end;
$verification$;

commit;
