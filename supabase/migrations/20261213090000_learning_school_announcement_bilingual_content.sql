begin;

alter table public.learning_school_announcements
  add column if not exists title_th text,
  add column if not exists body_th text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_school_announcements'::regclass
      and conname = 'learning_school_announcements_title_th_length_check'
  ) then
    alter table public.learning_school_announcements
      add constraint learning_school_announcements_title_th_length_check
      check (title_th is null or length(trim(title_th)) between 1 and 120);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_school_announcements'::regclass
      and conname = 'learning_school_announcements_body_th_length_check'
  ) then
    alter table public.learning_school_announcements
      add constraint learning_school_announcements_body_th_length_check
      check (body_th is null or length(trim(body_th)) between 1 and 3000);
  end if;
end;
$$;

create or replace function public.create_learning_school_announcement_bilingual(
  p_organization_id uuid,
  p_class_group_id uuid,
  p_title_en text,
  p_body_en text,
  p_title_th text default null,
  p_body_th text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_tenant_id uuid;
  v_announcement_id uuid;
  v_title_th text := nullif(trim(coalesce(p_title_th, '')), '');
  v_body_th text := nullif(trim(coalesce(p_body_th, '')), '');
begin
  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_user_id is null then
    raise exception 'Authenticated user profile not found';
  end if;

  if length(trim(coalesce(p_title_en, ''))) not between 1 and 120 then
    raise exception 'English announcement title must contain 1 to 120 characters';
  end if;
  if length(trim(coalesce(p_body_en, ''))) not between 1 and 3000 then
    raise exception 'English announcement body must contain 1 to 3000 characters';
  end if;
  if (v_title_th is null) <> (v_body_th is null) then
    raise exception 'Provide both Thai title and Thai announcement text, or leave both blank';
  end if;
  if v_title_th is not null and length(v_title_th) not between 1 and 120 then
    raise exception 'Thai announcement title must contain 1 to 120 characters';
  end if;
  if v_body_th is not null and length(v_body_th) not between 1 and 3000 then
    raise exception 'Thai announcement body must contain 1 to 3000 characters';
  end if;

  select o.tenant_id into v_tenant_id
  from public.organizations o
  where o.id = p_organization_id
    and o.status = 'active';

  if v_tenant_id is null then
    raise exception 'The selected school is not available';
  end if;

  if not exists (
    select 1
    from public.organization_memberships om
    join public.roles r on r.id = om.role_id and r.tenant_id = om.tenant_id
    where om.user_id = v_user_id
      and om.organization_id = p_organization_id
      and om.status = 'active'
      and upper(trim(r.name)) in ('OWNER', 'MANAGER')
      and public.learning_can_manage_academic_records(p_organization_id)
  ) then
    raise exception 'Only an active school owner or manager can create school announcements';
  end if;

  if p_class_group_id is not null and not exists (
    select 1 from public.learning_class_groups cg
    where cg.id = p_class_group_id
      and cg.organization_id = p_organization_id
      and cg.status = 'active'
  ) then
    raise exception 'Choose an active class in the selected school';
  end if;

  insert into public.learning_school_announcements (
    tenant_id, organization_id, class_group_id, title, body, title_th, body_th, status, created_by
  ) values (
    v_tenant_id, p_organization_id, p_class_group_id,
    trim(p_title_en), trim(p_body_en), v_title_th, v_body_th, 'draft', v_user_id
  )
  returning id into v_announcement_id;

  return v_announcement_id;
end;
$function$;

create or replace function public.list_manageable_learning_school_announcements_bilingual(p_organization_id uuid)
returns table (
  id uuid,
  organization_id uuid,
  class_group_id uuid,
  class_group_name text,
  title text,
  body text,
  title_th text,
  body_th text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  published_at timestamptz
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

  if not exists (
    select 1 from public.organizations o
    where o.id = p_organization_id and o.status = 'active'
  ) then
    raise exception 'The selected school is not available';
  end if;

  if not exists (
    select 1
    from public.organization_memberships om
    join public.roles r on r.id = om.role_id and r.tenant_id = om.tenant_id
    where om.user_id = v_user_id
      and om.organization_id = p_organization_id
      and om.status = 'active'
      and upper(trim(r.name)) in ('OWNER', 'MANAGER')
      and public.learning_can_manage_academic_records(p_organization_id)
  ) then
    raise exception 'Only an active school owner or manager can manage school announcements';
  end if;

  return query
  select a.id, a.organization_id, a.class_group_id, cg.name,
         a.title, a.body, a.title_th, a.body_th, a.status,
         a.created_at, a.updated_at, a.published_at
  from public.learning_school_announcements a
  left join public.learning_class_groups cg
    on cg.id = a.class_group_id
   and cg.organization_id = a.organization_id
  where a.organization_id = p_organization_id
  order by a.created_at desc, a.id desc
  limit 200;
end;
$function$;

create or replace function public.list_learning_parent_school_announcements_bilingual(p_limit integer default 50)
returns table (
  id uuid,
  organization_id uuid,
  organization_name text,
  class_group_id uuid,
  class_group_name text,
  title text,
  body text,
  title_th text,
  body_th text,
  published_at timestamptz,
  created_at timestamptz,
  read_at timestamptz
)
language plpgsql
security definer
set search_path = ''
stable
as $function$
declare
  v_parent_user_id uuid;
begin
  select u.id into v_parent_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_parent_user_id is null then
    raise exception 'Authenticated parent profile not found';
  end if;

  return query
  select distinct a.id, a.organization_id, o.name, a.class_group_id, cg.name,
         a.title, a.body, a.title_th, a.body_th, a.published_at, a.created_at, r.read_at
  from public.learning_school_announcements a
  join public.organizations o
    on o.id = a.organization_id
   and o.status = 'active'
  left join public.learning_class_groups cg
    on cg.id = a.class_group_id
   and cg.organization_id = a.organization_id
  left join public.learning_school_announcement_reads r
    on r.announcement_id = a.id
   and r.user_id = v_parent_user_id
  where a.status = 'published'
    and exists (
      select 1
      from public.learning_parent_student_links l
      join public.learning_class_memberships cm
        on cm.organization_id = l.organization_id
       and cm.user_id = l.student_user_id
       and cm.membership_type = 'student'
       and cm.status = 'active'
      join public.learning_class_groups enrolled_class
        on enrolled_class.id = cm.class_group_id
       and enrolled_class.organization_id = cm.organization_id
       and enrolled_class.status = 'active'
      where l.parent_user_id = v_parent_user_id
        and l.organization_id = a.organization_id
        and l.status = 'active'
        and (a.class_group_id is null or a.class_group_id = cm.class_group_id)
    )
  order by a.published_at desc, a.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
end;
$function$;

revoke all on function public.create_learning_school_announcement_bilingual(uuid, uuid, text, text, text, text) from public, anon;
revoke all on function public.list_manageable_learning_school_announcements_bilingual(uuid) from public, anon;
revoke all on function public.list_learning_parent_school_announcements_bilingual(integer) from public, anon;
grant execute on function public.create_learning_school_announcement_bilingual(uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.list_manageable_learning_school_announcements_bilingual(uuid) to authenticated;
grant execute on function public.list_learning_parent_school_announcements_bilingual(integer) to authenticated;

commit;
