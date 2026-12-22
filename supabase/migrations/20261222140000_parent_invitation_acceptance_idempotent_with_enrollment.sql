-- Make invitation acceptance safe to retry while preserving the active-school
-- and active-student-enrolment checks introduced by the hardened acceptance flow.
create or replace function public.accept_learning_parent_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid;
  v_parent_user_id uuid;
  v_invite public.learning_parent_invitations%rowtype;
  v_tenant_id uuid;
  v_name text;
begin
  v_auth_user_id := (select auth.uid());
  if v_auth_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select *
  into v_invite
  from public.learning_parent_invitations
  where id = p_invitation_id
  for update;

  if not found then
    raise exception 'Parent invitation not found';
  end if;

  if v_invite.status = 'accepted' then
    if not exists (
      select 1
      from auth.users au
      where au.id = v_auth_user_id
        and lower(au.email) = lower(v_invite.parent_email)
    ) then
      raise exception 'The signed-in email does not match this invitation';
    end if;

    if v_invite.accepted_by is not null then
      -- A repeated acceptance is successful only for the same authenticated
      -- parent and while the linked student remains actively enrolled.
      perform 1
      from public.users u
      join public.learning_parent_student_links l
        on l.parent_user_id = u.id
       and l.organization_id = v_invite.organization_id
       and l.student_user_id = v_invite.student_user_id
       and l.status = 'active'
      join public.organizations o
        on o.id = l.organization_id
       and o.status = 'active'
      join public.learning_class_memberships cm
        on cm.organization_id = o.id
       and cm.tenant_id = o.tenant_id
       and cm.user_id = v_invite.student_user_id
       and cm.membership_type = 'student'
       and cm.status = 'active'
      join public.users s
        on s.id = cm.user_id
       and s.tenant_id = cm.tenant_id
      where u.id = v_invite.accepted_by
        and u.auth_user_id = v_auth_user_id
        and lower(u.email) = lower(v_invite.parent_email)
      for share of o, cm;

      if found then
        return v_invite.accepted_by;
      end if;
    end if;

    raise exception 'This parent invitation is no longer active';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'This parent invitation is no longer active';
  end if;

  if v_invite.expires_at < now() then
    update public.learning_parent_invitations
    set status = 'expired',
        updated_at = now()
    where id = p_invitation_id;
    return null;
  end if;

  -- Revalidate the active school and student enrolment at acceptance time.
  perform 1
  from public.organizations o
  join public.learning_class_memberships cm
    on cm.organization_id = o.id
   and cm.tenant_id = o.tenant_id
   and cm.user_id = v_invite.student_user_id
   and cm.membership_type = 'student'
   and cm.status = 'active'
  join public.users s
    on s.id = cm.user_id
   and s.tenant_id = cm.tenant_id
  where o.id = v_invite.organization_id
    and o.status = 'active'
  for share of o, cm;

  if not found then
    raise exception 'The school or student enrollment is no longer active';
  end if;

  if not exists (
    select 1
    from auth.users au
    where au.id = v_auth_user_id
      and lower(au.email) = lower(v_invite.parent_email)
  ) then
    raise exception 'The signed-in email does not match this invitation';
  end if;

  select id, tenant_id
  into v_parent_user_id, v_tenant_id
  from public.users
  where auth_user_id = v_auth_user_id
  limit 1;

  if v_parent_user_id is null then
    select coalesce(
      nullif((select raw_user_meta_data->>'name' from auth.users where id = v_auth_user_id), ''),
      split_part(v_invite.parent_email, '@', 1)
    )
    into v_name;

    insert into public.users(tenant_id, name, email, auth_user_id)
    select o.tenant_id, v_name, v_invite.parent_email, v_auth_user_id
    from public.organizations o
    where o.id = v_invite.organization_id
      and o.status = 'active'
    returning id, tenant_id into v_parent_user_id, v_tenant_id;

    if v_parent_user_id is null then
      raise exception 'The invited school is no longer active';
    end if;
  else
    if lower((select email from public.users where id = v_parent_user_id)) <> lower(v_invite.parent_email) then
      raise exception 'The existing E&P profile email does not match this invitation';
    end if;

    if v_tenant_id is distinct from (
      select o.tenant_id
      from public.organizations o
      where o.id = v_invite.organization_id
        and o.status = 'active'
    ) then
      raise exception 'This account belongs to a different tenant or the school is inactive';
    end if;
  end if;

  insert into public.learning_parent_student_links(
    organization_id,
    parent_user_id,
    student_user_id,
    relationship,
    status,
    created_by,
    updated_at
  )
  values (
    v_invite.organization_id,
    v_parent_user_id,
    v_invite.student_user_id,
    v_invite.relationship,
    'active',
    v_parent_user_id,
    now()
  )
  on conflict (organization_id, parent_user_id, student_user_id)
  do update set
    relationship = excluded.relationship,
    status = 'active',
    updated_at = now();

  update public.learning_parent_invitations
  set status = 'accepted',
      accepted_by = v_parent_user_id,
      accepted_at = now(),
      updated_at = now()
  where id = p_invitation_id;

  return v_parent_user_id;
end;
$function$;

revoke all on function public.accept_learning_parent_invitation(uuid) from public, anon;
grant execute on function public.accept_learning_parent_invitation(uuid) to authenticated;
