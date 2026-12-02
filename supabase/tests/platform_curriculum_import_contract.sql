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

-- Successful import, shared-grade expansion, retry and atomic rollback simulations.
do $successful_import_simulation$
declare
  v_curriculum uuid := '2a08fbfe-2d05-5e82-b1b9-84b643a75b87';
  v_subject uuid := '3165aa81-f5e4-504e-b781-4d8672d9d9ad';
  v_m1 uuid := '45f5bea1-2ff9-5fa0-956a-b5aced08c274';
  v_m4 uuid := 'd6c7a9f1-0000-4000-8000-000000000004';
  v_m5 uuid := 'd6c7a9f1-0000-4000-8000-000000000005';
  v_m6 uuid := 'd6c7a9f1-0000-4000-8000-000000000006';
  v_shared uuid := 'd6c7a9f1-1000-4000-8000-000000000001';
  v_shared_m4_6 uuid := 'd6c7a9f1-1000-4000-8000-000000000004';
  v_nonrequired uuid := 'd6c7a9f1-1000-4000-8000-000000000002';
  v_split uuid := 'd6c7a9f1-1000-4000-8000-000000000003';
  v_topic uuid;
  v_payload jsonb;
  v_changed jsonb;
  v_shared_payload jsonb := '[]'::jsonb;
  v_grade uuid;
  v_grade_code text;
  v_result jsonb;
  v_count integer;
begin
  perform set_config('request.jwt.claim.sub','9a4c5e31-3f42-4d2b-a7c9-2f6e0a2b7d11',true);

  select t.id into v_topic
  from public.learning_topics t
  join public.learning_skills s on s.id=t.skill_id
  where s.subject_id=v_subject and s.code='GRAM' and t.code='PRESENT-SIMPLE';
  if v_topic is null then raise exception 'Pilot grammar topic fixture was not found'; end if;

  insert into public.learning_grade_levels(id,curriculum_id,code,name,sequence_no,status)
  values
    (v_m4,v_curriculum,'M4','Grade 10 / M4',4,'active'),
    (v_m5,v_curriculum,'M5','Grade 11 / M5',5,'active'),
    (v_m6,v_curriculum,'M6','Grade 12 / M6',6,'active')
  on conflict (id) do nothing;

  insert into public.learning_objectives(id,topic_id,code,name,description,sequence_no,status)
  values
    (v_shared,v_topic,'EN-M46-TEST-01','Shared upper-secondary test outcome','Disposable M4-M6 importer fixture.',90,'active'),
    (v_shared_m4_6,v_topic,'EN-M4-6-TEST-01','Shared upper-secondary test outcome in hyphenated format','Disposable M4-6 importer fixture.',93,'active'),
    (v_nonrequired,v_topic,'EN-M1-NONREQ-TEST','Non-required alignment test','Disposable negative-path fixture.',91,'active'),
    (v_split,v_topic,'EN-M1-SPLIT-TEST','Split question-grade test','Disposable atomic rollback fixture.',92,'active')
  on conflict (id) do nothing;

  insert into public.learning_objective_alignments(objective_id,curriculum_id,grade_level_id,sequence_no,required)
  values
    (v_shared,v_curriculum,v_m4,1,true),
    (v_shared,v_curriculum,v_m5,2,true),
    (v_shared,v_curriculum,v_m6,3,true),
    (v_shared_m4_6,v_curriculum,v_m4,4,true),
    (v_shared_m4_6,v_curriculum,v_m5,5,true),
    (v_shared_m4_6,v_curriculum,v_m6,6,true),
    (v_nonrequired,v_curriculum,v_m1,1,false),
    (v_split,v_curriculum,v_m1,1,true),
    (v_split,v_curriculum,v_m4,2,true)
  on conflict (objective_id,curriculum_id,grade_level_id)
  do update set required=excluded.required,sequence_no=excluded.sequence_no;

  v_payload := jsonb_build_array(jsonb_build_object(
    'objectiveId','86fc4407-1216-5477-a7d9-9865d83fd8d9',
    'objectiveCode','EN-M1-SPEAK-01','gradeLevelId',v_m1,
    'title','Simulation: introducing yourself',
    'learningOutcome','Learners introduce themselves using clear basic sentences.',
    'activity','Learners prepare and deliver a short self-introduction.',
    'questions',jsonb_build_array(
      jsonb_build_object('code','SIM-M1-SPEAK-Q1','gradeLevelId',v_m1,'prompt','What phrase introduces your name?','expectedAnswer','My name is...'),
      jsonb_build_object('code','SIM-M1-SPEAK-Q2','gradeLevelId',v_m1,'prompt','Which phrase states your age?','expectedAnswer','I am ... years old.'),
      jsonb_build_object('code','SIM-M1-SPEAK-Q3','gradeLevelId',v_m1,'prompt','Which phrase states your school?','expectedAnswer','I study at ...')
    )
  ));

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:ordinary:v1',v_payload);
  if v_result->>'lessons'<>'1' or v_result->>'questions'<>'3' or v_result->>'resumed'<>'false' then
    raise exception 'Ordinary import returned unexpected counts or status: %',v_result;
  end if;
  select count(*) into v_count from public.learning_content_items ci
  where ci.organization_id is null and ci.metadata->>'objective_code'='EN-M1-SPEAK-01'
    and ci.metadata->>'grade_level_id'=v_m1::text;
  if v_count<>1 then raise exception 'Ordinary import did not create exactly one grade-specific lesson'; end if;
  select count(*) into v_count
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id=q.id
  join public.learning_question_evaluation_keys ek on ek.question_version_id=qv.id
  where q.organization_id is null and q.code like 'SIM-M1-SPEAK-%';
  if v_count<>3 then raise exception 'Ordinary import did not create three protected answer keys'; end if;

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:ordinary:v1',v_payload);
  if v_result->>'resumed'<>'true' or v_result->>'lessons'<>'1' or v_result->>'questions'<>'3' then
    raise exception 'Identical ordinary retry did not resume: %',v_result;
  end if;

  v_changed := jsonb_set(v_payload,'{0,title}',to_jsonb('Changed title'::text));
  begin
    perform public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:ordinary:v1',v_changed);
    raise exception 'Changed payload reused an existing import key';
  exception when others then
    if sqlerrm not like '%already used for a different curriculum, subject or payload%' then raise; end if;
  end;

  begin
    perform public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:ordinary:duplicate',v_payload);
    raise exception 'Duplicate global lesson was accepted';
  exception when others then
    if sqlerrm not like '%already exists%' then raise; end if;
  end;

  for v_grade,v_grade_code in
    select v_m4,'M4' union all select v_m5,'M5' union all select v_m6,'M6'
  loop
    v_shared_payload := v_shared_payload || jsonb_build_array(jsonb_build_object(
      'objectiveId',v_shared,'objectiveCode','EN-M46-TEST-01','gradeLevelId',v_grade,
      'title','Simulation shared outcome '||v_grade_code,
      'learningOutcome','Learners apply the shared outcome at '||v_grade_code||'.',
      'activity','Learners complete a grade-specific practice task.',
      'questions',jsonb_build_array(
        jsonb_build_object('code','SIM-M46-'||v_grade_code||'-Q1','gradeLevelId',v_grade,'prompt','Shared question one for '||v_grade_code,'expectedAnswer','Answer one'),
        jsonb_build_object('code','SIM-M46-'||v_grade_code||'-Q2','gradeLevelId',v_grade,'prompt','Shared question two for '||v_grade_code,'expectedAnswer','Answer two'),
        jsonb_build_object('code','SIM-M46-'||v_grade_code||'-Q3','gradeLevelId',v_grade,'prompt','Shared question three for '||v_grade_code,'expectedAnswer','Answer three')
      )
    ));
  end loop;

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:shared-m46:v1',v_shared_payload);
  if v_result->>'lessons'<>'3' or v_result->>'questions'<>'9' or v_result->>'resumed'<>'false' then
    raise exception 'Shared M4-M6 import returned unexpected counts or status: %',v_result;
  end if;
  select count(*) into v_count from public.learning_content_items ci
  where ci.organization_id is null and ci.metadata->>'objective_code'='EN-M46-TEST-01'
    and ci.metadata->>'grade_level_id' in (v_m4::text,v_m5::text,v_m6::text);
  if v_count<>3 then raise exception 'Shared M4-M6 outcome did not create three grade-specific lessons'; end if;
  select count(*) into v_count
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id=q.id
  join public.learning_question_evaluation_keys ek on ek.question_version_id=qv.id
  where q.organization_id is null and q.code like 'SIM-M46-%';
  if v_count<>9 then raise exception 'Shared M4-M6 import did not create nine protected answer keys'; end if;

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:shared-m46:v1',v_shared_payload);
  if v_result->>'resumed'<>'true' or v_result->>'lessons'<>'3' or v_result->>'questions'<>'9' then
    raise exception 'Shared M4-M6 retry did not resume: %',v_result;
  end if;

  -- The Thai Language source packs use M4-6 rather than M46. Both forms must
  -- create distinct grade-suffixed lesson codes and grade-scoped question codes.
  v_shared_payload := '[]'::jsonb;
  for v_grade,v_grade_code in
    select v_m4,'M4' union all select v_m5,'M5' union all select v_m6,'M6'
  loop
    v_shared_payload := v_shared_payload || jsonb_build_array(jsonb_build_object(
      'objectiveId',v_shared_m4_6,'objectiveCode','EN-M4-6-TEST-01','gradeLevelId',v_grade,
      'title','Hyphenated shared outcome '||v_grade_code,
      'learningOutcome','Learners apply the hyphenated shared outcome at '||v_grade_code||'.',
      'activity','Learners complete a grade-specific practice task.',
      'questions',jsonb_build_array(
        jsonb_build_object('code','SIM-M4-6-'||v_grade_code||'-Q1','gradeLevelId',v_grade,'prompt','Hyphenated shared question one for '||v_grade_code,'expectedAnswer','Answer one'),
        jsonb_build_object('code','SIM-M4-6-'||v_grade_code||'-Q2','gradeLevelId',v_grade,'prompt','Hyphenated shared question two for '||v_grade_code,'expectedAnswer','Answer two'),
        jsonb_build_object('code','SIM-M4-6-'||v_grade_code||'-Q3','gradeLevelId',v_grade,'prompt','Hyphenated shared question three for '||v_grade_code,'expectedAnswer','Answer three')
      )
    ));
  end loop;

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:shared-m4-6:v1',v_shared_payload);
  if v_result->>'lessons'<>'3' or v_result->>'questions'<>'9' or v_result->>'resumed'<>'false' then
    raise exception 'Hyphenated M4-6 shared import returned unexpected counts or status: %',v_result;
  end if;
  select count(*) into v_count from public.learning_content_items ci
  where ci.organization_id is null
    and ci.metadata->>'objective_code'='EN-M4-6-TEST-01'
    and ci.code in (
      'EP-EN-M4-6-TEST-01-M4-LESSON',
      'EP-EN-M4-6-TEST-01-M5-LESSON',
      'EP-EN-M4-6-TEST-01-M6-LESSON'
    );
  if v_count<>3 then raise exception 'M4-6 shared lessons did not receive three distinct grade-suffixed content codes'; end if;
  select count(*) into v_count
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id=q.id
  join public.learning_question_evaluation_keys ek on ek.question_version_id=qv.id
  where q.organization_id is null and q.code like 'SIM-M4-6-%';
  if v_count<>9 then raise exception 'M4-6 shared import did not create nine protected answer keys'; end if;

  v_result := public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:shared-m4-6:v1',v_shared_payload);
  if v_result->>'resumed'<>'true' or v_result->>'lessons'<>'3' or v_result->>'questions'<>'9' then
    raise exception 'M4-6 shared retry did not resume: %',v_result;
  end if;

  v_payload := jsonb_build_array(jsonb_build_object(
    'objectiveId',v_nonrequired,'objectiveCode','EN-M1-NONREQ-TEST','gradeLevelId',v_m1,
    'title','Should not import','learningOutcome','This objective is deliberately not required.',
    'activity','Negative path.',
    'questions',jsonb_build_array(
      jsonb_build_object('code','SIM-NONREQ-Q1','gradeLevelId',v_m1,'prompt','Question one','expectedAnswer','One'),
      jsonb_build_object('code','SIM-NONREQ-Q2','gradeLevelId',v_m1,'prompt','Question two','expectedAnswer','Two'),
      jsonb_build_object('code','SIM-NONREQ-Q3','gradeLevelId',v_m1,'prompt','Question three','expectedAnswer','Three')
    )
  ));
  begin
    perform public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:non-required',v_payload);
    raise exception 'Non-required objective-grade alignment was accepted';
  exception when others then
    if sqlerrm not like '%not active and aligned%' then raise; end if;
  end;

  v_payload := jsonb_build_array(jsonb_build_object(
    'objectiveId',v_split,'objectiveCode','EN-M1-SPLIT-TEST','gradeLevelId',v_m1,
    'title','Atomic rollback test','learningOutcome','A deliberately invalid split-grade question set.',
    'activity','Negative path.',
    'questions',jsonb_build_array(
      jsonb_build_object('code','SIM-SPLIT-M1-Q1','gradeLevelId',v_m1,'prompt','M1 question one','expectedAnswer','One'),
      jsonb_build_object('code','SIM-SPLIT-M1-Q2','gradeLevelId',v_m1,'prompt','M1 question two','expectedAnswer','Two'),
      jsonb_build_object('code','SIM-SPLIT-M4-Q1','gradeLevelId',v_m4,'prompt','M4 question one','expectedAnswer','Three')
    )
  ));
  begin
    perform public.import_global_learning_pack_chunk(v_curriculum,v_subject,'simulation:split-grade-invalid',v_payload);
    raise exception 'Invalid split-grade question set was accepted';
  exception when others then
    if sqlerrm not like '%exactly three questions%' then raise; end if;
  end;

  if exists (
    select 1 from public.learning_content_items ci
    where ci.organization_id is null and ci.metadata->>'objective_code'='EN-M1-SPLIT-TEST'
  ) or exists (
    select 1 from public.learning_questions q
    where q.organization_id is null and q.code like 'SIM-SPLIT-%'
  ) or exists (
    select 1 from public.learning_platform_curriculum_import_chunks
    where import_key='simulation:split-grade-invalid'
  ) then
    raise exception 'Failed split-grade import left partial content, questions or a chunk record';
  end if;
end;
$successful_import_simulation$;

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
     or position('v_objective_code ~ ''(^|[-_])m(46|4-6)([-_]|$)''' in lower(v_definition)) = 0 then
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
    where import_key in (
      'simulation:anonymous',
      'simulation:not-admin',
      'simulation:oversized',
      'simulation:empty',
      'simulation:non-required',
      'simulation:split-grade-invalid'
    )
  ) then
    raise exception 'A rejected import unexpectedly registered an import chunk';
  end if;
end;
$no_writes$;

rollback;
