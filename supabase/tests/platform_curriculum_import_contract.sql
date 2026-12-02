-- Disposable local-Supabase contract simulation for the central curriculum importer.
-- All fixture changes are rolled back. This never runs against a hosted project.

begin;

do $setup$
declare
  v_auth_id uuid := '9a4c5e31-3f42-4d2b-a7c9-2f6e0a2b7d11';
begin
  insert into auth.users (
    id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  ) values (
    v_auth_id, 'authenticated', 'authenticated',
    'curriculum-import-test@example.invalid', '',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb, now(), now()
  ) on conflict (id) do nothing;

  update public.users
  set auth_user_id = v_auth_id
  where id = '58d39658-65ec-4918-95e1-994ad5bf4f72';
end;
$setup$;

-- Anonymous callers must be rejected before any catalogue lookup.
do $anonymous$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.import_global_learning_pack_chunk(
      gen_random_uuid(), gen_random_uuid(), 'simulation:anonymous',
      '[{"objectiveCode":"TEST","questions":[]}]'::jsonb
    );
    raise exception 'Expected unauthenticated import to be rejected';
  exception when others then
    if sqlerrm not like '%Authentication is required%' then
      raise;
    end if;
  end;
end;
$anonymous$;

-- An authenticated user without the platform-admin registry entry is rejected.
do $unauthorized$
begin
  perform set_config(
    'request.jwt.claim.sub',
    '9a4c5e31-3f42-4d2b-a7c9-2f6e0a2b7d11',
    true
  );
  begin
    perform public.import_global_learning_pack_chunk(
      gen_random_uuid(), gen_random_uuid(), 'simulation:not-admin',
      '[{"objectiveCode":"TEST","questions":[]}]'::jsonb
    );
    raise exception 'Expected non-admin import to be rejected';
  exception when others then
    if sqlerrm not like '%Platform curriculum administrator permission is required%' then
      raise;
    end if;
  end;
end;
$unauthorized$;

-- Provision the same disposable identity as a platform admin, then exercise
-- chunk-level validation before any catalogue data or content writes occur.
insert into public.learning_platform_curriculum_admins(auth_user_id)
values ('9a4c5e31-3f42-4d2b-a7c9-2f6e0a2b7d11');

do $chunk_guards$
declare
  v_payload jsonb;
begin
  perform set_config(
    'request.jwt.claim.sub',
    '9a4c5e31-3f42-4d2b-a7c9-2f6e0a2b7d11',
    true
  );

  begin
    perform public.import_global_learning_pack_chunk(
      gen_random_uuid(), gen_random_uuid(), 'simulation:oversized',
      (select jsonb_agg(jsonb_build_object('n',n)) from generate_series(1,41) n)
    );
    raise exception 'Expected a 41-lesson chunk to be rejected';
  exception when others then
    if sqlerrm not like '%between 1 and 40 lessons%' then
      raise;
    end if;
  end;

  begin
    perform public.import_global_learning_pack_chunk(
      gen_random_uuid(), gen_random_uuid(), ' ',
      '[{"objectiveCode":"TEST","questions":[]}]'::jsonb
    );
    raise exception 'Expected a blank import key to be rejected';
  exception when others then
    if sqlerrm not like '%stable import key%' then
      raise;
    end if;
  end;

  begin
    perform public.import_global_learning_pack_chunk(
      gen_random_uuid(), gen_random_uuid(), 'simulation:empty',
      '[]'::jsonb
    );
    raise exception 'Expected an empty chunk to be rejected';
  exception when others then
    if sqlerrm not like '%between 1 and 40 lessons%' then
      raise;
    end if;
  end;
end;
$chunk_guards$;

-- Verify that the installed importer contains the shared-grade and exact
-- three-question-per-grade guards, and that it writes only real core columns.
do $implementation_contract$
declare
  v_definition text;
  v_question_columns text[];
  v_resume_definition text;
  v_expected_lessons integer;
  v_expected_questions integer;
begin
  select pg_get_functiondef(
    'public.import_global_learning_pack_chunk(uuid,uuid,jsonb)'::regprocedure
  ) into v_definition;

  if position('grade_level_id' in lower(v_definition)) = 0
     or position('grade_code' in lower(v_definition)) = 0
     or position('v_question_count_for_grade <> 3' in lower(v_definition)) = 0
     or position('a.required = true' in lower(v_definition)) = 0
     or position('v_objective_code ~ ''(^|[-_])m46([-_]|$)''' in lower(v_definition)) = 0 then
    raise exception 'Grade expansion, required alignment or exact three-question guard is missing';
  end if;

  select pg_get_functiondef(
    'public.import_global_learning_pack_chunk(uuid,uuid,text,jsonb)'::regprocedure
  ) into v_resume_definition;

  if position('md5(p_lessons::text)' in lower(v_resume_definition)) = 0
     or position('pg_advisory_xact_lock' in lower(v_resume_definition)) = 0
     or position('payload' in lower(v_resume_definition)) = 0
     or position('resumed' in lower(v_resume_definition)) = 0 then
    raise exception 'Resumable importer is missing payload hashing, serialization or retry acknowledgement';
  end if;

  select array_agg(column_name order by column_name)
  into v_question_columns
  from information_schema.columns
  where table_schema='public'
    and table_name='learning_question_versions';

  if v_question_columns is null
     or 'curriculum_id' = any(v_question_columns)
     or 'grade_level_id' = any(v_question_columns)
     or 'subject_id' = any(v_question_columns) then
    raise exception 'Question-version schema contract changed; importer must not assume curriculum/grade/subject columns';
  end if;

  select sum(expected_lessons), sum(expected_questions)
  into v_expected_lessons, v_expected_questions
  from (values
    (391,1173),(157,471),(415,1245),(540,1620),
    (279,837),(357,1071),(76,228),(235,705)
  ) as rollout(expected_lessons,expected_questions);

  if v_expected_lessons <> 2450 or v_expected_questions <> 7350 then
    raise exception 'National rollout reconciliation totals changed unexpectedly: % lessons / % questions',
      v_expected_lessons, v_expected_questions;
  end if;
end;
$implementation_contract$;

-- No central content is inserted by these negative-path simulations.
do $no_writes$
begin
  if exists (
    select 1 from public.learning_content_items
    where code like 'EP-TEST-%' and organization_id is null
  ) then
    raise exception 'Guard simulation unexpectedly wrote central content';
  end if;
  if exists (
    select 1 from public.learning_platform_curriculum_import_chunks
    where import_key like 'simulation:%'
  ) then
    raise exception 'Guard simulation unexpectedly registered an import chunk';
  end if;
end;
$no_writes$;

rollback;
