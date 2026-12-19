begin;

create or replace function public.list_learning_intervention_cases_for_classes(
  p_organization_id uuid,
  p_class_group_ids uuid[],
  p_status text default null,
  p_limit integer default 500,
  p_offset integer default 0
)
returns table (
  id uuid,
  organization_id uuid,
  class_group_id uuid,
  class_name text,
  class_code text,
  student_user_id uuid,
  student_name text,
  category text,
  priority text,
  status text,
  title text,
  notes text,
  evidence_reference text,
  review_date date,
  outcome text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz,
  updated_at timestamptz,
  resolved_at timestamptz
)
language plpgsql
security definer
set search_path = ''
stable
as $function$
declare
  v_user_id uuid;
begin
  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_user_id is null then
    raise exception 'Authenticated user profile not found';
  end if;

  if p_organization_id is null then
    raise exception 'An organization is required';
  end if;
  if coalesce(cardinality(p_class_group_ids), 0) = 0 then
    return;
  end if;
  if p_status is not null and p_status not in ('open', 'in_progress', 'resolved') then
    raise exception 'Invalid intervention status filter';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'Page size must be between 1 and 500';
  end if;
  if p_offset is null or p_offset < 0 then
    raise exception 'Page offset cannot be negative';
  end if;

  return query
  select c.id, c.organization_id, c.class_group_id, cg.name, cg.code,
         c.student_user_id, coalesce(student.name, 'Student'),
         c.category, c.priority, c.status, c.title, c.notes,
         c.evidence_reference, c.review_date, c.outcome, c.created_by,
         coalesce(creator.name, 'Teacher'), c.created_at, c.updated_at, c.resolved_at
  from public.learning_intervention_cases c
  join public.learning_class_groups cg
    on cg.id = c.class_group_id
   and cg.organization_id = c.organization_id
  join public.organizations o
    on o.id = c.organization_id
   and o.status = 'active'
  left join public.users student on student.id = c.student_user_id
  left join public.users creator on creator.id = c.created_by
  where c.organization_id = p_organization_id
    and c.class_group_id = any(p_class_group_ids)
    and (p_status is null or c.status = p_status)
    and (
      exists (
        select 1
        from public.organization_memberships om
        join public.roles r on r.id = om.role_id and r.tenant_id = om.tenant_id
        where om.user_id = v_user_id
          and om.organization_id = c.organization_id
          and om.status = 'active'
          and upper(trim(r.name)) in ('OWNER', 'MANAGER')
          and exists (
            select 1 from public.get_current_user_permissions() permission
            where permission.permission_code = 'learning.academic.manage'
          )
      )
      or exists (
        select 1
        from public.learning_class_memberships cm
        where cm.organization_id = c.organization_id
          and cm.class_group_id = c.class_group_id
          and cm.user_id = v_user_id
          and cm.membership_type = 'teacher'
          and cm.status = 'active'
      )
    )
  order by
    case c.status when 'open' then 0 when 'in_progress' then 1 else 2 end,
    c.review_date asc nulls last,
    c.updated_at desc,
    c.id
  limit p_limit
  offset p_offset;
end;
$function$;

revoke all on function public.list_learning_intervention_cases_for_classes(uuid, uuid[], text, integer, integer) from public, anon;
grant execute on function public.list_learning_intervention_cases_for_classes(uuid, uuid[], text, integer, integer) to authenticated;

commit;
