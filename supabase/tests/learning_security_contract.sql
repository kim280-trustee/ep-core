-- Read-only contract tests for the Learning authorization migrations.
-- These checks run only against the disposable local Supabase database in CI.
-- They validate deployed policy/function contracts; they do not replace live
-- authenticated role-matrix tests with seeded users.

create or replace function pg_temp.assert_policy_contains(
  p_table text,
  p_policy text,
  p_command text,
  p_fragments text[],
  p_forbidden text[] default array[]::text[]
)
returns void
language plpgsql
as $test$
declare
  v_qual text;
  v_check text;
  v_command text;
  v_expression text;
  v_fragment text;
begin
  select cmd, qual, with_check
    into v_command, v_qual, v_check
  from pg_policies
  where schemaname = 'public'
    and tablename = p_table
    and policyname = p_policy;

  if not found then
    raise exception 'Missing policy %.%', p_table, p_policy;
  end if;

  if upper(v_command) <> upper(p_command) then
    raise exception 'Policy %.% has command %, expected %', p_table, p_policy, v_command, p_command;
  end if;

  v_expression := lower(coalesce(v_qual, '') || ' ' || coalesce(v_check, ''));

  foreach v_fragment in array p_fragments loop
    if position(lower(v_fragment) in v_expression) = 0 then
      raise exception 'Policy %.% is missing required authorization fragment: %', p_table, p_policy, v_fragment;
    end if;
  end loop;

  foreach v_fragment in array p_forbidden loop
    if position(lower(v_fragment) in v_expression) > 0 then
      raise exception 'Policy %.% contains forbidden broad authorization fragment: %', p_table, p_policy, v_fragment;
    end if;
  end loop;
end;
$test$;

do $learning_security_contract$
declare
  v_definition text;
  v_definition_compact text;
  v_config text[];
  v_has_rls boolean;
begin
  -- Staff must not gain academic-management authority from organization
  -- membership alone. The permission helper must explicitly require the
  -- academic-management permission.
  select lower(pg_get_functiondef('public.learning_can_manage_academic_records(uuid)'::regprocedure))
    into v_definition;
  if position('learning.academic.manage' in v_definition) = 0 then
    raise exception 'Academic management helper does not check learning.academic.manage';
  end if;
  if position('auth.uid()' in v_definition) = 0 then
    raise exception 'Academic management helper does not bind authorization to auth.uid()';
  end if;

  -- Teacher access to private student records must be based on active shared
  -- class membership, not broad organization membership.
  perform pg_temp.assert_policy_contains(
    'learning_attempts', 'learning_attempts_read', 'SELECT',
    array['learning_teacher_can_view_student', 'learning_can_manage_academic_records', 'learning_current_user_id'],
    array['is_organization_member']
  );
  perform pg_temp.assert_policy_contains(
    'learning_attempt_answers', 'learning_attempt_answers_read', 'SELECT',
    array['learning_attempts', 'learning_teacher_can_view_student', 'learning_can_manage_academic_records']
  );
  perform pg_temp.assert_policy_contains(
    'learning_assessment_results', 'learning_assessment_results_read', 'SELECT',
    array['learning_teacher_can_view_student', 'learning_can_manage_academic_records', 'learning_current_user_id'],
    array['is_organization_member']
  );
  perform pg_temp.assert_policy_contains(
    'learning_assignment_progress', 'learning_assignment_progress_select', 'SELECT',
    array['learning_teacher_can_view_student', 'learning_can_manage_academic_records']
  );

  select lower(pg_get_functiondef('public.learning_teacher_can_view_student(uuid,uuid)'::regprocedure))
    into v_definition;
  if position('membership_type' in v_definition) = 0
     or position('teacher' in v_definition) = 0
     or position('student' in v_definition) = 0
     or position('active' in v_definition) = 0
     or position('organization_id' in v_definition) = 0 then
    raise exception 'Teacher student-visibility helper is missing active class/organization scope';
  end if;

  -- Parent access must match the parent, organization, tenant and an active
  -- student enrollment. Global tenant-wide records use the two-argument helper.
  select lower(pg_get_functiondef('private.learning_parent_can_view_student(uuid,uuid)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('p_organization_id' in v_definition) = 0
     or position('status' in v_definition) = 0
     or position('active' in v_definition) = 0
     or position('tenant_id' in v_definition) = 0 then
    raise exception 'Parent/student visibility helper lacks authenticated, organization, tenant or active-enrollment checks';
  end if;

  select lower(pg_get_functiondef('private.learning_parent_student_ids(uuid,uuid)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('p_organization_id' in v_definition) = 0
     or position('p_tenant_id' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0 then
    raise exception 'Tenant-aware parent student helper lacks required scope checks';
  end if;

  perform pg_temp.assert_policy_contains(
    'learning_student_mastery', 'learning_parent_mastery_view', 'SELECT',
    array['learning_parent_student_ids']
  );
  perform pg_temp.assert_policy_contains(
    'learning_mastery_events', 'learning_parent_mastery_events_view', 'SELECT',
    array['learning_parent_student_ids']
  );
  perform pg_temp.assert_policy_contains(
    'learning_recommendations', 'learning_parent_recommendations_view', 'SELECT',
    array['learning_parent_student_ids']
  );
  perform pg_temp.assert_policy_contains(
    'users', 'learning_parent_student_user_view', 'SELECT',
    array['learning_parent_student_ids', 'tenant_id']
  );

  -- Parent invitation writes must use the validated RPC, never direct table
  -- INSERT/UPDATE privileges. The RPC must verify active enrollment and role.
  if has_table_privilege('authenticated', 'public.learning_parent_invitations', 'INSERT')
     or has_table_privilege('authenticated', 'public.learning_parent_invitations', 'UPDATE') then
    raise exception 'Authenticated role can directly insert/update parent invitations';
  end if;

  select lower(pg_get_functiondef('public.create_learning_parent_invitation(uuid,text,text,uuid,text)'::regprocedure))
    into v_definition;
  if position('learning_can_manage_academic_records' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0 then
    raise exception 'Parent invitation creation RPC lacks manager and active-enrollment checks';
  end if;

  select lower(pg_get_functiondef('public.accept_learning_parent_invitation(uuid)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('parent_email' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0 then
    raise exception 'Parent invitation acceptance RPC lacks identity/email/enrollment checks';
  end if;

  -- Students may create only clean in-progress attempts for a published
  -- assessment while actively enrolled; evaluation fields remain server-owned.
  perform pg_temp.assert_policy_contains(
    'learning_attempts', 'learning_attempts_insert', 'INSERT',
    array['auth.uid', 'in_progress', 'submitted_at', 'score', 'previous_attempt_id',
          'learning_class_memberships', 'membership_type', 'active', 'published']
  );

  select lower(pg_get_functiondef('public.submit_learning_attempt(uuid)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('learning_class_memberships' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0
     or position('submit_learning_attempt_auto_v1' in v_definition) = 0 then
    raise exception 'Assessment submission RPC lacks authenticated active-enrollment revalidation or the protected evaluator call';
  end if;

  -- The automatic evaluator is the prior enrollment-guarded wrapper, retained
  -- under this name when manual-review support wraps it.
  select pg_get_functiondef('public.submit_learning_attempt_auto_v1(uuid)'::regprocedure)
    into v_definition;
  if position('submit_learning_attempt_internal' in v_definition) = 0
     or position('learning_class_memberships' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0 then
    raise exception 'Automatic assessment evaluator no longer delegates through the protected enrollment wrapper';
  end if;

  if has_function_privilege('authenticated', 'public.submit_learning_attempt_internal(uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.submit_learning_attempt_internal(uuid)', 'EXECUTE') then
    raise exception 'Internal assessment evaluator is executable by API roles';
  end if;

  -- Staff/teachers may author only within their own active class or as the
  -- owner of a draft. School-wide authority is permission-gated.
  perform pg_temp.assert_policy_contains(
    'learning_assignments', 'learning_assignments_insert', 'INSERT',
    array['learning_can_create_assignment', 'learning_organization_tenant_matches']
  );
  perform pg_temp.assert_policy_contains(
    'learning_assignments', 'learning_assignments_update', 'UPDATE',
    array['learning_can_manage_assignment', 'learning_can_manage_assignment_fields']
  );
  perform pg_temp.assert_policy_contains(
    'learning_assignments', 'learning_assignments_delete', 'DELETE',
    array['learning_can_manage_assignment']
  );
  perform pg_temp.assert_policy_contains(
    'learning_assessments', 'learning_assessments_insert', 'INSERT',
    array['learning_can_manage_academic_records', 'learning_is_active_teacher', 'created_by']
  );
  perform pg_temp.assert_policy_contains(
    'learning_questions', 'learning_questions_insert', 'INSERT',
    array['learning_can_manage_academic_records', 'learning_is_active_teacher', 'created_by']
  );

  -- Unpublished assessment content must not be exposed to ordinary members.
  perform pg_temp.assert_policy_contains(
    'learning_assessments', 'learning_assessments_read', 'SELECT',
    array['published', 'learning_can_manage_academic_records', 'learning_is_active_teacher']
  );
  perform pg_temp.assert_policy_contains(
    'learning_questions', 'learning_questions_read', 'SELECT',
    array['published', 'learning_can_manage_academic_records', 'learning_is_active_teacher']
  );

  -- Sensitive API functions must never be executable by anonymous callers.
  if has_function_privilege('anon', 'public.accept_learning_parent_invitation(uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.create_learning_parent_invitation(uuid,text,text,uuid,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.submit_learning_attempt(uuid)', 'EXECUTE') then
    raise exception 'Anonymous role can execute a sensitive Learning RPC';
  end if;

  select lower(pg_get_functiondef('private.validate_learning_timetable_entry()'::regprocedure))
    into v_definition;
  if position('cg.tenant_id' in v_definition) > 0
     or position('public.organizations' in v_definition) = 0
     or position('org.tenant_id = new.tenant_id' in v_definition) = 0 then
    raise exception 'Timetable trigger must validate tenant ownership through the organization';
  end if;

  select lower(pg_get_functiondef('public.list_learning_teacher_timetable()'::regprocedure))
    into v_definition;
  if position('class_group.tenant_id' in v_definition) > 0
     or position('org.tenant_id = entry.tenant_id' in v_definition) = 0
     or position('membership_type' in v_definition) = 0 then
    raise exception 'Teacher timetable RPC must validate tenant through organizations and active class membership';
  end if;

  if has_function_privilege('anon', 'public.list_learning_teacher_timetable()', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.list_learning_teacher_timetable()', 'EXECUTE') then
    raise exception 'Teacher timetable RPC must be executable only by authenticated callers';
  end if;

  select lower(pg_get_functiondef('public.list_learning_teacher_timetable()'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('learning_current_user_id()' in v_definition) = 0
     or position('teacher_user_id' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('active' in v_definition) = 0 then
    raise exception 'Teacher timetable RPC lacks authenticated active-teacher scoping';
  end if;

  perform pg_temp.assert_policy_contains(
    'learning_teacher_leave_requests', 'learning_teacher_leave_requests_select', 'SELECT',
    array['teacher_user_id', 'learning_current_user_id', 'learning_can_manage_academic_records']
  );
  perform pg_temp.assert_policy_contains(
    'learning_teacher_substitute_coverages', 'learning_teacher_substitute_coverages_select', 'SELECT',
    array['absent_teacher_user_id', 'substitute_teacher_user_id', 'learning_current_user_id', 'learning_can_manage_academic_records']
  );

  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'learning_teacher_leave_requests' and c.relrowsecurity
  ) or not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'learning_teacher_substitute_coverages' and c.relrowsecurity
  ) then
    raise exception 'Teacher leave and substitute tables must have RLS enabled';
  end if;

  if not has_table_privilege('authenticated', 'public.learning_teacher_leave_requests', 'SELECT')
     or has_table_privilege('authenticated', 'public.learning_teacher_leave_requests', 'INSERT')
     or has_table_privilege('authenticated', 'public.learning_teacher_leave_requests', 'UPDATE')
     or has_table_privilege('authenticated', 'public.learning_teacher_leave_requests', 'DELETE')
     or not has_table_privilege('authenticated', 'public.learning_teacher_substitute_coverages', 'SELECT')
     or has_table_privilege('authenticated', 'public.learning_teacher_substitute_coverages', 'INSERT')
     or has_table_privilege('authenticated', 'public.learning_teacher_substitute_coverages', 'UPDATE')
     or has_table_privilege('authenticated', 'public.learning_teacher_substitute_coverages', 'DELETE') then
    raise exception 'Authenticated users must have read-only table grants for teacher leave and coverage';
  end if;

  if has_function_privilege('anon', 'public.create_learning_teacher_leave_request(uuid,date,date,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.create_learning_teacher_leave_request(uuid,date,date,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.review_learning_teacher_leave_request(uuid,text,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.review_learning_teacher_leave_request(uuid,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.assign_learning_teacher_substitute(uuid,uuid,date,uuid,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.assign_learning_teacher_substitute(uuid,uuid,date,uuid,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.cancel_learning_teacher_substitute_coverage(uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.cancel_learning_teacher_substitute_coverage(uuid)', 'EXECUTE') then
    raise exception 'Teacher leave RPCs must be executable only by authenticated callers';
  end if;

  select lower(pg_get_functiondef('public.create_learning_teacher_leave_request(uuid,date,date,text,text)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('learning_current_user_id()' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('teacher' in v_definition) = 0 then
    raise exception 'Teacher leave creation must verify an authenticated active teacher membership';
  end if;

  select lower(pg_get_functiondef('public.review_learning_teacher_leave_request(uuid,text,text)'::regprocedure))
    into v_definition;
  if position('learning_can_manage_academic_records' in v_definition) = 0
     or position('pending' in v_definition) = 0
     or position('auth.uid()' in v_definition) = 0 then
    raise exception 'Teacher leave review must be restricted to managers and pending requests';
  end if;

  select lower(pg_get_functiondef('public.assign_learning_teacher_substitute(uuid,uuid,date,uuid,text)'::regprocedure))
    into v_definition;
  if position('learning_can_manage_academic_records' in v_definition) = 0
     or position('membership_type' in v_definition) = 0
     or position('organization_memberships' in v_definition) = 0
     or position('teacher' in v_definition) = 0
     or position('extract(isodow' in v_definition) = 0
     or position('starts_at' in v_definition) = 0
     or position('ends_at' in v_definition) = 0 then
    raise exception 'Substitute assignment must enforce manager, class, date and timetable-conflict checks';
  end if;

  -- Manual assessment grading must remain a server-authorized, bounded,
  -- single-use operation. The UI is not an authorization boundary.
  if to_regprocedure('public.grade_learning_attempt_answer(uuid,numeric,text)') is null then
    raise exception 'Manual assessment grading RPC is missing';
  end if;

  select lower(pg_get_functiondef('public.grade_learning_attempt_answer(uuid,numeric,text)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('learning_can_manage_academic_records' in v_definition) = 0
     or position('attempt_status' in v_definition) = 0
     or position('evaluating' in v_definition) = 0
     or position('manual_reviewed' in v_definition) = 0
     or position('p_awarded_points < 0' in v_definition) = 0
     or position('p_awarded_points > v_answer.points' in v_definition) = 0
     or position('p_teacher_feedback' in v_definition) = 0 then
    raise exception 'Manual grading RPC lacks authenticated manager, pending-attempt, one-time grading or score-bound checks';
  end if;

  v_definition_compact := regexp_replace(v_definition, '[[:space:]]+', '', 'g');
  if position('public.learning_teacher_can_view_student(v_answer.organization_id,v_answer.student_user_id)' in v_definition_compact) = 0 then
    raise exception 'Manual grading RPC does not require the teacher to share the student''s active class';
  end if;

  if position('learning_is_active_teacher(v_answer.organization_id)' in v_definition_compact) > 0 then
    raise exception 'Manual grading RPC still permits organization-wide teacher grading';
  end if;

  if has_function_privilege('anon', 'public.grade_learning_attempt_answer(uuid,numeric,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.grade_learning_attempt_answer(uuid,numeric,text)', 'EXECUTE') then
    raise exception 'Manual grading RPC must be executable only by authenticated callers';
  end if;


  -- Retried assessment attachment batches skip existing links and remain bounded.
  select lower(pg_get_functiondef('public.add_learning_assessment_questions(uuid,jsonb)'::regprocedure))
    into v_definition;
  if position('jsonb_array_length(p_questions)>100' in regexp_replace(v_definition, '[[:space:]]+', '', 'g')) = 0
     or position('for update' in v_definition) = 0
     or position('where not exists' in v_definition) = 0
     or position('count(distinct x.question_version_id)' in v_definition) = 0 then
    raise exception 'Assessment attachment retries must skip already attached question versions';
  end if;

  -- Question authoring must persist its complete academic/scoring bundle atomically.
  if to_regprocedure('public.create_learning_question_bundle(uuid,uuid,text,text,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text)') is null then
    raise exception 'Atomic question bundle RPC is missing';
  end if;

  select lower(pg_get_functiondef('public.create_learning_question_bundle(uuid,uuid,text,text,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text)'::regprocedure))
    into v_definition;
  if position('auth.uid()' in v_definition) = 0
     or position('learning_current_user_id()' in v_definition) = 0
     or position('learning_can_manage_academic_records' in v_definition) = 0
     or position('learning_is_active_teacher' in v_definition) = 0
     or position('learning_question_versions' in v_definition) = 0
     or position('learning_question_evaluation_keys' in v_definition) = 0
     or position('learning_question_objectives' in v_definition) = 0
     or position('for update' in v_definition) = 0
     or position('manual_review' in v_definition) = 0
     or position('exact_option' in v_definition) = 0 then
    raise exception 'Atomic question bundle RPC lacks authorization, locking or complete version/key/objective writes';
  end if;

  if has_function_privilege('anon', 'public.create_learning_question_bundle(uuid,uuid,text,text,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.create_learning_question_bundle(uuid,uuid,text,text,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text)', 'EXECUTE') then
    raise exception 'Atomic question bundle RPC must be executable only by authenticated callers';
  end if;

  -- Atomic assessment authoring: row locks serialize attachment against publication.
  if to_regprocedure('public.add_learning_assessment_questions(uuid,jsonb)') is null
     or to_regprocedure('public.publish_learning_assessment(uuid)') is null then raise exception 'Atomic assessment authoring RPCs are missing'; end if;
  select lower(pg_get_functiondef('public.add_learning_assessment_questions(uuid,jsonb)'::regprocedure)) into v_definition;
  if position('auth.uid()' in v_definition)=0 or position('learning_current_user_id()' in v_definition)=0
     or position('learning_can_manage_academic_records' in v_definition)=0 or position('learning_is_active_teacher' in v_definition)=0
     or position('for update' in v_definition)=0 or position('jsonb_to_recordset' in v_definition)=0
     or position('published_at' in v_definition)=0 or position('sequence_no' in v_definition)=0 then
    raise exception 'Atomic assessment attachment lacks authorization, locking, published-version or ordered batch checks'; end if;
  select lower(pg_get_functiondef('public.publish_learning_assessment(uuid)'::regprocedure)) into v_definition;
  if position('auth.uid()' in v_definition)=0 or position('learning_current_user_id()' in v_definition)=0
     or position('learning_can_manage_academic_records' in v_definition)=0 or position('learning_is_active_teacher' in v_definition)=0
     or position('for update' in v_definition)=0 or position('published' in v_definition)=0
     or position('reviewed_by' in v_definition)=0 or position('published_at' in v_definition)=0 then
    raise exception 'Assessment publication lacks authorization, serialization or reviewed publication metadata'; end if;
  if has_function_privilege('anon','public.add_learning_assessment_questions(uuid,jsonb)','EXECUTE')
     or not has_function_privilege('authenticated','public.add_learning_assessment_questions(uuid,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.publish_learning_assessment(uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.publish_learning_assessment(uuid)','EXECUTE') then
    raise exception 'Atomic assessment authoring RPCs must be executable only by authenticated callers'; end if;

  -- All inspected SECURITY DEFINER authorization helpers must pin search_path.
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosecdef
      and p.proname in (
        'learning_can_manage_academic_records',
        'learning_teacher_can_view_student',
        'accept_learning_parent_invitation',
        'create_learning_parent_invitation',
        'submit_learning_attempt',
        'learning_parent_can_view_student',
        'learning_parent_student_ids',
        'list_learning_teacher_timetable',
        'create_learning_teacher_leave_request',
        'review_learning_teacher_leave_request',
        'assign_learning_teacher_substitute',
        'cancel_learning_teacher_substitute_coverage',
        'grade_learning_attempt_answer',
        'create_learning_question_bundle',
        'add_learning_assessment_questions',
        'publish_learning_assessment',
        'learning_lock_gradebook_scope',
        'calculate_learning_term_grade',
        'finalize_learning_term_grade',
        'update_learning_manual_gradebook_entry',
        'delete_learning_manual_gradebook_entry',
        'override_learning_term_grade',
        'reopen_learning_term_grade',
        'set_learning_gradebook_entry_included'
      )
      and not coalesce(p.proconfig, array[]::text[]) @> array['search_path=""']
  ) then
    raise exception 'A critical SECURITY DEFINER function does not pin search_path';
  end if;
  -- Gradebook calculation/finalization must share a transaction lock and
  -- preserve a fresh, override-consistent calculation snapshot.
  if to_regprocedure('public.learning_lock_gradebook_scope(uuid,uuid,uuid)') is null
     or to_regprocedure('public.calculate_learning_term_grade(uuid,uuid,uuid)') is null
     or to_regprocedure('public.finalize_learning_term_grade(uuid,uuid,uuid)') is null then
    raise exception 'Gradebook locking, calculation or finalization RPC is missing';
  end if;

  select lower(pg_get_functiondef('public.calculate_learning_term_grade(uuid,uuid,uuid)'::regprocedure))
    into v_definition;
  if position('learning_lock_gradebook_scope' in v_definition) = 0
     or position('override_score' in v_definition) = 0
     or position('override_grade' in v_definition) = 0
     or position('appliedscore' in v_definition) = 0
     or position('gradescalerules' in v_definition) = 0 then
    raise exception 'Grade calculation does not serialize writes or preserve score/letter overrides';
  end if;

  select lower(pg_get_functiondef('public.finalize_learning_term_grade(uuid,uuid,uuid)'::regprocedure))
    into v_definition;
  if position('learning_lock_gradebook_scope' in v_definition) = 0
     or position('v_current_entries' in v_definition) = 0
     or position('allentries' in v_definition) = 0
     or position('gradescalerules' in v_definition) = 0
     or position('learning_term_grade_history' in v_definition) = 0
     or position('learning_gradebook_audit_log' in v_definition) = 0
     or position('active member' in v_definition) = 0 then
    raise exception 'Grade finalization lacks locking, freshness, enrollment or history/audit checks';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.learning_gradebook_entries'::regclass
      and tgname = 'learning_gradebook_scope_lock'
      and not tgisinternal
  ) then
    raise exception 'Gradebook entry mutation lock trigger is missing';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.learning_gradebook_entries'::regclass
      and tgname = 'learning_guard_assessment_result_gradebook_identity'
      and not tgisinternal
  ) then
    raise exception 'Assessment-result provenance guard trigger is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_gradebook_entries'::regclass
      and conname = 'learning_gradebook_entry_assessment_result_fk'
      and confdeltype = 'r'
      and confupdtype = 'r'
  ) then
    raise exception 'Assessment-result retention FK must restrict deletes and key updates';
  end if;

  select lower(pg_get_functiondef('public.update_learning_manual_gradebook_entry(uuid,text,numeric,numeric,uuid,text,text,boolean,text)'::regprocedure))
    into v_definition;
  if position('a reason is required when editing a manual grade' in v_definition) = 0
     or position('btrim(p_reason)' in v_definition) = 0
     or position('learning_gradebook_audit_log' in v_definition) = 0 then
    raise exception 'Manual grade edit does not enforce and log an audit reason';
  end if;

  select lower(pg_get_functiondef('public.delete_learning_manual_gradebook_entry(uuid,text)'::regprocedure))
    into v_definition;
  if position('a reason is required when deleting a manual grade' in v_definition) = 0
     or position('btrim(p_reason)' in v_definition) = 0
     or position('learning_gradebook_audit_log' in v_definition) = 0 then
    raise exception 'Manual grade deletion does not enforce and log an audit reason';
  end if;

  if has_function_privilege('anon', 'public.calculate_learning_term_grade(uuid,uuid,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.finalize_learning_term_grade(uuid,uuid,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.update_learning_manual_gradebook_entry(uuid,text,numeric,numeric,uuid,text,text,boolean,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.delete_learning_manual_gradebook_entry(uuid,text)', 'EXECUTE') then
    raise exception 'Anonymous role can execute a sensitive gradebook RPC';
  end if;

  select lower(pg_get_functiondef('public.set_learning_gradebook_entry_included(uuid,boolean,text)'::regprocedure))
    into v_definition;
  if position('learning_lock_gradebook_scope' in v_definition) = 0
     or position('learning_lock_gradebook_scope' in v_definition) > position('from public.learning_term_grades' in v_definition) then
    raise exception 'Grade inclusion changes must acquire the shared scope lock before locking the term-grade row';
  end if;

  select lower(pg_get_functiondef('public.learning_guard_finalized_gradebook_entry_mutation()'::regprocedure))
    into v_definition;
  if position('source term grade is finalized' in v_definition) = 0
     or position('destination term grade is finalized' in v_definition) = 0 then
    raise exception 'Gradebook mutation guard must reject finalized source and destination scopes';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.learning_gradebook_entries'::regclass
      and tgname = 'learning_guard_finalized_gradebook_entry_mutation'
      and not tgisinternal
      and (tgtype & 1) = 1
      and (tgtype & 2) = 2
      and (tgtype & 4) = 4
      and (tgtype & 8) = 8
      and (tgtype & 16) = 16
  ) then
    raise exception 'Finalized-grade mutation guard trigger is missing';
  end if;

  if exists (
    select 1 from pg_trigger
    where tgrelid = 'public.learning_gradebook_entries'::regclass
      and tgname = 'learning_guard_finalized_gradebook_entry_update'
      and not tgisinternal
  ) then
    raise exception 'The obsolete update-only finalized-grade trigger must be replaced';
  end if;
  select lower(pg_get_functiondef('public.learning_guard_assessment_result_identity()'::regprocedure))
    into v_definition;
  if position('assessment-result identity is immutable' in v_definition) = 0
     or not exists (
       select 1 from pg_trigger
       where tgrelid = 'public.learning_assessment_results'::regclass
         and tgname = 'learning_guard_assessment_result_identity'
         and not tgisinternal
     ) then
    raise exception 'Assessment-result identity must be immutable at the database boundary';
  end if;
end;
$learning_security_contract$;


-- Production-wide security baseline. These assertions cover every exposed
-- table and every SECURITY DEFINER function, not only the named feature RPCs.
-- This is a local CI contract; it does not modify the production database.
do $learning_production_security_baseline$
declare
  v_definition text;
begin
  -- Every public table granted to an API role must have RLS enabled.
  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
      and (
        has_table_privilege('anon', c.oid, 'SELECT')
        or has_table_privilege('anon', c.oid, 'INSERT')
        or has_table_privilege('anon', c.oid, 'UPDATE')
        or has_table_privilege('anon', c.oid, 'DELETE')
        or has_table_privilege('authenticated', c.oid, 'SELECT')
        or has_table_privilege('authenticated', c.oid, 'INSERT')
        or has_table_privilege('authenticated', c.oid, 'UPDATE')
        or has_table_privilege('authenticated', c.oid, 'DELETE')
      )
  ) then
    raise exception 'An API-exposed public table does not have row-level security enabled';
  end if;

  -- RLS tables without policies are acceptable only when the API roles have
  -- no direct table privileges; access must then go through vetted RPCs.
  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and not exists (
        select 1 from pg_policies p
        where p.schemaname = n.nspname and p.tablename = c.relname
      )
      and (
        has_table_privilege('anon', c.oid, 'SELECT')
        or has_table_privilege('anon', c.oid, 'INSERT')
        or has_table_privilege('anon', c.oid, 'UPDATE')
        or has_table_privilege('anon', c.oid, 'DELETE')
        or has_table_privilege('authenticated', c.oid, 'SELECT')
        or has_table_privilege('authenticated', c.oid, 'INSERT')
        or has_table_privilege('authenticated', c.oid, 'UPDATE')
        or has_table_privilege('authenticated', c.oid, 'DELETE')
      )
  ) then
    raise exception 'An RLS-protected table without policies is directly accessible to an API role';
  end if;

  -- SECURITY DEFINER functions in exposed/internal application schemas must
  -- pin search_path and must never inherit PUBLIC or anon execution rights.
  select string_agg(
    format(
      '%I.%I(%s) [anon_execute=%s, settings=%s]',
      n.nspname,
      p.proname,
      pg_get_function_identity_arguments(p.oid),
      has_function_privilege('anon', p.oid, 'EXECUTE'),
      coalesce(array_to_string(p.proconfig, ', '), '(none)')
    ),
    '; '
  )
  into v_definition
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')
    and p.prokind = 'f'
    and p.prosecdef
    and (
      has_function_privilege('anon', p.oid, 'EXECUTE')
      or not exists (
        select 1
        from unnest(coalesce(p.proconfig, array[]::text[])) setting
        where setting like 'search_path=%'
      )
    );

  if v_definition is not null then
    raise exception 'SECURITY DEFINER functions require anon revocation and a pinned search_path: %', v_definition;
  end if;

  -- Every SECURITY DEFINER function in the exposed public API schema that
  -- authenticated users can execute must bind its work to the caller or
  -- delegate to a known auth-bound helper. Private policy helpers are kept
  -- outside PostgREST's exposed schema list by the migration workflow.
  select string_agg(
    format(
      '%I.%I(%s): %s',
      n.nspname,
      p.proname,
      pg_get_function_identity_arguments(p.oid),
      left(regexp_replace(pg_get_functiondef(p.oid), '\\s+', ' ', 'g'), 1200)
    ),
    E'\\n---\\n'
  )
  into v_definition
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and p.prosecdef
    and has_function_privilege('authenticated', p.oid, 'EXECUTE')
    and not (
      position('auth.uid' in lower(pg_get_functiondef(p.oid))) > 0
      or position('learning_current_user_id' in lower(pg_get_functiondef(p.oid))) > 0
      or position('has_permission' in lower(pg_get_functiondef(p.oid))) > 0
      or position('is_organization_member' in lower(pg_get_functiondef(p.oid))) > 0
      or position('learning_can_manage_academic_records' in lower(pg_get_functiondef(p.oid))) > 0
      or position('learning_teacher_can' in lower(pg_get_functiondef(p.oid))) > 0
      or position('learning_school_admin_can_view_user' in lower(pg_get_functiondef(p.oid))) > 0
    );

  if v_definition is not null then
    raise exception 'Authenticated SECURITY DEFINER functions need caller-bound authorization review: %', v_definition;
  end if;

  -- The gradebook advisory-lock helper is an internal implementation detail.
  -- SECURITY DEFINER gradebook RPCs invoke it as their owner; API roles must not
  -- be able to call it directly with arbitrary lock keys.
  if (select p.prosecdef from pg_proc p
      where p.oid = 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)'::regprocedure)
     or has_function_privilege('anon', 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'Gradebook scope lock must be invoker-security and unavailable to API roles';
  end if;

  -- Exposed views must opt into invoker permissions so they cannot silently
  -- bypass the underlying tables' RLS policies.
  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'v'
      and (
        has_table_privilege('anon', c.oid, 'SELECT')
        or has_table_privilege('authenticated', c.oid, 'SELECT')
      )
      and not coalesce(c.reloptions, array[]::text[]) @> array['security_invoker=true']
  ) then
    raise exception 'An API-exposed public view does not use security_invoker=true';
  end if;

  -- Authorization policies must not trust user-editable JWT user_metadata.
  if exists (
    select 1
    from pg_policies
    where schemaname in ('public', 'storage')
      and (
        position('user_metadata' in lower(coalesce(qual, '') || ' ' || coalesce(with_check, ''))) > 0
        or position('raw_user_meta_data' in lower(coalesce(qual, '') || ' ' || coalesce(with_check, ''))) > 0
      )
  ) then
    raise exception 'An RLS policy uses user-editable JWT metadata for authorization';
  end if;

  -- Broad SELECT policies are permitted only for authenticated access to
  -- global curriculum/reference catalogs and the permission-code catalog.
  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and qual = 'true'
      and not (
        cmd = 'SELECT'
        and not ('anon' = any(roles))
        and not ('public' = any(roles))
        and (
          (tablename = 'learning_countries' and policyname = 'learning_countries_read')
          or (tablename = 'learning_curricula' and policyname = 'learning_curricula_read')
          or (tablename = 'learning_curriculum_subjects' and policyname = 'learning_curriculum_subjects_read')
          or (tablename = 'learning_education_systems' and policyname = 'learning_education_systems_read')
          or (tablename = 'learning_grade_levels' and policyname = 'learning_grade_levels_read')
          or (tablename = 'learning_objective_alignments' and policyname = 'learning_objective_alignments_read')
          or (tablename = 'learning_objective_prerequisites' and policyname = 'learning_objective_prerequisites_read')
          or (tablename = 'learning_objectives' and policyname = 'learning_objectives_read')
          or (tablename = 'learning_skills' and policyname = 'learning_skills_read')
          or (tablename = 'learning_subjects' and policyname = 'learning_subjects_read')
          or (tablename = 'learning_topics' and policyname = 'learning_topics_read')
          or (tablename = 'permissions' and policyname = 'authenticated_users_can_read_permissions')
        )
      )
  ) then
    raise exception 'A broad-true policy must be an allowlisted authenticated SELECT policy';
  end if;

  -- No API policy may grant unconditional INSERT/UPDATE access through a
  -- true WITH CHECK expression. This catches write policies separately from
  -- the SELECT visibility allowlist above.
  if exists (
    select 1
    from pg_policies
    where schemaname in ('public', 'storage')
      and with_check = 'true'
  ) then
    raise exception 'An RLS policy contains an unconditional true WITH CHECK expression';
  end if;
end;
$learning_production_security_baseline$;


-- Pin the exact privileges of helpers hardened by the current security batch.
do $learning_helper_privilege_contract$
declare
  v_config text[];
  v_is_definer boolean;
begin
  select p.proconfig, p.prosecdef into v_config, v_is_definer
  from pg_proc p
  where p.oid = 'private.enforce_learning_project_submission_file_limit()'::regprocedure;
  if not coalesce(v_config, array[]::text[]) @> array['search_path=""'] then
    raise exception 'Project submission trigger helper must pin an empty search_path';
  end if;
  if has_function_privilege('anon', 'private.enforce_learning_project_submission_file_limit()', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.enforce_learning_project_submission_file_limit()', 'EXECUTE') then
    raise exception 'Project submission trigger helper must not be directly executable by API roles';
  end if;

  select p.proconfig into v_config
  from pg_proc p
  where p.oid = 'private.learning_assignment_target_assignment_matches_org(uuid,uuid)'::regprocedure;
  if not coalesce(v_config, array[]::text[]) @> array['search_path=""'] then
    raise exception 'Assignment target organization helper must pin an empty search_path';
  end if;
  if has_function_privilege('anon', 'private.learning_assignment_target_assignment_matches_org(uuid,uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'private.learning_assignment_target_assignment_matches_org(uuid,uuid)', 'EXECUTE') then
    raise exception 'Assignment target organization helper must be available only to authenticated policy evaluation';
  end if;

  select p.proconfig, p.prosecdef into v_config, v_is_definer
  from pg_proc p
  where p.oid = 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)'::regprocedure;
  if not coalesce(v_config, array[]::text[]) @> array['search_path=""'] then
    raise exception 'Gradebook lock helper must pin an empty search_path';
  end if;
  if v_is_definer then
    raise exception 'Gradebook lock helper must use invoker security';
  end if;
  if has_function_privilege('anon', 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.learning_lock_gradebook_scope(uuid,uuid,uuid)', 'EXECUTE') then
    raise exception 'Gradebook lock helper must be executable only by service_role among API roles';
  end if;
end;
$learning_helper_privilege_contract$;


-- Verify private project-evidence storage configuration and exact API policy surface.
do $learning_storage_security_contract$
declare
  v_public boolean;
  v_file_size_limit bigint;
  v_allowed_mime_types text[];
  v_policy_count integer;
begin
  select b.public, b.file_size_limit, b.allowed_mime_types
    into v_public, v_file_size_limit, v_allowed_mime_types
  from storage.buckets b
  where b.id = 'learning-project-submissions';

  if not found then
    raise exception 'Private Learning project-evidence bucket is missing';
  end if;
  if v_public is distinct from false then
    raise exception 'Learning project-evidence bucket must remain private';
  end if;
  if v_file_size_limit is distinct from 15728640 then
    raise exception 'Learning project-evidence bucket must enforce the 15 MiB file limit';
  end if;
  if cardinality(v_allowed_mime_types) <> 9
     or not (v_allowed_mime_types @> array[
       'application/pdf',
       'image/png',
       'image/jpeg',
       'image/webp',
       'text/plain',
       'application/zip',
       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
       'application/vnd.openxmlformats-officedocument.presentationml.presentation',
       'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
     ]::text[]) then
    raise exception 'Learning project-evidence bucket MIME allow-list has drifted';
  end if;

  if not exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'storage'
      and c.relname = 'objects'
      and c.relrowsecurity
  ) then
    raise exception 'Storage objects must keep row-level security enabled';
  end if;

  select count(*) into v_policy_count
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname in (
      'learning_project_submissions_student_insert',
      'learning_project_submissions_select',
      'learning_project_submissions_student_delete'
    )
    and 'authenticated' = any(roles)
    and not ('anon' = any(roles))
    and not ('public' = any(roles));

  if v_policy_count <> 3 then
    raise exception 'Project-evidence storage policies must be restricted to authenticated users';
  end if;

  if exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'learning_project_submissions%'
      and cmd = 'UPDATE'
  ) then
    raise exception 'Project-evidence storage must not expose direct object updates';
  end if;

  if exists (
    select 1
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname in (
        'learning_project_submissions_student_insert',
        'learning_project_submissions_select',
        'learning_project_submissions_student_delete'
      )
      and ('anon' = any(roles) or 'public' = any(roles))
  ) then
    raise exception 'Anonymous or PUBLIC role has project-evidence storage policy access';
  end if;
end;
$learning_storage_security_contract$;

-- The general tenant and organization helpers are SECURITY DEFINER because
-- they resolve the caller's tenant/membership through protected tables.
-- Their object references are schema-qualified, so an empty search_path is
-- both safe and sufficient.
do $tenant_helper_search_path_contract$
declare
  v_config text[];
begin
  select proconfig into v_config
  from pg_proc
  where oid = 'public.get_current_user_tenant_id()'::regprocedure;
  if not coalesce(v_config, array[]::text[]) @> array['search_path=""'] then
    raise exception 'get_current_user_tenant_id must use an empty search_path';
  end if;

  select proconfig into v_config
  from pg_proc
  where oid = 'public.is_organization_member(uuid)'::regprocedure;
  if not coalesce(v_config, array[]::text[]) @> array['search_path=""'] then
    raise exception 'is_organization_member must use an empty search_path';
  end if;

  if has_function_privilege('anon', 'public.get_current_user_tenant_id()', 'EXECUTE')
     or has_function_privilege('anon', 'public.is_organization_member(uuid)', 'EXECUTE') then
    raise exception 'Anonymous callers must not execute tenant authorization helpers';
  end if;
end;
$tenant_helper_search_path_contract$;
