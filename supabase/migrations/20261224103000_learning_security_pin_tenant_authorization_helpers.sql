-- Pin tenant and organization authorization helpers to an empty search_path.
-- All referenced objects are schema-qualified in both function definitions.
-- This prevents objects in the exposed public schema from shadowing helpers.
begin;

alter function public.get_current_user_tenant_id()
  set search_path = '';

alter function public.is_organization_member(uuid)
  set search_path = '';

commit;
