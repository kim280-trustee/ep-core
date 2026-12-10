-- Follow-up security hardening for manual assessment submission.
-- The original 20261117090000 migration remains immutable. This migration
-- revalidates the student's active organization enrollment before either
-- automatic evaluation or the manual-review submission path.

create or replace function public.submit_learning_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_student_user_id uuid;
  v_tenant_id uuid;
  v_organization_id uuid;
  v_status text;
  v_result jsonb;
  v_score numeric(10,2);
  v_max_score numeric(10,2);
  v_percentage numeric(7,4);
  v_result_id uuid;
begin
  if v_auth_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select u.id into v_student_user_id
  from public.users u
  where u.auth_user_id = v_auth_user_id;

  if v_student_user_id is null then
    raise exception 'Authenticated application user was not found';
  end if;

  select a.status, a.tenant_id, a.organization_id
    into v_status, v_tenant_id, v_organization_id
  from public.learning_attempts a
  where a.id = p_attempt_id
    and a.student_user_id = v_student_user_id
  for update;

  if not found then
    raise exception 'Assessment attempt was not found or is not owned by this student';
  end if;

  -- Revalidate active enrollment before either automatic evaluation or the
  -- manual-review path. The earlier guarded evaluator is not sufficient here:
  -- manual submissions do not call it.
  perform 1
  from public.organizations o
  join public.learning_class_memberships cm
    on cm.organization_id = o.id
   and cm.tenant_id = o.tenant_id
   and cm.user_id = v_student_user_id
   and cm.membership_type = 'student'
   and cm.status = 'active'
  where o.tenant_id = v_tenant_id
    and o.status = 'active'
    and (v_organization_id is null or o.id = v_organization_id)
  for share of o, cm;

  if not found then
    raise exception 'An active student enrollment in this organization is required';
  end if;

  if v_status = 'evaluated' then
    return jsonb_build_object('attempt_id', p_attempt_id, 'status', 'evaluated');
  end if;

  begin
    v_result := public.submit_learning_attempt_auto_v1(p_attempt_id);
    return v_result;
  exception when raise_exception then
    if sqlerrm <> 'No automatically evaluable questions were found' then
      raise;
    end if;
  end;

  -- The original function's exception rolled back its sub-block. Mark the
  -- manual responses pending and leave the attempt awaiting teacher review.
  update public.learning_attempt_answers aa
  set evaluation_status = 'pending',
      is_correct = null,
      awarded_points = null,
      evaluated_at = null,
      updated_at = now()
  from public.learning_assessment_questions aq
  join public.learning_question_versions qv on qv.id = aq.question_version_id
  join public.learning_questions q on q.id = qv.question_id
  join public.learning_question_evaluation_keys ek on ek.question_version_id = qv.id
  where aa.attempt_id = p_attempt_id
    and aa.assessment_question_id = aq.id
    and q.question_type = 'short_answer'
    and ek.scoring_rules->>'method' = 'manual_review';

  update public.learning_attempts
  set status = 'evaluating',
      submitted_at = coalesce(submitted_at, now()),
      updated_at = now()
  where id = p_attempt_id;

  -- If the student submitted no written responses (for example, every manual
  -- question was optional and left blank), there is nothing for a teacher to
  -- mark. Finalize the empty submission rather than leaving it in review.
  if not exists (
    select 1
    from public.learning_attempt_answers aa
    join public.learning_assessment_questions aq on aq.id = aa.assessment_question_id
    join public.learning_question_versions qv on qv.id = aq.question_version_id
    join public.learning_questions q on q.id = qv.question_id
    join public.learning_question_evaluation_keys ek on ek.question_version_id = qv.id
    where aa.attempt_id = p_attempt_id
      and q.question_type = 'short_answer'
      and ek.scoring_rules->>'method' = 'manual_review'
      and aa.evaluation_status = 'pending'
  ) then
    select
      coalesce(sum(coalesce(aa.awarded_points, 0)), 0),
      coalesce(sum(aq.points) filter (where aa.id is not null or aq.required), 0)
    into v_score, v_max_score
    from public.learning_assessment_questions aq
    left join public.learning_attempt_answers aa
      on aa.attempt_id = p_attempt_id
     and aa.assessment_question_id = aq.id
    where aq.assessment_id = (
      select assessment_id from public.learning_attempts where id = p_attempt_id
    );

    v_percentage := case when v_max_score > 0
      then round((v_score / v_max_score) * 100, 4) else 0 end;

    insert into public.learning_assessment_results (
      attempt_id, student_user_id, organization_id, score, max_score,
      percentage, passed, evaluated_at, summary
    )
    select
      a.id, a.student_user_id, a.organization_id, v_score, v_max_score,
      v_percentage, v_percentage >= 60, now(),
      jsonb_build_object('evaluation', 'automatic', 'note', 'No responses required manual review')
    from public.learning_attempts a
    where a.id = p_attempt_id
    on conflict (attempt_id) do update
    set score = excluded.score,
        max_score = excluded.max_score,
        percentage = excluded.percentage,
        passed = excluded.passed,
        evaluated_at = excluded.evaluated_at,
        summary = excluded.summary,
        updated_at = now()
    returning id into v_result_id;

    update public.learning_attempts
    set status = 'evaluated',
        score = v_score,
        max_score = v_max_score,
        percentage = v_percentage,
        updated_at = now()
    where id = p_attempt_id;

    return jsonb_build_object(
      'attempt_id', p_attempt_id,
      'result_id', v_result_id,
      'status', 'evaluated',
      'score', v_score,
      'max_score', v_max_score,
      'percentage', v_percentage
    );
  end if;

  return jsonb_build_object(
    'attempt_id', p_attempt_id,
    'status', 'evaluating',
    'message', 'Submitted for teacher review'
  );
end;
$function$;

revoke all on function public.submit_learning_attempt(uuid) from public, anon;
grant execute on function public.submit_learning_attempt(uuid) to authenticated;
