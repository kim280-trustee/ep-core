-- Platform-owned curriculum catalogue import.
-- Admin membership is provisioned out-of-band by a trusted database operator.
create table if not exists public.learning_platform_curriculum_admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.learning_platform_curriculum_admins enable row level security;
revoke all on public.learning_platform_curriculum_admins from anon, authenticated;

create or replace function public.is_learning_platform_curriculum_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.learning_platform_curriculum_admins a
    where a.auth_user_id = (select auth.uid())
  );
$function$;

revoke all on function public.is_learning_platform_curriculum_admin() from public, anon;
grant execute on function public.is_learning_platform_curriculum_admin() to authenticated;

create or replace function public.import_global_learning_pack_chunk(
  p_curriculum_id uuid,
  p_subject_id uuid,
  p_lessons jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_actor_id uuid;
  v_lesson jsonb;
  v_question jsonb;
  v_item_id uuid;
  v_version_id uuid;
  v_question_id uuid;
  v_question_version_id uuid;
  v_objective_id uuid;
  v_objective_code text;
  v_content_code text;
  v_question_code text;
  v_lesson_grade_id uuid;
  v_question_grade_id uuid;
  v_lesson_count integer := 0;
  v_question_count integer := 0;
  v_question_count_for_grade integer;
  v_body jsonb;
begin
  if v_auth_user_id is null then
    raise exception 'Authentication is required';
  end if;
  if not exists (
    select 1 from public.learning_platform_curriculum_admins a
    where a.auth_user_id = v_auth_user_id
  ) then
    raise exception 'Platform curriculum administrator permission is required';
  end if;

  select u.id into v_actor_id
  from public.users u
  where u.auth_user_id = v_auth_user_id;

  if v_actor_id is null then
    raise exception 'The platform administrator is not linked to a Learning user profile';
  end if;
  if p_curriculum_id is null or p_subject_id is null
     or not exists (
       select 1
       from public.learning_curriculum_subjects cs
       where cs.curriculum_id = p_curriculum_id
         and cs.subject_id = p_subject_id
         and cs.status = 'active'
     ) then
    raise exception 'Select an active subject in the selected curriculum';
  end if;
  if jsonb_typeof(p_lessons) is distinct from 'array'
     or (case when jsonb_typeof(p_lessons) = 'array' then jsonb_array_length(p_lessons) < 1 or jsonb_array_length(p_lessons) > 40 else true end) then
    raise exception 'A pack chunk must contain between 1 and 40 lessons';
  end if;

  for v_lesson in select value from jsonb_array_elements(p_lessons)
  loop
    v_objective_id := nullif(v_lesson->>'objectiveId','')::uuid;
    v_objective_code := upper(btrim(coalesce(v_lesson->>'objectiveCode','')));
    v_lesson_grade_id := nullif(v_lesson->>'gradeLevelId','')::uuid;
    v_content_code := 'EP-' || regexp_replace(v_objective_code, '[^A-Z0-9]+', '-', 'g') || '-LESSON';

    if v_objective_id is null or v_objective_code = '' or v_lesson_grade_id is null
       or nullif(btrim(v_lesson->>'title'),'') is null
       or nullif(btrim(v_lesson->>'learningOutcome'),'') is null
       or nullif(btrim(v_lesson->>'activity'),'') is null
       or jsonb_typeof(v_lesson->'questions') is distinct from 'array'
       or (case when jsonb_typeof(v_lesson->'questions') = 'array' then jsonb_array_length(v_lesson->'questions') < 3 else true end) then
      raise exception 'Every lesson requires an objective, grade, title, outcome, activity and at least three questions';
    end if;

    if not exists (
      select 1
      from public.learning_objectives o
      join public.learning_topics t on t.id = o.topic_id
      join public.learning_skills s on s.id = t.skill_id
      join public.learning_objective_alignments a on a.objective_id = o.id
      join public.learning_grade_levels g on g.id = a.grade_level_id
      where o.id = v_objective_id
        and upper(o.code) = v_objective_code
        and s.subject_id = p_subject_id
        and a.curriculum_id = p_curriculum_id
        and a.grade_level_id = v_lesson_grade_id
        and g.curriculum_id = p_curriculum_id
        and o.status = 'active'
    ) then
      raise exception 'Objective % is not active and aligned to the selected subject, curriculum and lesson grade', v_objective_code;
    end if;

    perform pg_advisory_xact_lock(hashtextextended(v_content_code, 0));
    if exists (
      select 1 from public.learning_content_items ci
      where ci.organization_id is null and ci.code = v_content_code
    ) then
      raise exception 'Global lesson code % already exists; no records were imported', v_content_code;
    end if;
    if exists (
      select 1 from public.learning_content_items ci
      where ci.organization_id is null
        and ci.metadata->>'objective_code' = v_objective_code
    ) then
      raise exception 'A global lesson for objective % already exists; no records were imported', v_objective_code;
    end if;

    v_body := jsonb_build_object(
      'sections',
      jsonb_build_array(
        jsonb_build_object('type','text','title','Learning outcome','body',v_lesson->>'learningOutcome'),
        jsonb_build_object('type','text','title','Teaching activity','body',v_lesson->>'activity')
      ) ||
      case when nullif(btrim(v_lesson->>'teacherGuidance'),'') is not null
        then jsonb_build_array(jsonb_build_object('type','teacher_only','audience','teacher','title','Safety and teaching guidance','body',v_lesson->>'teacherGuidance'))
        else '[]'::jsonb end ||
      jsonb_build_array(jsonb_build_object(
        'type','text','title','Practice questions',
        'body',(select string_agg(q.ordinality::text || '. ' || (q.value->>'prompt'), E'\n' order by q.ordinality)
               from jsonb_array_elements(v_lesson->'questions') with ordinality q(value,ordinality))
      )),
      'source',jsonb_build_object('type','central_teacher_pack','objective_code',v_objective_code)
    );

    insert into public.learning_content_items (
      organization_id,code,title,content_type,language_code,status,created_by,metadata
    ) values (
      null,v_content_code,btrim(v_lesson->>'title'),'lesson','en','draft',v_actor_id,
      jsonb_build_object('source','central_teacher_pack','objective_code',v_objective_code,
        'curriculum_id',p_curriculum_id,'subject_id',p_subject_id)
    ) returning id into v_item_id;

    insert into public.learning_content_versions (
      content_item_id,version_no,body,change_summary,status,created_by
    ) values (
      v_item_id,1,v_body,'Imported into the central curriculum catalogue for academic review.','draft',v_actor_id
    ) returning id into v_version_id;

    insert into public.learning_content_objectives(content_item_id,objective_id,sequence_no)
    values (v_item_id,v_objective_id,1);

    for v_question in select value from jsonb_array_elements(v_lesson->'questions')
    loop
      v_question_code := upper(regexp_replace(btrim(coalesce(v_question->>'code','')), '[^A-Z0-9]+', '-', 'g'));
      v_question_grade_id := coalesce(nullif(v_question->>'gradeLevelId','')::uuid,v_lesson_grade_id);

      if v_question_code = '' or nullif(btrim(v_question->>'prompt'),'') is null
         or nullif(btrim(v_question->>'expectedAnswer'),'') is null then
        raise exception 'Every question requires a unique code, prompt and protected answer key';
      end if;
      if not exists (
        select 1
        from public.learning_objective_alignments a
        join public.learning_grade_levels g on g.id = a.grade_level_id
        where a.objective_id = v_objective_id
          and a.curriculum_id = p_curriculum_id
          and a.grade_level_id = v_question_grade_id
          and g.curriculum_id = p_curriculum_id
      ) then
        raise exception 'Question % is not aligned to the lesson objective and its curriculum grade',v_question_code;
      end if;
      perform pg_advisory_xact_lock(hashtextextended(v_question_code, 0));
      if exists (
        select 1 from public.learning_questions q
        where q.organization_id is null and q.code = v_question_code
      ) then
        raise exception 'Global question code % already exists; no records were imported',v_question_code;
      end if;

      insert into public.learning_questions (
        organization_id,code,question_type,language_code,status,created_by
      ) values (null,v_question_code,'short_answer','en','draft',v_actor_id)
      returning id into v_question_id;

      insert into public.learning_question_versions (
        question_id,version_no,curriculum_id,grade_level_id,subject_id,prompt,configuration,created_by
      ) values (
        v_question_id,1,p_curriculum_id,v_question_grade_id,p_subject_id,
        jsonb_build_object('text',btrim(v_question->>'prompt')),
        jsonb_build_object('response_mode','manual_review'),v_actor_id
      ) returning id into v_question_version_id;

      insert into public.learning_question_evaluation_keys (
        question_version_id,evaluation_key,scoring_rules
      ) values (
        v_question_version_id,
        jsonb_build_object('expected_answer',v_question->>'expectedAnswer'),
        jsonb_build_object('method','manual_review')
      );

      insert into public.learning_question_objectives(question_version_id,objective_id,weight)
      values (v_question_version_id,v_objective_id,1);

      v_question_count := v_question_count + 1;
    end loop;

    for v_question_grade_id in
      select distinct coalesce(nullif(q.value->>'gradeLevelId','')::uuid,v_lesson_grade_id)
      from jsonb_array_elements(v_lesson->'questions') q(value)
    loop
      select count(*) into v_question_count_for_grade
      from jsonb_array_elements(v_lesson->'questions') q(value)
      where coalesce(nullif(q.value->>'gradeLevelId','')::uuid,v_lesson_grade_id) = v_question_grade_id;
      if v_question_count_for_grade <> 3 then
        raise exception 'Each grade-level objective question set must contain exactly three questions';
      end if;
    end loop;

    v_lesson_count := v_lesson_count + 1;
  end loop;

  return jsonb_build_object('lessons',v_lesson_count,'questions',v_question_count,'status','draft');
end;
$function$;

revoke all on function public.import_global_learning_pack_chunk(uuid,uuid,jsonb) from public, anon;
grant execute on function public.import_global_learning_pack_chunk(uuid,uuid,jsonb) to authenticated;


create or replace function public.transition_global_learning_content_status(
  p_content_item_id uuid,
  p_status text
)
returns public.learning_content_items
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_item public.learning_content_items%rowtype;
  v_version public.learning_content_versions%rowtype;
  v_sections jsonb;
  v_now timestamptz := now();
begin
  if (select auth.uid()) is null
     or not exists (
       select 1 from public.learning_platform_curriculum_admins a
       where a.auth_user_id = (select auth.uid())
     ) then
    raise exception 'Platform curriculum administrator permission is required';
  end if;
  select u.id into v_actor_id from public.users u
  where u.auth_user_id = (select auth.uid());
  if v_actor_id is null then raise exception 'Learning user profile was not found'; end if;

  select * into v_item from public.learning_content_items
  where id = p_content_item_id and organization_id is null
  for update;
  if not found then raise exception 'Global curriculum content was not found'; end if;
  if p_status is null or p_status not in ('draft','review','published','retired') then
    raise exception 'Unsupported content status';
  end if;
  if v_item.status = p_status then return v_item; end if;
  if not (
    (v_item.status = 'draft' and p_status = 'review')
    or (v_item.status = 'review' and p_status in ('draft','published'))
    or (v_item.status = 'published' and p_status = 'retired')
  ) then
    raise exception 'Invalid global content status transition: % -> %',v_item.status,p_status;
  end if;

  select * into v_version from public.learning_content_versions
  where content_item_id = v_item.id
  order by version_no desc limit 1 for update;
  if not found then raise exception 'Content needs a version before status can change'; end if;

  if p_status in ('review','published') then
    if not exists (select 1 from public.learning_content_objectives co where co.content_item_id=v_item.id) then
      raise exception 'Content needs at least one learning objective before review or publication';
    end if;
    v_sections := v_version.body->'sections';
    if jsonb_typeof(v_sections) is distinct from 'array'
       or not exists (
         select 1 from jsonb_array_elements(
           case when jsonb_typeof(v_sections)='array' then v_sections else '[]'::jsonb end
         ) s
         where jsonb_typeof(s)='object' and nullif(btrim(s->>'body'),'') is not null
       ) then
      raise exception 'The latest content version cannot be empty';
    end if;
  end if;

  if p_status='review' then
    if v_version.status<>'draft' then raise exception 'Only a draft version can be submitted for review'; end if;
    update public.learning_content_versions set status='review',reviewed_by=null,reviewed_at=null,published_at=null,updated_at=v_now where id=v_version.id;
    update public.learning_content_items set status='review',reviewed_by=null,reviewed_at=null,updated_by=v_actor_id,updated_at=v_now where id=v_item.id;
  elsif p_status='draft' then
    if v_version.status<>'review' then raise exception 'Only content in review can return to draft'; end if;
    update public.learning_content_versions set status='draft',reviewed_by=null,reviewed_at=null,published_at=null,updated_at=v_now where id=v_version.id;
    update public.learning_content_items set status='draft',reviewed_by=null,reviewed_at=null,updated_by=v_actor_id,updated_at=v_now where id=v_item.id;
  elsif p_status='published' then
    if v_item.status<>'review' or v_version.status<>'review' then
      raise exception 'Content and its latest version must both be in review before publication';
    end if;
    update public.learning_content_versions set status='published',reviewed_by=v_actor_id,reviewed_at=v_now,published_at=v_now,updated_at=v_now where id=v_version.id;
    update public.learning_content_items set status='published',reviewed_by=v_actor_id,reviewed_at=v_now,updated_by=v_actor_id,updated_at=v_now where id=v_item.id;
  elsif p_status='retired' then
    if v_version.status<>'published' then raise exception 'The latest published version was not found'; end if;
    update public.learning_content_versions set status='retired',updated_at=v_now where id=v_version.id;
    update public.learning_content_items set status='retired',updated_by=v_actor_id,updated_at=v_now where id=v_item.id;
  end if;

  select * into v_item from public.learning_content_items where id=p_content_item_id;
  return v_item;
end;
$function$;

create or replace function public.transition_global_learning_question_status(
  p_question_id uuid,
  p_status text
)
returns public.learning_questions
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_question public.learning_questions%rowtype;
  v_version public.learning_question_versions%rowtype;
  v_now timestamptz := now();
begin
  if (select auth.uid()) is null
     or not exists (
       select 1 from public.learning_platform_curriculum_admins a
       where a.auth_user_id = (select auth.uid())
     ) then
    raise exception 'Platform curriculum administrator permission is required';
  end if;
  select u.id into v_actor_id from public.users u
  where u.auth_user_id = (select auth.uid());
  if v_actor_id is null then raise exception 'Learning user profile was not found'; end if;

  select * into v_question from public.learning_questions
  where id=p_question_id and organization_id is null
  for update;
  if not found then raise exception 'Global curriculum question was not found'; end if;
  if p_status not in ('draft','review','published','retired') then
    raise exception 'Unsupported question status';
  end if;
  if v_question.status=p_status then return v_question; end if;
  if not (
    (v_question.status='draft' and p_status='review')
    or (v_question.status='review' and p_status in ('draft','published'))
    or (v_question.status='published' and p_status='retired')
  ) then
    raise exception 'Invalid global question status transition: % -> %',v_question.status,p_status;
  end if;

  select * into v_version from public.learning_question_versions
  where question_id=v_question.id
  order by version_no desc limit 1 for update;
  if not found then raise exception 'Question needs a version before status can change'; end if;

  if p_status in ('review','published') then
    if not exists (select 1 from public.learning_question_evaluation_keys k where k.question_version_id=v_version.id) then
      raise exception 'Question is missing its protected evaluation key';
    end if;
    if not exists (select 1 from public.learning_question_objectives qo where qo.question_version_id=v_version.id) then
      raise exception 'Question needs an objective mapping before review or publication';
    end if;
    if nullif(btrim(v_version.prompt->>'text'),'') is null then
      raise exception 'Question prompt cannot be empty';
    end if;
  end if;

  if p_status='review' then
    if v_version.published_at is not null then raise exception 'Published question versions are immutable'; end if;
    update public.learning_questions set status='review',reviewed_by=null,reviewed_at=null,updated_by=v_actor_id,updated_at=v_now where id=v_question.id;
  elsif p_status='draft' then
    update public.learning_questions set status='draft',reviewed_by=null,reviewed_at=null,updated_by=v_actor_id,updated_at=v_now where id=v_question.id;
  elsif p_status='published' then
    if v_question.status<>'review' then raise exception 'Question must be in review before publication'; end if;
    update public.learning_question_versions set reviewed_by=v_actor_id,reviewed_at=v_now,published_at=v_now,updated_at=v_now where id=v_version.id;
    update public.learning_questions set status='published',reviewed_by=v_actor_id,reviewed_at=v_now,updated_by=v_actor_id,updated_at=v_now where id=v_question.id;
  elsif p_status='retired' then
    if v_version.published_at is null then raise exception 'The published question version was not found'; end if;
    update public.learning_question_versions set published_at=null,updated_at=v_now where id=v_version.id;
    update public.learning_questions set status='retired',updated_by=v_actor_id,updated_at=v_now where id=v_question.id;
  end if;

  select * into v_question from public.learning_questions where id=p_question_id;
  return v_question;
end;
$function$;

revoke all on function public.transition_global_learning_content_status(uuid,text) from public,anon;
revoke all on function public.transition_global_learning_question_status(uuid,text) from public,anon;
grant execute on function public.transition_global_learning_content_status(uuid,text) to authenticated;
grant execute on function public.transition_global_learning_question_status(uuid,text) to authenticated;


-- Central curriculum administrators may review unpublished global records.
-- Evaluation keys deliberately remain unreadable through direct table access.
drop policy if exists learning_platform_admin_read_global_content on public.learning_content_items;
create policy learning_platform_admin_read_global_content
on public.learning_content_items for select to authenticated
using (organization_id is null and public.is_learning_platform_curriculum_admin());

drop policy if exists learning_platform_admin_read_global_content_versions on public.learning_content_versions;
create policy learning_platform_admin_read_global_content_versions
on public.learning_content_versions for select to authenticated
using (exists (
  select 1 from public.learning_content_items ci
  where ci.id = learning_content_versions.content_item_id
    and ci.organization_id is null
    and public.is_learning_platform_curriculum_admin()
));

drop policy if exists learning_platform_admin_read_global_content_objectives on public.learning_content_objectives;
create policy learning_platform_admin_read_global_content_objectives
on public.learning_content_objectives for select to authenticated
using (exists (
  select 1 from public.learning_content_items ci
  where ci.id = learning_content_objectives.content_item_id
    and ci.organization_id is null
    and public.is_learning_platform_curriculum_admin()
));

drop policy if exists learning_platform_admin_read_global_questions on public.learning_questions;
create policy learning_platform_admin_read_global_questions
on public.learning_questions for select to authenticated
using (organization_id is null and public.is_learning_platform_curriculum_admin());

drop policy if exists learning_platform_admin_read_global_question_versions on public.learning_question_versions;
create policy learning_platform_admin_read_global_question_versions
on public.learning_question_versions for select to authenticated
using (exists (
  select 1 from public.learning_questions q
  where q.id = learning_question_versions.question_id
    and q.organization_id is null
    and public.is_learning_platform_curriculum_admin()
));

drop policy if exists learning_platform_admin_read_global_question_objectives on public.learning_question_objectives;
create policy learning_platform_admin_read_global_question_objectives
on public.learning_question_objectives for select to authenticated
using (exists (
  select 1
  from public.learning_question_versions qv
  join public.learning_questions q on q.id = qv.question_id
  where qv.id = learning_question_objectives.question_version_id
    and q.organization_id is null
    and public.is_learning_platform_curriculum_admin()
));
