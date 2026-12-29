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
      and exists (
        select 1
        from public.get_current_user_permissions() permission
        where permission.permission_code = 'learning.academic.manage'
      )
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

commit;
