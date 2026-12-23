begin;

-- Raise the per-student Student AI Coach rolling 24-hour allowance from 5 to 8.
-- Keep quota enforcement server-side and retain the per-student concurrency lock.
create or replace function public.reserve_learning_student_ai_coach(
  p_organization_id uuid,
  p_model text
)
returns table (
  allowed boolean,
  used_last_24_hours integer,
  daily_limit integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid;
  v_user_id uuid;
  v_tenant_id uuid;
  v_count integer := 0;
  v_oldest timestamptz;
  v_limit constant integer := 8;
  v_model text;
begin
  v_auth_user_id := (select auth.uid());
  if v_auth_user_id is null then
    raise exception 'Authentication required';
  end if;

  select u.id, u.tenant_id
    into v_user_id, v_tenant_id
  from public.users u
  join public.organizations o
    on o.tenant_id = u.tenant_id
   and o.id = p_organization_id
  where u.auth_user_id = v_auth_user_id
  limit 1;

  if v_user_id is null or v_tenant_id is null then
    raise exception 'Authenticated user profile not found';
  end if;

  if not exists (
    select 1
    from public.learning_class_memberships cm
    join public.organizations o on o.id = cm.organization_id
    where cm.organization_id = p_organization_id
      and cm.user_id = v_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
      and o.tenant_id = v_tenant_id
  ) then
    raise exception 'An active student enrollment in this organization is required';
  end if;

  v_model := left(trim(coalesce(p_model, 'unknown')), 100);
  if v_model = '' then
    v_model := 'unknown';
  end if;

  -- Prevent parallel requests from exceeding the per-student quota.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 1));

  select count(*)::integer, min(u.created_at)
    into v_count, v_oldest
  from public.learning_student_ai_coach_usage u
  where u.user_id = v_user_id
    and u.created_at >= now() - interval '24 hours';

  if v_count >= v_limit then
    return query select false, v_count, v_limit, coalesce(v_oldest + interval '24 hours', now());
    return;
  end if;

  insert into public.learning_student_ai_coach_usage (
    tenant_id, organization_id, user_id, model
  ) values (
    v_tenant_id, p_organization_id, v_user_id, v_model
  );

  v_count := v_count + 1;
  return query select true, v_count, v_limit, coalesce(v_oldest, now()) + interval '24 hours';
end;
$function$;

commit;
