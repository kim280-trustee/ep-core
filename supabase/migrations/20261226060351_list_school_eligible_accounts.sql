-- Allow school managers to find authenticated, unassigned same-tenant accounts
-- for manual class enrollment without widening direct users-table RLS access.
begin;

create or replace function public.list_learning_school_eligible_accounts(
  p_organization_id uuid
)
returns table (
  id uuid,
  name text,
  email text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_tenant_id uuid;
begin
  if not public.learning_can_manage_academic_records(p_organization_id) then
    raise exception 'You do not have permission to manage accounts for this school';
  end if;

  select o.tenant_id into v_tenant_id
  from public.organizations o
  where o.id = p_organization_id
    and o.status = 'active';

  if v_tenant_id is null then
    raise exception 'School not found or inactive';
  end if;

  return query
  select u.id, coalesce(u.name, 'Unnamed user'), coalesce(u.email, '')
  from public.users u
  where u.tenant_id = v_tenant_id
    and u.auth_user_id is not null
    and (
      not exists (
        select 1
        from public.organization_memberships om
        where om.tenant_id = v_tenant_id
          and om.user_id = u.id
          and om.status = 'active'
      )
      or exists (
        select 1
        from public.organization_memberships om
        where om.tenant_id = v_tenant_id
          and om.organization_id = p_organization_id
          and om.user_id = u.id
          and om.status = 'active'
      )
    )
  order by coalesce(u.name, 'Unnamed user'), coalesce(u.email, '');
end;
$function$;

revoke all on function public.list_learning_school_eligible_accounts(uuid) from public, anon;
grant execute on function public.list_learning_school_eligible_accounts(uuid) to authenticated;

commit;
