begin;

-- One transaction-scoped lock is shared by grade calculation, finalization and
-- every gradebook-entry mutation. It also works before a term-grade row exists.
create or replace function public.learning_lock_gradebook_scope(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_term_id is null or p_class_subject_id is null or p_student_user_id is null then
    raise exception 'A complete gradebook scope is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_term_id::text || ':' || p_class_subject_id::text || ':' || p_student_user_id::text,
      0
    )
  );
end;
$function$;

revoke all on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) from public, anon;
grant execute on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) to authenticated, service_role;

-- Lock both scopes for a moved row in deterministic order. Existing finalized
-- grade protection remains in the separate guard trigger.
create or replace function public.learning_lock_gradebook_entry_scope()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_old_key text;
  v_new_key text;
begin
  if tg_op = 'INSERT' then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    return old;
  end if;

  v_old_key := old.term_id::text || ':' || old.class_subject_id::text || ':' || old.student_user_id::text;
  v_new_key := new.term_id::text || ':' || new.class_subject_id::text || ':' || new.student_user_id::text;

  if v_old_key = v_new_key then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  elsif v_old_key < v_new_key then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  else
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_lock_gradebook_entry_scope() from public, anon, authenticated;

drop trigger if exists learning_gradebook_scope_lock on public.learning_gradebook_entries;
create trigger learning_gradebook_scope_lock
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_lock_gradebook_entry_scope();

-- Keep both the source and destination grade scopes immutable after finalization.
-- The scope-lock trigger runs first, so these checks cannot race with finalize.
create or replace function public.learning_guard_finalized_gradebook_entry_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'Gradebook records must be changed through the audited gradebook RPC workflow.';
  end if;

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.learning_term_grades grade
      where grade.tenant_id = new.tenant_id
        and grade.organization_id = new.organization_id
        and grade.term_id = new.term_id
        and grade.class_subject_id = new.class_subject_id
        and grade.student_user_id = new.student_user_id
        and grade.status = 'finalized'
    ) then
      raise exception 'The term grade is finalized. Reopen it with an audit reason before adding a gradebook record.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = old.tenant_id
      and grade.organization_id = old.organization_id
      and grade.term_id = old.term_id
      and grade.class_subject_id = old.class_subject_id
      and grade.student_user_id = old.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The source term grade is finalized. Reopen it with an audit reason before changing or deleting this gradebook record.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = new.tenant_id
      and grade.organization_id = new.organization_id
      and grade.term_id = new.term_id
      and grade.class_subject_id = new.class_subject_id
      and grade.student_user_id = new.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The destination term grade is finalized. Reopen it with an audit reason before moving this gradebook record.';
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_guard_finalized_gradebook_entry_mutation() from public, anon, authenticated;

drop trigger if exists learning_guard_finalized_gradebook_entry_update on public.learning_gradebook_entries;
drop trigger if exists learning_guard_finalized_gradebook_entry_mutation on public.learning_gradebook_entries;
create trigger learning_guard_finalized_gradebook_entry_mutation
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_finalized_gradebook_entry_mutation();

-- Assessment results already referenced by gradebook rows must not disappear.
-- Abort with an actionable error rather than silently discarding orphans.
do $function$
declare
  v_orphan_count bigint;
begin
  select count(*) into v_orphan_count
  from public.learning_gradebook_entries e
  left join public.learning_assessment_results r on r.id = e.assessment_result_id
  where e.assessment_result_id is not null and r.id is null;

  if v_orphan_count > 0 then
    raise exception
      'Cannot add assessment-result retention constraint: % gradebook row(s) reference missing assessment results. Repair these records before retrying.',
      v_orphan_count;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_gradebook_entries'::regclass
      and conname = 'learning_gradebook_entry_assessment_result_fk'
  ) then
    alter table public.learning_gradebook_entries
      add constraint learning_gradebook_entry_assessment_result_fk
      foreign key (assessment_result_id)
      references public.learning_assessment_results(id)
      on update restrict
      on delete restrict;
  end if;
end;
$function$;

-- Preserve the source identity of an assessment-backed gradebook row.
create or replace function public.learning_guard_assessment_result_gradebook_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and old.assessment_result_id is not null and (
    new.assessment_result_id is distinct from old.assessment_result_id
    or new.attempt_id is distinct from old.attempt_id
    or new.assessment_id is distinct from old.assessment_id
    or new.student_user_id is distinct from old.student_user_id
    or new.organization_id is distinct from old.organization_id
  ) then
    raise exception 'Assessment-result provenance is immutable; correct the source assessment result instead';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_gradebook_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_gradebook_identity on public.learning_gradebook_entries;
create trigger learning_guard_assessment_result_gradebook_identity
before update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_assessment_result_gradebook_identity();

-- Assessment-result identity is source provenance and must never be reassigned.
-- Score/evaluation fields remain updateable so legitimate re-evaluation can sync.
create or replace function public.learning_guard_assessment_result_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.id is distinct from old.id
     or new.attempt_id is distinct from old.attempt_id
     or new.student_user_id is distinct from old.student_user_id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Assessment-result identity is immutable; create a new result for a different attempt or student';
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_identity on public.learning_assessment_results;
create trigger learning_guard_assessment_result_identity
before update of id, attempt_id, student_user_id, organization_id
on public.learning_assessment_results
for each row execute function public.learning_guard_assessment_result_identity();

-- Recalculate from a serialized snapshot. Preserve an active manual score
-- override, and derive its letter grade from the override score unless an
-- explicit override letter is present.
create or replace function public.calculate_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_tenant_id uuid;
  v_organization_id uuid;
  v_class_group_id uuid;
  v_grade_id uuid;
  v_existing_status text;
  v_override_score numeric;
  v_override_grade text;
  v_override_reason text;
  v_entry_count integer;
  v_total_weight numeric;
  v_calculated_score numeric;
  v_applied_score numeric;
  v_calculated_letter_grade text;
  v_letter_grade text;
  v_calculation jsonb;
  v_entry_snapshot jsonb;
  v_included_entry_snapshot jsonb;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_grade_scale_rules jsonb;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id, u.tenant_id into v_current_user_id, v_tenant_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.class_group_id, cs.grading_method, cs.grade_scale_id
    into v_organization_id, v_class_group_id, v_grading_method, v_grade_scale_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or is inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is not an active member of the selected class'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select tg.id, tg.status, tg.override_score, tg.override_grade, tg.override_reason
    into v_grade_id, v_existing_status, v_override_score, v_override_grade, v_override_reason
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if v_existing_status = 'finalized' then raise exception 'The term grade is already finalized'; end if;

  select count(*) filter (where e.included_in_grade)::integer,
         coalesce(sum(e.weight) filter (where e.included_in_grade), 0)
    into v_entry_count, v_total_weight
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  if v_entry_count = 0 then raise exception 'No included gradebook scores exist for this student'; end if;

  if coalesce(v_grading_method, 'weighted_percentage') = 'points_total' then
    select round(100 * sum(e.score) / nullif(sum(e.max_score), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  else
    if v_total_weight <= 0 then raise exception 'Included gradebook weights must be greater than zero'; end if;
    select round(sum(e.percentage * e.weight) / nullif(sum(e.weight), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  select r.label into v_calculated_letter_grade
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id
    and v_calculated_score between r.min_percentage and r.max_percentage
  order by r.sequence_no, r.min_percentage desc
  limit 1;

  v_applied_score := coalesce(v_override_score, v_calculated_score);

  if nullif(btrim(coalesce(v_override_grade, '')), '') is not null then
    v_letter_grade := btrim(v_override_grade);
  else
    select r.label into v_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_applied_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_included_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id
    and e.included_in_grade;

  v_calculation := jsonb_build_object(
    'method', coalesce(v_grading_method, 'weighted_percentage'),
    'gradeScaleId', v_grade_scale_id,
    'gradeScaleRules', v_grade_scale_rules,
    'entryCount', v_entry_count,
    'totalWeight', v_total_weight,
    'calculatedScore', v_calculated_score,
    'calculatedLetterGrade', v_calculated_letter_grade,
    'appliedScore', v_applied_score,
    'letterGrade', v_letter_grade,
    'overrideScore', v_override_score,
    'overrideGrade', v_override_grade,
    'overrideReason', v_override_reason,
    'calculatedAt', now(),
    'entries', v_included_entry_snapshot,
    'allEntries', v_entry_snapshot
  );

  insert into public.learning_term_grades (
    tenant_id, organization_id, term_id, class_group_id, class_subject_id,
    student_user_id, score, letter_grade, status, calculation
  ) values (
    v_tenant_id, v_organization_id, p_term_id, v_class_group_id, p_class_subject_id,
    p_student_user_id, v_applied_score, v_letter_grade, 'draft', v_calculation
  )
  on conflict (term_id, class_subject_id, student_user_id)
  do update set
    score = excluded.score,
    letter_grade = excluded.letter_grade,
    calculation = excluded.calculation,
    updated_at = now()
  where public.learning_term_grades.status <> 'finalized'
  returning id into v_grade_id;

  if v_grade_id is null then
    raise exception 'The term grade was finalized during calculation; no changes were saved';
  end if;

  return v_grade_id;
end;
$function$;

revoke all on function public.calculate_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.calculate_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Finalization uses the same lock as calculation and all entry writes, then
-- compares the complete current entry snapshot before recording history.
create or replace function public.finalize_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_organization_id uuid;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_class_group_id uuid;
  v_grade_scale_rules jsonb;
  v_current_grade_scale_rules jsonb;
  v_grade public.learning_term_grades%rowtype;
  v_current_entries jsonb;
  v_expected_score numeric;
  v_expected_letter_grade text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id into v_current_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.grading_method, cs.grade_scale_id, cs.class_group_id
    into v_organization_id, v_grading_method, v_grade_scale_id, v_class_group_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Calculate the term grade before finalizing it'; end if;
  if v_grade.organization_id is distinct from v_organization_id
     or v_grade.class_group_id is distinct from v_class_group_id then
    raise exception 'Term grade organization or class does not match the active class subject';
  end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is no longer an active member of the selected class'; end if;
  if v_grade.status = 'finalized' then return v_grade.id; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_current_entries
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_current_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  if v_grade.calculation->'allEntries' is distinct from v_current_entries
     or v_grade.calculation->>'method' is distinct from coalesce(v_grading_method, 'weighted_percentage')
     or v_grade.calculation->>'gradeScaleId' is distinct from v_grade_scale_id::text
     or v_grade.calculation->'gradeScaleRules' is distinct from v_current_grade_scale_rules then
    raise exception 'Gradebook data changed after calculation. Recalculate this student grade before finalizing.';
  end if;

  if v_grade.calculation->>'calculatedScore' is null then
    raise exception 'The saved calculation is incomplete. Recalculate before finalizing.';
  end if;

  v_expected_score := coalesce(v_grade.override_score, (v_grade.calculation->>'calculatedScore')::numeric);

  if v_grade.override_grade is not null and btrim(v_grade.override_grade) <> '' then
    v_expected_letter_grade := btrim(v_grade.override_grade);
  else
    select r.label into v_expected_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_expected_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  if v_grade.score is distinct from v_expected_score
     or v_grade.letter_grade is distinct from v_expected_letter_grade then
    raise exception 'Saved score or letter grade is inconsistent with its calculation and overrides. Recalculate before finalizing.';
  end if;

  insert into public.learning_term_grade_history (
    term_grade_id, organization_id, term_id, class_subject_id, student_user_id,
    score, letter_grade, calculation, status, finalized_at, finalized_by, snapshot_reason
  ) values (
    v_grade.id, v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.score, v_grade.letter_grade, v_grade.calculation,
    'finalized', now(), v_current_user_id, 'term_finalized'
  );

  update public.learning_term_grades
  set status = 'finalized',
      finalized_at = now(),
      finalized_by = v_current_user_id,
      updated_at = now()
  where id = v_grade.id and status = 'draft';

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id, term_grade_id,
    action, before_data, after_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'finalize_term_grade',
    to_jsonb(v_grade),
    (select to_jsonb(g) from public.learning_term_grades g where g.id = v_grade.id),
    'term finalized', v_current_user_id
  );

  return v_grade.id;
end;
$function$;

revoke all on function public.finalize_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.finalize_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Require an audit reason on both manual-entry mutation RPCs. Existing client
-- argument signatures are unchanged, so deployed callers remain compatible.
create or replace function public.update_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_title text,
  p_score numeric,
  p_max_score numeric,
  p_category_id uuid default null,
  p_status text default 'graded',
  p_comment text default null,
  p_late boolean default false,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
  v_weight numeric := 1;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when editing a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;

begin;

-- One transaction-scoped lock is shared by grade calculation, finalization and
-- every gradebook-entry mutation. It also works before a term-grade row exists.
create or replace function public.learning_lock_gradebook_scope(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_term_id is null or p_class_subject_id is null or p_student_user_id is null then
    raise exception 'A complete gradebook scope is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_term_id::text || ':' || p_class_subject_id::text || ':' || p_student_user_id::text,
      0
    )
  );
end;
$function$;

revoke all on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) from public, anon;
grant execute on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) to authenticated, service_role;

-- Lock both scopes for a moved row in deterministic order. Existing finalized
-- grade protection remains in the separate guard trigger.
create or replace function public.learning_lock_gradebook_entry_scope()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_old_key text;
  v_new_key text;
begin
  if tg_op = 'INSERT' then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    return old;
  end if;

  v_old_key := old.term_id::text || ':' || old.class_subject_id::text || ':' || old.student_user_id::text;
  v_new_key := new.term_id::text || ':' || new.class_subject_id::text || ':' || new.student_user_id::text;

  if v_old_key = v_new_key then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  elsif v_old_key < v_new_key then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  else
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_lock_gradebook_entry_scope() from public, anon, authenticated;

drop trigger if exists learning_gradebook_scope_lock on public.learning_gradebook_entries;
create trigger learning_gradebook_scope_lock
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_lock_gradebook_entry_scope();

-- Keep both the source and destination grade scopes immutable after finalization.
-- The scope-lock trigger runs first, so these checks cannot race with finalize.
create or replace function public.learning_guard_finalized_gradebook_entry_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'Gradebook records must be changed through the audited gradebook RPC workflow.';
  end if;

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.learning_term_grades grade
      where grade.tenant_id = new.tenant_id
        and grade.organization_id = new.organization_id
        and grade.term_id = new.term_id
        and grade.class_subject_id = new.class_subject_id
        and grade.student_user_id = new.student_user_id
        and grade.status = 'finalized'
    ) then
      raise exception 'The term grade is finalized. Reopen it with an audit reason before adding a gradebook record.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = old.tenant_id
      and grade.organization_id = old.organization_id
      and grade.term_id = old.term_id
      and grade.class_subject_id = old.class_subject_id
      and grade.student_user_id = old.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The source term grade is finalized. Reopen it with an audit reason before changing or deleting this gradebook record.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = new.tenant_id
      and grade.organization_id = new.organization_id
      and grade.term_id = new.term_id
      and grade.class_subject_id = new.class_subject_id
      and grade.student_user_id = new.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The destination term grade is finalized. Reopen it with an audit reason before moving this gradebook record.';
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_guard_finalized_gradebook_entry_mutation() from public, anon, authenticated;

drop trigger if exists learning_guard_finalized_gradebook_entry_update on public.learning_gradebook_entries;
drop trigger if exists learning_guard_finalized_gradebook_entry_mutation on public.learning_gradebook_entries;
create trigger learning_guard_finalized_gradebook_entry_mutation
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_finalized_gradebook_entry_mutation();

-- Assessment results already referenced by gradebook rows must not disappear.
-- Abort with an actionable error rather than silently discarding orphans.
do $function$
declare
  v_orphan_count bigint;
begin
  select count(*) into v_orphan_count
  from public.learning_gradebook_entries e
  left join public.learning_assessment_results r on r.id = e.assessment_result_id
  where e.assessment_result_id is not null and r.id is null;

  if v_orphan_count > 0 then
    raise exception
      'Cannot add assessment-result retention constraint: % gradebook row(s) reference missing assessment results. Repair these records before retrying.',
      v_orphan_count;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_gradebook_entries'::regclass
      and conname = 'learning_gradebook_entry_assessment_result_fk'
  ) then
    alter table public.learning_gradebook_entries
      add constraint learning_gradebook_entry_assessment_result_fk
      foreign key (assessment_result_id)
      references public.learning_assessment_results(id)
      on update restrict
      on delete restrict;
  end if;
end;
$function$;

-- Preserve the source identity of an assessment-backed gradebook row.
create or replace function public.learning_guard_assessment_result_gradebook_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and old.assessment_result_id is not null and (
    new.assessment_result_id is distinct from old.assessment_result_id
    or new.attempt_id is distinct from old.attempt_id
    or new.assessment_id is distinct from old.assessment_id
    or new.student_user_id is distinct from old.student_user_id
    or new.organization_id is distinct from old.organization_id
  ) then
    raise exception 'Assessment-result provenance is immutable; correct the source assessment result instead';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_gradebook_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_gradebook_identity on public.learning_gradebook_entries;
create trigger learning_guard_assessment_result_gradebook_identity
before update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_assessment_result_gradebook_identity();

-- Assessment-result identity is source provenance and must never be reassigned.
-- Score/evaluation fields remain updateable so legitimate re-evaluation can sync.
create or replace function public.learning_guard_assessment_result_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.id is distinct from old.id
     or new.attempt_id is distinct from old.attempt_id
     or new.student_user_id is distinct from old.student_user_id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Assessment-result identity is immutable; create a new result for a different attempt or student';
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_identity on public.learning_assessment_results;
create trigger learning_guard_assessment_result_identity
before update of id, attempt_id, student_user_id, organization_id
on public.learning_assessment_results
for each row execute function public.learning_guard_assessment_result_identity();

-- Recalculate from a serialized snapshot. Preserve an active manual score
-- override, and derive its letter grade from the override score unless an
-- explicit override letter is present.
create or replace function public.calculate_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_tenant_id uuid;
  v_organization_id uuid;
  v_class_group_id uuid;
  v_grade_id uuid;
  v_existing_status text;
  v_override_score numeric;
  v_override_grade text;
  v_override_reason text;
  v_entry_count integer;
  v_total_weight numeric;
  v_calculated_score numeric;
  v_applied_score numeric;
  v_calculated_letter_grade text;
  v_letter_grade text;
  v_calculation jsonb;
  v_entry_snapshot jsonb;
  v_included_entry_snapshot jsonb;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_grade_scale_rules jsonb;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id, u.tenant_id into v_current_user_id, v_tenant_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.class_group_id, cs.grading_method, cs.grade_scale_id
    into v_organization_id, v_class_group_id, v_grading_method, v_grade_scale_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or is inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is not an active member of the selected class'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select tg.id, tg.status, tg.override_score, tg.override_grade, tg.override_reason
    into v_grade_id, v_existing_status, v_override_score, v_override_grade, v_override_reason
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if v_existing_status = 'finalized' then raise exception 'The term grade is already finalized'; end if;

  select count(*) filter (where e.included_in_grade)::integer,
         coalesce(sum(e.weight) filter (where e.included_in_grade), 0)
    into v_entry_count, v_total_weight
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  if v_entry_count = 0 then raise exception 'No included gradebook scores exist for this student'; end if;

  if coalesce(v_grading_method, 'weighted_percentage') = 'points_total' then
    select round(100 * sum(e.score) / nullif(sum(e.max_score), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  else
    if v_total_weight <= 0 then raise exception 'Included gradebook weights must be greater than zero'; end if;
    select round(sum(e.percentage * e.weight) / nullif(sum(e.weight), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  select r.label into v_calculated_letter_grade
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id
    and v_calculated_score between r.min_percentage and r.max_percentage
  order by r.sequence_no, r.min_percentage desc
  limit 1;

  v_applied_score := coalesce(v_override_score, v_calculated_score);

  if nullif(btrim(coalesce(v_override_grade, '')), '') is not null then
    v_letter_grade := btrim(v_override_grade);
  else
    select r.label into v_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_applied_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_included_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id
    and e.included_in_grade;

  v_calculation := jsonb_build_object(
    'method', coalesce(v_grading_method, 'weighted_percentage'),
    'gradeScaleId', v_grade_scale_id,
    'gradeScaleRules', v_grade_scale_rules,
    'entryCount', v_entry_count,
    'totalWeight', v_total_weight,
    'calculatedScore', v_calculated_score,
    'calculatedLetterGrade', v_calculated_letter_grade,
    'appliedScore', v_applied_score,
    'letterGrade', v_letter_grade,
    'overrideScore', v_override_score,
    'overrideGrade', v_override_grade,
    'overrideReason', v_override_reason,
    'calculatedAt', now(),
    'entries', v_included_entry_snapshot,
    'allEntries', v_entry_snapshot
  );

  insert into public.learning_term_grades (
    tenant_id, organization_id, term_id, class_group_id, class_subject_id,
    student_user_id, score, letter_grade, status, calculation
  ) values (
    v_tenant_id, v_organization_id, p_term_id, v_class_group_id, p_class_subject_id,
    p_student_user_id, v_applied_score, v_letter_grade, 'draft', v_calculation
  )
  on conflict (term_id, class_subject_id, student_user_id)
  do update set
    score = excluded.score,
    letter_grade = excluded.letter_grade,
    calculation = excluded.calculation,
    updated_at = now()
  where public.learning_term_grades.status <> 'finalized'
  returning id into v_grade_id;

  if v_grade_id is null then
    raise exception 'The term grade was finalized during calculation; no changes were saved';
  end if;

  return v_grade_id;
end;
$function$;

revoke all on function public.calculate_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.calculate_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Finalization uses the same lock as calculation and all entry writes, then
-- compares the complete current entry snapshot before recording history.
create or replace function public.finalize_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_organization_id uuid;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_class_group_id uuid;
  v_grade_scale_rules jsonb;
  v_current_grade_scale_rules jsonb;
  v_grade public.learning_term_grades%rowtype;
  v_current_entries jsonb;
  v_expected_score numeric;
  v_expected_letter_grade text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id into v_current_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.grading_method, cs.grade_scale_id, cs.class_group_id
    into v_organization_id, v_grading_method, v_grade_scale_id, v_class_group_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Calculate the term grade before finalizing it'; end if;
  if v_grade.organization_id is distinct from v_organization_id
     or v_grade.class_group_id is distinct from v_class_group_id then
    raise exception 'Term grade organization or class does not match the active class subject';
  end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is no longer an active member of the selected class'; end if;
  if v_grade.status = 'finalized' then return v_grade.id; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_current_entries
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_current_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  if v_grade.calculation->'allEntries' is distinct from v_current_entries
     or v_grade.calculation->>'method' is distinct from coalesce(v_grading_method, 'weighted_percentage')
     or v_grade.calculation->>'gradeScaleId' is distinct from v_grade_scale_id::text
     or v_grade.calculation->'gradeScaleRules' is distinct from v_current_grade_scale_rules then
    raise exception 'Gradebook data changed after calculation. Recalculate this student grade before finalizing.';
  end if;

  if v_grade.calculation->>'calculatedScore' is null then
    raise exception 'The saved calculation is incomplete. Recalculate before finalizing.';
  end if;

  v_expected_score := coalesce(v_grade.override_score, (v_grade.calculation->>'calculatedScore')::numeric);

  if v_grade.override_grade is not null and btrim(v_grade.override_grade) <> '' then
    v_expected_letter_grade := btrim(v_grade.override_grade);
  else
    select r.label into v_expected_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_expected_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  if v_grade.score is distinct from v_expected_score
     or v_grade.letter_grade is distinct from v_expected_letter_grade then
    raise exception 'Saved score or letter grade is inconsistent with its calculation and overrides. Recalculate before finalizing.';
  end if;

  insert into public.learning_term_grade_history (
    term_grade_id, organization_id, term_id, class_subject_id, student_user_id,
    score, letter_grade, calculation, status, finalized_at, finalized_by, snapshot_reason
  ) values (
    v_grade.id, v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.score, v_grade.letter_grade, v_grade.calculation,
    'finalized', now(), v_current_user_id, 'term_finalized'
  );

  update public.learning_term_grades
  set status = 'finalized',
      finalized_at = now(),
      finalized_by = v_current_user_id,
      updated_at = now()
  where id = v_grade.id and status = 'draft';

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id, term_grade_id,
    action, before_data, after_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'finalize_term_grade',
    to_jsonb(v_grade),
    (select to_jsonb(g) from public.learning_term_grades g where g.id = v_grade.id),
    'term finalized', v_current_user_id
  );

  return v_grade.id;
end;
$function$;

revoke all on function public.finalize_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.finalize_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Require an audit reason on both manual-entry mutation RPCs. Existing client
-- argument signatures are unchanged, so deployed callers remain compatible.
create or replace function public.update_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_title text,
  p_score numeric,
  p_max_score numeric,
  p_category_id uuid default null,
  p_status text default 'graded',
  p_comment text default null,
  p_late boolean default false,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
  v_weight numeric := 1;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when editing a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;


    raise exception 'You are not allowed to manage academic records for this organization';
  end if;

  perform public.learning_lock_gradebook_scope(v_entry.term_id, v_entry.class_subject_id, v_entry.student_user_id);

  select status into v_grade_status
  from public.learning_term_grades
  where term_id = v_entry.term_id
    and class_subject_id = v_entry.class_subject_id
    and student_user_id = v_entry.student_user_id
  limit 1;

  if v_grade_status = 'finalized' then raise exception 'The term grade is finalized. Reopen it before editing this score'; end if;
  if p_title is null or btrim(p_title) = '' then raise exception 'Score title is required'; end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Maximum score must be greater than zero'; end if;
  if p_score is null or p_score < 0 or p_score > p_max_score then
    raise exception 'Score must be between zero and the maximum score';
  end if;
  if p_status not in ('graded', 'missing', 'absent', 'excused', 'pending') then raise exception 'Invalid grade status'; end if;

  if p_category_id is not null then
    select default_weight into v_weight
    from public.learning_gradebook_categories
    where id = p_category_id
      and organization_id = v_entry.organization_id
      and status = 'active';
    if v_weight is null then raise exception 'Gradebook category was not found or is inactive'; end if;
  end if;

  update public.learning_gradebook_entries
  set title = btrim(p_title),
      score = p_score,
      max_score = p_max_score,
      category_id = p_category_id,
      weight = v_weight,
      status = p_status,
      comment = nullif(btrim(coalesce(p_comment, '')), ''),
      late = coalesce(p_late, false),
      included_in_grade = (p_status = 'graded'),
      updated_by = v_user,
      updated_at = now()
  where id = p_entry_id;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    gradebook_entry_id, action, before_data, after_data, reason, changed_by
  ) values (
    v_entry.organization_id, v_entry.term_id, v_entry.class_subject_id,
    v_entry.student_user_id, v_entry.id, 'update_entry', to_jsonb(v_entry),
    (select to_jsonb(e) from public.learning_gradebook_entries e where e.id = v_entry.id),
    btrim(p_reason), v_user
  );

  return p_entry_id;
end;
$function$;

create or replace function public.delete_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when deleting a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;

begin;

-- One transaction-scoped lock is shared by grade calculation, finalization and
-- every gradebook-entry mutation. It also works before a term-grade row exists.
create or replace function public.learning_lock_gradebook_scope(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_term_id is null or p_class_subject_id is null or p_student_user_id is null then
    raise exception 'A complete gradebook scope is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_term_id::text || ':' || p_class_subject_id::text || ':' || p_student_user_id::text,
      0
    )
  );
end;
$function$;

revoke all on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) from public, anon;
grant execute on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) to authenticated, service_role;

-- Lock both scopes for a moved row in deterministic order. Existing finalized
-- grade protection remains in the separate guard trigger.
create or replace function public.learning_lock_gradebook_entry_scope()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_old_key text;
  v_new_key text;
begin
  if tg_op = 'INSERT' then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    return old;
  end if;

  v_old_key := old.term_id::text || ':' || old.class_subject_id::text || ':' || old.student_user_id::text;
  v_new_key := new.term_id::text || ':' || new.class_subject_id::text || ':' || new.student_user_id::text;

  if v_old_key = v_new_key then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  elsif v_old_key < v_new_key then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  else
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_lock_gradebook_entry_scope() from public, anon, authenticated;

drop trigger if exists learning_gradebook_scope_lock on public.learning_gradebook_entries;
create trigger learning_gradebook_scope_lock
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_lock_gradebook_entry_scope();

-- Keep both the source and destination grade scopes immutable after finalization.
-- The scope-lock trigger runs first, so these checks cannot race with finalize.
create or replace function public.learning_guard_finalized_gradebook_entry_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'Gradebook records must be changed through the audited gradebook RPC workflow.';
  end if;

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.learning_term_grades grade
      where grade.tenant_id = new.tenant_id
        and grade.organization_id = new.organization_id
        and grade.term_id = new.term_id
        and grade.class_subject_id = new.class_subject_id
        and grade.student_user_id = new.student_user_id
        and grade.status = 'finalized'
    ) then
      raise exception 'The term grade is finalized. Reopen it with an audit reason before adding a gradebook record.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = old.tenant_id
      and grade.organization_id = old.organization_id
      and grade.term_id = old.term_id
      and grade.class_subject_id = old.class_subject_id
      and grade.student_user_id = old.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The source term grade is finalized. Reopen it with an audit reason before changing or deleting this gradebook record.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = new.tenant_id
      and grade.organization_id = new.organization_id
      and grade.term_id = new.term_id
      and grade.class_subject_id = new.class_subject_id
      and grade.student_user_id = new.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The destination term grade is finalized. Reopen it with an audit reason before moving this gradebook record.';
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_guard_finalized_gradebook_entry_mutation() from public, anon, authenticated;

drop trigger if exists learning_guard_finalized_gradebook_entry_update on public.learning_gradebook_entries;
drop trigger if exists learning_guard_finalized_gradebook_entry_mutation on public.learning_gradebook_entries;
create trigger learning_guard_finalized_gradebook_entry_mutation
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_finalized_gradebook_entry_mutation();

-- Assessment results already referenced by gradebook rows must not disappear.
-- Abort with an actionable error rather than silently discarding orphans.
do $function$
declare
  v_orphan_count bigint;
begin
  select count(*) into v_orphan_count
  from public.learning_gradebook_entries e
  left join public.learning_assessment_results r on r.id = e.assessment_result_id
  where e.assessment_result_id is not null and r.id is null;

  if v_orphan_count > 0 then
    raise exception
      'Cannot add assessment-result retention constraint: % gradebook row(s) reference missing assessment results. Repair these records before retrying.',
      v_orphan_count;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_gradebook_entries'::regclass
      and conname = 'learning_gradebook_entry_assessment_result_fk'
  ) then
    alter table public.learning_gradebook_entries
      add constraint learning_gradebook_entry_assessment_result_fk
      foreign key (assessment_result_id)
      references public.learning_assessment_results(id)
      on update restrict
      on delete restrict;
  end if;
end;
$function$;

-- Preserve the source identity of an assessment-backed gradebook row.
create or replace function public.learning_guard_assessment_result_gradebook_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and old.assessment_result_id is not null and (
    new.assessment_result_id is distinct from old.assessment_result_id
    or new.attempt_id is distinct from old.attempt_id
    or new.assessment_id is distinct from old.assessment_id
    or new.student_user_id is distinct from old.student_user_id
    or new.organization_id is distinct from old.organization_id
  ) then
    raise exception 'Assessment-result provenance is immutable; correct the source assessment result instead';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_gradebook_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_gradebook_identity on public.learning_gradebook_entries;
create trigger learning_guard_assessment_result_gradebook_identity
before update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_assessment_result_gradebook_identity();

-- Assessment-result identity is source provenance and must never be reassigned.
-- Score/evaluation fields remain updateable so legitimate re-evaluation can sync.
create or replace function public.learning_guard_assessment_result_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.id is distinct from old.id
     or new.attempt_id is distinct from old.attempt_id
     or new.student_user_id is distinct from old.student_user_id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Assessment-result identity is immutable; create a new result for a different attempt or student';
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_identity on public.learning_assessment_results;
create trigger learning_guard_assessment_result_identity
before update of id, attempt_id, student_user_id, organization_id
on public.learning_assessment_results
for each row execute function public.learning_guard_assessment_result_identity();

-- Recalculate from a serialized snapshot. Preserve an active manual score
-- override, and derive its letter grade from the override score unless an
-- explicit override letter is present.
create or replace function public.calculate_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_tenant_id uuid;
  v_organization_id uuid;
  v_class_group_id uuid;
  v_grade_id uuid;
  v_existing_status text;
  v_override_score numeric;
  v_override_grade text;
  v_override_reason text;
  v_entry_count integer;
  v_total_weight numeric;
  v_calculated_score numeric;
  v_applied_score numeric;
  v_calculated_letter_grade text;
  v_letter_grade text;
  v_calculation jsonb;
  v_entry_snapshot jsonb;
  v_included_entry_snapshot jsonb;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_grade_scale_rules jsonb;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id, u.tenant_id into v_current_user_id, v_tenant_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.class_group_id, cs.grading_method, cs.grade_scale_id
    into v_organization_id, v_class_group_id, v_grading_method, v_grade_scale_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or is inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is not an active member of the selected class'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select tg.id, tg.status, tg.override_score, tg.override_grade, tg.override_reason
    into v_grade_id, v_existing_status, v_override_score, v_override_grade, v_override_reason
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if v_existing_status = 'finalized' then raise exception 'The term grade is already finalized'; end if;

  select count(*) filter (where e.included_in_grade)::integer,
         coalesce(sum(e.weight) filter (where e.included_in_grade), 0)
    into v_entry_count, v_total_weight
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  if v_entry_count = 0 then raise exception 'No included gradebook scores exist for this student'; end if;

  if coalesce(v_grading_method, 'weighted_percentage') = 'points_total' then
    select round(100 * sum(e.score) / nullif(sum(e.max_score), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  else
    if v_total_weight <= 0 then raise exception 'Included gradebook weights must be greater than zero'; end if;
    select round(sum(e.percentage * e.weight) / nullif(sum(e.weight), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  select r.label into v_calculated_letter_grade
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id
    and v_calculated_score between r.min_percentage and r.max_percentage
  order by r.sequence_no, r.min_percentage desc
  limit 1;

  v_applied_score := coalesce(v_override_score, v_calculated_score);

  if nullif(btrim(coalesce(v_override_grade, '')), '') is not null then
    v_letter_grade := btrim(v_override_grade);
  else
    select r.label into v_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_applied_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_included_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id
    and e.included_in_grade;

  v_calculation := jsonb_build_object(
    'method', coalesce(v_grading_method, 'weighted_percentage'),
    'gradeScaleId', v_grade_scale_id,
    'gradeScaleRules', v_grade_scale_rules,
    'entryCount', v_entry_count,
    'totalWeight', v_total_weight,
    'calculatedScore', v_calculated_score,
    'calculatedLetterGrade', v_calculated_letter_grade,
    'appliedScore', v_applied_score,
    'letterGrade', v_letter_grade,
    'overrideScore', v_override_score,
    'overrideGrade', v_override_grade,
    'overrideReason', v_override_reason,
    'calculatedAt', now(),
    'entries', v_included_entry_snapshot,
    'allEntries', v_entry_snapshot
  );

  insert into public.learning_term_grades (
    tenant_id, organization_id, term_id, class_group_id, class_subject_id,
    student_user_id, score, letter_grade, status, calculation
  ) values (
    v_tenant_id, v_organization_id, p_term_id, v_class_group_id, p_class_subject_id,
    p_student_user_id, v_applied_score, v_letter_grade, 'draft', v_calculation
  )
  on conflict (term_id, class_subject_id, student_user_id)
  do update set
    score = excluded.score,
    letter_grade = excluded.letter_grade,
    calculation = excluded.calculation,
    updated_at = now()
  where public.learning_term_grades.status <> 'finalized'
  returning id into v_grade_id;

  if v_grade_id is null then
    raise exception 'The term grade was finalized during calculation; no changes were saved';
  end if;

  return v_grade_id;
end;
$function$;

revoke all on function public.calculate_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.calculate_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Finalization uses the same lock as calculation and all entry writes, then
-- compares the complete current entry snapshot before recording history.
create or replace function public.finalize_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_organization_id uuid;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_class_group_id uuid;
  v_grade_scale_rules jsonb;
  v_current_grade_scale_rules jsonb;
  v_grade public.learning_term_grades%rowtype;
  v_current_entries jsonb;
  v_expected_score numeric;
  v_expected_letter_grade text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id into v_current_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.grading_method, cs.grade_scale_id, cs.class_group_id
    into v_organization_id, v_grading_method, v_grade_scale_id, v_class_group_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Calculate the term grade before finalizing it'; end if;
  if v_grade.organization_id is distinct from v_organization_id
     or v_grade.class_group_id is distinct from v_class_group_id then
    raise exception 'Term grade organization or class does not match the active class subject';
  end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is no longer an active member of the selected class'; end if;
  if v_grade.status = 'finalized' then return v_grade.id; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_current_entries
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_current_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  if v_grade.calculation->'allEntries' is distinct from v_current_entries
     or v_grade.calculation->>'method' is distinct from coalesce(v_grading_method, 'weighted_percentage')
     or v_grade.calculation->>'gradeScaleId' is distinct from v_grade_scale_id::text
     or v_grade.calculation->'gradeScaleRules' is distinct from v_current_grade_scale_rules then
    raise exception 'Gradebook data changed after calculation. Recalculate this student grade before finalizing.';
  end if;

  if v_grade.calculation->>'calculatedScore' is null then
    raise exception 'The saved calculation is incomplete. Recalculate before finalizing.';
  end if;

  v_expected_score := coalesce(v_grade.override_score, (v_grade.calculation->>'calculatedScore')::numeric);

  if v_grade.override_grade is not null and btrim(v_grade.override_grade) <> '' then
    v_expected_letter_grade := btrim(v_grade.override_grade);
  else
    select r.label into v_expected_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_expected_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  if v_grade.score is distinct from v_expected_score
     or v_grade.letter_grade is distinct from v_expected_letter_grade then
    raise exception 'Saved score or letter grade is inconsistent with its calculation and overrides. Recalculate before finalizing.';
  end if;

  insert into public.learning_term_grade_history (
    term_grade_id, organization_id, term_id, class_subject_id, student_user_id,
    score, letter_grade, calculation, status, finalized_at, finalized_by, snapshot_reason
  ) values (
    v_grade.id, v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.score, v_grade.letter_grade, v_grade.calculation,
    'finalized', now(), v_current_user_id, 'term_finalized'
  );

  update public.learning_term_grades
  set status = 'finalized',
      finalized_at = now(),
      finalized_by = v_current_user_id,
      updated_at = now()
  where id = v_grade.id and status = 'draft';

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id, term_grade_id,
    action, before_data, after_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'finalize_term_grade',
    to_jsonb(v_grade),
    (select to_jsonb(g) from public.learning_term_grades g where g.id = v_grade.id),
    'term finalized', v_current_user_id
  );

  return v_grade.id;
end;
$function$;

revoke all on function public.finalize_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.finalize_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Require an audit reason on both manual-entry mutation RPCs. Existing client
-- argument signatures are unchanged, so deployed callers remain compatible.
create or replace function public.update_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_title text,
  p_score numeric,
  p_max_score numeric,
  p_category_id uuid default null,
  p_status text default 'graded',
  p_comment text default null,
  p_late boolean default false,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
  v_weight numeric := 1;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when editing a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;

begin;

-- One transaction-scoped lock is shared by grade calculation, finalization and
-- every gradebook-entry mutation. It also works before a term-grade row exists.
create or replace function public.learning_lock_gradebook_scope(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_term_id is null or p_class_subject_id is null or p_student_user_id is null then
    raise exception 'A complete gradebook scope is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(
      p_term_id::text || ':' || p_class_subject_id::text || ':' || p_student_user_id::text,
      0
    )
  );
end;
$function$;

revoke all on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) from public, anon;
grant execute on function public.learning_lock_gradebook_scope(uuid, uuid, uuid) to authenticated, service_role;

-- Lock both scopes for a moved row in deterministic order. Existing finalized
-- grade protection remains in the separate guard trigger.
create or replace function public.learning_lock_gradebook_entry_scope()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_old_key text;
  v_new_key text;
begin
  if tg_op = 'INSERT' then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    return new;
  elsif tg_op = 'DELETE' then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    return old;
  end if;

  v_old_key := old.term_id::text || ':' || old.class_subject_id::text || ':' || old.student_user_id::text;
  v_new_key := new.term_id::text || ':' || new.class_subject_id::text || ':' || new.student_user_id::text;

  if v_old_key = v_new_key then
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  elsif v_old_key < v_new_key then
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
  else
    perform public.learning_lock_gradebook_scope(new.term_id, new.class_subject_id, new.student_user_id);
    perform public.learning_lock_gradebook_scope(old.term_id, old.class_subject_id, old.student_user_id);
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_lock_gradebook_entry_scope() from public, anon, authenticated;

drop trigger if exists learning_gradebook_scope_lock on public.learning_gradebook_entries;
create trigger learning_gradebook_scope_lock
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_lock_gradebook_entry_scope();

-- Keep both the source and destination grade scopes immutable after finalization.
-- The scope-lock trigger runs first, so these checks cannot race with finalize.
create or replace function public.learning_guard_finalized_gradebook_entry_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'Gradebook records must be changed through the audited gradebook RPC workflow.';
  end if;

  if tg_op = 'INSERT' then
    if exists (
      select 1 from public.learning_term_grades grade
      where grade.tenant_id = new.tenant_id
        and grade.organization_id = new.organization_id
        and grade.term_id = new.term_id
        and grade.class_subject_id = new.class_subject_id
        and grade.student_user_id = new.student_user_id
        and grade.status = 'finalized'
    ) then
      raise exception 'The term grade is finalized. Reopen it with an audit reason before adding a gradebook record.';
    end if;
    return new;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = old.tenant_id
      and grade.organization_id = old.organization_id
      and grade.term_id = old.term_id
      and grade.class_subject_id = old.class_subject_id
      and grade.student_user_id = old.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The source term grade is finalized. Reopen it with an audit reason before changing or deleting this gradebook record.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if exists (
    select 1 from public.learning_term_grades grade
    where grade.tenant_id = new.tenant_id
      and grade.organization_id = new.organization_id
      and grade.term_id = new.term_id
      and grade.class_subject_id = new.class_subject_id
      and grade.student_user_id = new.student_user_id
      and grade.status = 'finalized'
  ) then
    raise exception 'The destination term grade is finalized. Reopen it with an audit reason before moving this gradebook record.';
  end if;

  return new;
end;
$function$;

revoke all on function public.learning_guard_finalized_gradebook_entry_mutation() from public, anon, authenticated;

drop trigger if exists learning_guard_finalized_gradebook_entry_update on public.learning_gradebook_entries;
drop trigger if exists learning_guard_finalized_gradebook_entry_mutation on public.learning_gradebook_entries;
create trigger learning_guard_finalized_gradebook_entry_mutation
before insert or update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_finalized_gradebook_entry_mutation();

-- Assessment results already referenced by gradebook rows must not disappear.
-- Abort with an actionable error rather than silently discarding orphans.
do $function$
declare
  v_orphan_count bigint;
begin
  select count(*) into v_orphan_count
  from public.learning_gradebook_entries e
  left join public.learning_assessment_results r on r.id = e.assessment_result_id
  where e.assessment_result_id is not null and r.id is null;

  if v_orphan_count > 0 then
    raise exception
      'Cannot add assessment-result retention constraint: % gradebook row(s) reference missing assessment results. Repair these records before retrying.',
      v_orphan_count;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_gradebook_entries'::regclass
      and conname = 'learning_gradebook_entry_assessment_result_fk'
  ) then
    alter table public.learning_gradebook_entries
      add constraint learning_gradebook_entry_assessment_result_fk
      foreign key (assessment_result_id)
      references public.learning_assessment_results(id)
      on update restrict
      on delete restrict;
  end if;
end;
$function$;

-- Preserve the source identity of an assessment-backed gradebook row.
create or replace function public.learning_guard_assessment_result_gradebook_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'UPDATE' and old.assessment_result_id is not null and (
    new.assessment_result_id is distinct from old.assessment_result_id
    or new.attempt_id is distinct from old.attempt_id
    or new.assessment_id is distinct from old.assessment_id
    or new.student_user_id is distinct from old.student_user_id
    or new.organization_id is distinct from old.organization_id
  ) then
    raise exception 'Assessment-result provenance is immutable; correct the source assessment result instead';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_gradebook_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_gradebook_identity on public.learning_gradebook_entries;
create trigger learning_guard_assessment_result_gradebook_identity
before update or delete on public.learning_gradebook_entries
for each row execute function public.learning_guard_assessment_result_gradebook_identity();

-- Assessment-result identity is source provenance and must never be reassigned.
-- Score/evaluation fields remain updateable so legitimate re-evaluation can sync.
create or replace function public.learning_guard_assessment_result_identity()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.id is distinct from old.id
     or new.attempt_id is distinct from old.attempt_id
     or new.student_user_id is distinct from old.student_user_id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'Assessment-result identity is immutable; create a new result for a different attempt or student';
  end if;
  return new;
end;
$function$;

revoke all on function public.learning_guard_assessment_result_identity() from public, anon, authenticated;

drop trigger if exists learning_guard_assessment_result_identity on public.learning_assessment_results;
create trigger learning_guard_assessment_result_identity
before update of id, attempt_id, student_user_id, organization_id
on public.learning_assessment_results
for each row execute function public.learning_guard_assessment_result_identity();

-- Recalculate from a serialized snapshot. Preserve an active manual score
-- override, and derive its letter grade from the override score unless an
-- explicit override letter is present.
create or replace function public.calculate_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_tenant_id uuid;
  v_organization_id uuid;
  v_class_group_id uuid;
  v_grade_id uuid;
  v_existing_status text;
  v_override_score numeric;
  v_override_grade text;
  v_override_reason text;
  v_entry_count integer;
  v_total_weight numeric;
  v_calculated_score numeric;
  v_applied_score numeric;
  v_calculated_letter_grade text;
  v_letter_grade text;
  v_calculation jsonb;
  v_entry_snapshot jsonb;
  v_included_entry_snapshot jsonb;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_grade_scale_rules jsonb;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id, u.tenant_id into v_current_user_id, v_tenant_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.class_group_id, cs.grading_method, cs.grade_scale_id
    into v_organization_id, v_class_group_id, v_grading_method, v_grade_scale_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or is inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is not an active member of the selected class'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select tg.id, tg.status, tg.override_score, tg.override_grade, tg.override_reason
    into v_grade_id, v_existing_status, v_override_score, v_override_grade, v_override_reason
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if v_existing_status = 'finalized' then raise exception 'The term grade is already finalized'; end if;

  select count(*) filter (where e.included_in_grade)::integer,
         coalesce(sum(e.weight) filter (where e.included_in_grade), 0)
    into v_entry_count, v_total_weight
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  if v_entry_count = 0 then raise exception 'No included gradebook scores exist for this student'; end if;

  if coalesce(v_grading_method, 'weighted_percentage') = 'points_total' then
    select round(100 * sum(e.score) / nullif(sum(e.max_score), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  else
    if v_total_weight <= 0 then raise exception 'Included gradebook weights must be greater than zero'; end if;
    select round(sum(e.percentage * e.weight) / nullif(sum(e.weight), 0), 4)
      into v_calculated_score
    from public.learning_gradebook_entries e
    where e.term_id = p_term_id and e.class_subject_id = p_class_subject_id
      and e.student_user_id = p_student_user_id and e.included_in_grade;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  select r.label into v_calculated_letter_grade
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id
    and v_calculated_score between r.min_percentage and r.max_percentage
  order by r.sequence_no, r.min_percentage desc
  limit 1;

  v_applied_score := coalesce(v_override_score, v_calculated_score);

  if nullif(btrim(coalesce(v_override_grade, '')), '') is not null then
    v_letter_grade := btrim(v_override_grade);
  else
    select r.label into v_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_applied_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_included_entry_snapshot
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id
    and e.included_in_grade;

  v_calculation := jsonb_build_object(
    'method', coalesce(v_grading_method, 'weighted_percentage'),
    'gradeScaleId', v_grade_scale_id,
    'gradeScaleRules', v_grade_scale_rules,
    'entryCount', v_entry_count,
    'totalWeight', v_total_weight,
    'calculatedScore', v_calculated_score,
    'calculatedLetterGrade', v_calculated_letter_grade,
    'appliedScore', v_applied_score,
    'letterGrade', v_letter_grade,
    'overrideScore', v_override_score,
    'overrideGrade', v_override_grade,
    'overrideReason', v_override_reason,
    'calculatedAt', now(),
    'entries', v_included_entry_snapshot,
    'allEntries', v_entry_snapshot
  );

  insert into public.learning_term_grades (
    tenant_id, organization_id, term_id, class_group_id, class_subject_id,
    student_user_id, score, letter_grade, status, calculation
  ) values (
    v_tenant_id, v_organization_id, p_term_id, v_class_group_id, p_class_subject_id,
    p_student_user_id, v_applied_score, v_letter_grade, 'draft', v_calculation
  )
  on conflict (term_id, class_subject_id, student_user_id)
  do update set
    score = excluded.score,
    letter_grade = excluded.letter_grade,
    calculation = excluded.calculation,
    updated_at = now()
  where public.learning_term_grades.status <> 'finalized'
  returning id into v_grade_id;

  if v_grade_id is null then
    raise exception 'The term grade was finalized during calculation; no changes were saved';
  end if;

  return v_grade_id;
end;
$function$;

revoke all on function public.calculate_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.calculate_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Finalization uses the same lock as calculation and all entry writes, then
-- compares the complete current entry snapshot before recording history.
create or replace function public.finalize_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_user_id uuid;
  v_organization_id uuid;
  v_grading_method text;
  v_grade_scale_id uuid;
  v_class_group_id uuid;
  v_grade_scale_rules jsonb;
  v_current_grade_scale_rules jsonb;
  v_grade public.learning_term_grades%rowtype;
  v_current_entries jsonb;
  v_expected_score numeric;
  v_expected_letter_grade text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id into v_current_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_current_user_id is null then raise exception 'Application user record was not found'; end if;

  select cs.organization_id, cs.grading_method, cs.grade_scale_id, cs.class_group_id
    into v_organization_id, v_grading_method, v_grade_scale_id, v_class_group_id
  from public.learning_class_subjects cs
  where cs.id = p_class_subject_id and cs.status = 'active'
  limit 1;

  if v_organization_id is null then raise exception 'Class subject was not found or inactive'; end if;
  if not public.learning_can_manage_academic_records(v_organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if not exists (
    select 1 from public.learning_terms t
    where t.id = p_term_id and t.organization_id = v_organization_id
  ) then raise exception 'Term does not belong to the selected organization'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades tg
  where tg.term_id = p_term_id
    and tg.class_subject_id = p_class_subject_id
    and tg.student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Calculate the term grade before finalizing it'; end if;
  if v_grade.organization_id is distinct from v_organization_id
     or v_grade.class_group_id is distinct from v_class_group_id then
    raise exception 'Term grade organization or class does not match the active class subject';
  end if;
  if not exists (
    select 1 from public.learning_class_memberships cm
    where cm.organization_id = v_organization_id
      and cm.class_group_id = v_class_group_id
      and cm.user_id = p_student_user_id
      and cm.membership_type = 'student'
      and cm.status = 'active'
  ) then raise exception 'Student is no longer an active member of the selected class'; end if;
  if v_grade.status = 'finalized' then return v_grade.id; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'entryId', e.id,
    'title', e.title,
    'recordType', e.record_type,
    'score', e.score,
    'maxScore', e.max_score,
    'percentage', e.percentage,
    'weight', e.weight,
    'includedInGrade', e.included_in_grade,
    'status', e.status,
    'recordedAtEpoch', extract(epoch from e.recorded_at)
  ) order by e.recorded_at, e.id), '[]'::jsonb)
  into v_current_entries
  from public.learning_gradebook_entries e
  where e.term_id = p_term_id
    and e.class_subject_id = p_class_subject_id
    and e.student_user_id = p_student_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'label', r.label, 'minPercentage', r.min_percentage,
    'maxPercentage', r.max_percentage, 'sequenceNo', r.sequence_no
  ) order by r.sequence_no, r.min_percentage), '[]'::jsonb)
  into v_current_grade_scale_rules
  from public.learning_grade_scale_rules r
  where r.grade_scale_id = v_grade_scale_id;

  if v_grade.calculation->'allEntries' is distinct from v_current_entries
     or v_grade.calculation->>'method' is distinct from coalesce(v_grading_method, 'weighted_percentage')
     or v_grade.calculation->>'gradeScaleId' is distinct from v_grade_scale_id::text
     or v_grade.calculation->'gradeScaleRules' is distinct from v_current_grade_scale_rules then
    raise exception 'Gradebook data changed after calculation. Recalculate this student grade before finalizing.';
  end if;

  if v_grade.calculation->>'calculatedScore' is null then
    raise exception 'The saved calculation is incomplete. Recalculate before finalizing.';
  end if;

  v_expected_score := coalesce(v_grade.override_score, (v_grade.calculation->>'calculatedScore')::numeric);

  if v_grade.override_grade is not null and btrim(v_grade.override_grade) <> '' then
    v_expected_letter_grade := btrim(v_grade.override_grade);
  else
    select r.label into v_expected_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and v_expected_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  if v_grade.score is distinct from v_expected_score
     or v_grade.letter_grade is distinct from v_expected_letter_grade then
    raise exception 'Saved score or letter grade is inconsistent with its calculation and overrides. Recalculate before finalizing.';
  end if;

  insert into public.learning_term_grade_history (
    term_grade_id, organization_id, term_id, class_subject_id, student_user_id,
    score, letter_grade, calculation, status, finalized_at, finalized_by, snapshot_reason
  ) values (
    v_grade.id, v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.score, v_grade.letter_grade, v_grade.calculation,
    'finalized', now(), v_current_user_id, 'term_finalized'
  );

  update public.learning_term_grades
  set status = 'finalized',
      finalized_at = now(),
      finalized_by = v_current_user_id,
      updated_at = now()
  where id = v_grade.id and status = 'draft';

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id, term_grade_id,
    action, before_data, after_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'finalize_term_grade',
    to_jsonb(v_grade),
    (select to_jsonb(g) from public.learning_term_grades g where g.id = v_grade.id),
    'term finalized', v_current_user_id
  );

  return v_grade.id;
end;
$function$;

revoke all on function public.finalize_learning_term_grade(uuid, uuid, uuid) from public, anon;
grant execute on function public.finalize_learning_term_grade(uuid, uuid, uuid) to authenticated;

-- Require an audit reason on both manual-entry mutation RPCs. Existing client
-- argument signatures are unchanged, so deployed callers remain compatible.
create or replace function public.update_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_title text,
  p_score numeric,
  p_max_score numeric,
  p_category_id uuid default null,
  p_status text default 'graded',
  p_comment text default null,
  p_late boolean default false,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
  v_weight numeric := 1;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when editing a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;


    raise exception 'You are not allowed to manage academic records for this organization';
  end if;

  perform public.learning_lock_gradebook_scope(v_entry.term_id, v_entry.class_subject_id, v_entry.student_user_id);

  select status into v_grade_status
  from public.learning_term_grades
  where term_id = v_entry.term_id
    and class_subject_id = v_entry.class_subject_id
    and student_user_id = v_entry.student_user_id
  limit 1;

  if v_grade_status = 'finalized' then raise exception 'The term grade is finalized. Reopen it before editing this score'; end if;
  if p_title is null or btrim(p_title) = '' then raise exception 'Score title is required'; end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Maximum score must be greater than zero'; end if;
  if p_score is null or p_score < 0 or p_score > p_max_score then
    raise exception 'Score must be between zero and the maximum score';
  end if;
  if p_status not in ('graded', 'missing', 'absent', 'excused', 'pending') then raise exception 'Invalid grade status'; end if;

  if p_category_id is not null then
    select default_weight into v_weight
    from public.learning_gradebook_categories
    where id = p_category_id
      and organization_id = v_entry.organization_id
      and status = 'active';
    if v_weight is null then raise exception 'Gradebook category was not found or is inactive'; end if;
  end if;

  update public.learning_gradebook_entries
  set title = btrim(p_title),
      score = p_score,
      max_score = p_max_score,
      category_id = p_category_id,
      weight = v_weight,
      status = p_status,
      comment = nullif(btrim(coalesce(p_comment, '')), ''),
      late = coalesce(p_late, false),
      included_in_grade = (p_status = 'graded'),
      updated_by = v_user,
      updated_at = now()
  where id = p_entry_id;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    gradebook_entry_id, action, before_data, after_data, reason, changed_by
  ) values (
    v_entry.organization_id, v_entry.term_id, v_entry.class_subject_id,
    v_entry.student_user_id, v_entry.id, 'update_entry', to_jsonb(v_entry),
    (select to_jsonb(e) from public.learning_gradebook_entries e where e.id = v_entry.id),
    btrim(p_reason), v_user
  );

  return p_entry_id;
end;
$function$;

create or replace function public.delete_learning_manual_gradebook_entry(
  p_entry_id uuid,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry public.learning_gradebook_entries%rowtype;
  v_grade_status text;
  v_user uuid;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required when deleting a manual grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The audit reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries
  where id = p_entry_id and source_type = 'manual'
  for update;


    raise exception 'You are not allowed to manage academic records for this organization';
  end if;

  perform public.learning_lock_gradebook_scope(v_entry.term_id, v_entry.class_subject_id, v_entry.student_user_id);

  select status into v_grade_status
  from public.learning_term_grades
  where term_id = v_entry.term_id
    and class_subject_id = v_entry.class_subject_id
    and student_user_id = v_entry.student_user_id
  limit 1;

  if v_grade_status = 'finalized' then raise exception 'The term grade is finalized. Reopen it with an audit reason before deleting this score'; end if;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    gradebook_entry_id, action, before_data, reason, changed_by
  ) values (
    v_entry.organization_id, v_entry.term_id, v_entry.class_subject_id,
    v_entry.student_user_id, v_entry.id, 'delete_entry', to_jsonb(v_entry),
    btrim(p_reason), v_user
  );

  delete from public.learning_gradebook_entries where id = p_entry_id;
  return true;
end;
$function$;

revoke all on function public.update_learning_manual_gradebook_entry(uuid, text, numeric, numeric, uuid, text, text, boolean, text) from public, anon;
grant execute on function public.update_learning_manual_gradebook_entry(uuid, text, numeric, numeric, uuid, text, text, boolean, text) to authenticated;
revoke all on function public.delete_learning_manual_gradebook_entry(uuid, text) from public, anon;
grant execute on function public.delete_learning_manual_gradebook_entry(uuid, text) to authenticated;

-- Overrides and reopen operations use the same lock as recalculation and
-- finalization so they cannot interleave with a snapshot operation.
create or replace function public.override_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid,
  p_override_score numeric,
  p_override_grade text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_grade public.learning_term_grades%rowtype;
  v_user uuid;
  v_grade_scale_id uuid;
  v_letter_grade text;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_override_score is null or p_override_score < 0 or p_override_score > 100 then
    raise exception 'Override percentage must be between 0 and 100';
  end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'An override reason is required'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The override reason must not exceed 1000 characters'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades
  where term_id = p_term_id
    and class_subject_id = p_class_subject_id
    and student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Term grade was not found'; end if;
  if not public.learning_can_manage_academic_records(v_grade.organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if v_grade.status = 'finalized' then raise exception 'Reopen the term grade before applying an override'; end if;

  select grade_scale_id into v_grade_scale_id
  from public.learning_class_subjects
  where id = p_class_subject_id and organization_id = v_grade.organization_id and status = 'active';

  if nullif(btrim(coalesce(p_override_grade, '')), '') is not null then
    v_letter_grade := btrim(p_override_grade);
  else
    select r.label into v_letter_grade
    from public.learning_grade_scale_rules r
    where r.grade_scale_id = v_grade_scale_id
      and p_override_score between r.min_percentage and r.max_percentage
    order by r.sequence_no, r.min_percentage desc
    limit 1;
  end if;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    term_grade_id, action, before_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'override_term_grade',
    to_jsonb(v_grade), btrim(p_reason), v_user
  );

  update public.learning_term_grades
  set override_score = p_override_score,
      override_grade = nullif(btrim(coalesce(p_override_grade, '')), ''),
      override_reason = btrim(p_reason),
      score = p_override_score,
      letter_grade = v_letter_grade,
      calculation = jsonb_set(
        coalesce(calculation, '{}'::jsonb),
        '{override}',
        jsonb_build_object('score', p_override_score, 'letterGrade', nullif(btrim(coalesce(p_override_grade, '')), ''), 'reason', btrim(p_reason)),
        true
      ),
      updated_at = now()
  where id = v_grade.id;

  return v_grade.id;
end;
$function$;

create or replace function public.reopen_learning_term_grade(
  p_term_id uuid,
  p_class_subject_id uuid,
  p_student_user_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_grade public.learning_term_grades%rowtype;
  v_user uuid;
begin
  v_user := (select u.id from public.users u where u.auth_user_id = (select auth.uid()) limit 1);
  if v_user is null then raise exception 'Authentication is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required to reopen a finalized grade'; end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The reopen reason must not exceed 1000 characters'; end if;

  perform public.learning_lock_gradebook_scope(p_term_id, p_class_subject_id, p_student_user_id);

  select * into v_grade
  from public.learning_term_grades
  where term_id = p_term_id
    and class_subject_id = p_class_subject_id
    and student_user_id = p_student_user_id
  for update;

  if not found then raise exception 'Term grade was not found'; end if;
  if not public.learning_can_manage_academic_records(v_grade.organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;
  if v_grade.status <> 'finalized' then return v_grade.id; end if;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    term_grade_id, action, before_data, reason, changed_by
  ) values (
    v_grade.organization_id, v_grade.term_id, v_grade.class_subject_id,
    v_grade.student_user_id, v_grade.id, 'reopen_term_grade',
    to_jsonb(v_grade), btrim(p_reason), v_user
  );

  update public.learning_term_grades
  set status = 'draft',
      finalized_at = null,
      finalized_by = null,
      updated_at = now()
  where id = v_grade.id;

  return v_grade.id;
end;
$function$;

revoke all on function public.override_learning_term_grade(uuid, uuid, uuid, numeric, text, text) from public, anon;
grant execute on function public.override_learning_term_grade(uuid, uuid, uuid, numeric, text, text) to authenticated;
revoke all on function public.reopen_learning_term_grade(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.reopen_learning_term_grade(uuid, uuid, uuid, text) to authenticated;


-- Inclusion changes lock the student scope before taking the term-grade row
-- lock. This ordering prevents a grade-row/advisory-lock deadlock with
-- calculation and finalization.
create or replace function public.set_learning_gradebook_entry_included(
  p_entry_id uuid,
  p_included_in_grade boolean,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
  v_entry public.learning_gradebook_entries%rowtype;
  v_after public.learning_gradebook_entries%rowtype;
  v_grade_status text;
begin
  if (select auth.uid()) is null then raise exception 'Authentication is required'; end if;

  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;
  if v_user_id is null then raise exception 'Authenticated user profile not found'; end if;
  if p_included_in_grade is null then raise exception 'An inclusion choice is required'; end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required when changing grade inclusion';
  end if;
  if length(btrim(p_reason)) > 1000 then raise exception 'The inclusion reason must not exceed 1000 characters'; end if;

  select * into v_entry
  from public.learning_gradebook_entries e
  where e.id = p_entry_id
  for update;
  if not found then raise exception 'Gradebook entry was not found'; end if;
  if not public.learning_can_manage_academic_records(v_entry.organization_id) then
    raise exception 'You are not allowed to manage academic records for this organization';
  end if;

  perform public.learning_lock_gradebook_scope(v_entry.term_id, v_entry.class_subject_id, v_entry.student_user_id);

  if p_included_in_grade and v_entry.status <> 'graded' then
    raise exception 'Only graded records can be included in a term grade';
  end if;

  select grade.status into v_grade_status
  from public.learning_term_grades grade
  where grade.tenant_id = v_entry.tenant_id
    and grade.organization_id = v_entry.organization_id
    and grade.term_id = v_entry.term_id
    and grade.class_subject_id = v_entry.class_subject_id
    and grade.student_user_id = v_entry.student_user_id
  limit 1
  for update;

  if v_grade_status = 'finalized' then
    raise exception 'The term grade is finalized. Reopen it with an audit reason before changing included records.';
  end if;
  if v_entry.included_in_grade = p_included_in_grade then return true; end if;

  update public.learning_gradebook_entries
  set included_in_grade = p_included_in_grade,
      updated_by = v_user_id,
      updated_at = now()
  where id = p_entry_id
  returning * into v_after;

  insert into public.learning_gradebook_audit_log (
    organization_id, term_id, class_subject_id, student_user_id,
    gradebook_entry_id, action, before_data, after_data, reason, changed_by
  ) values (
    v_entry.organization_id, v_entry.term_id, v_entry.class_subject_id,
    v_entry.student_user_id, v_entry.id, 'toggle_entry_inclusion',
    to_jsonb(v_entry), to_jsonb(v_after), btrim(p_reason), v_user_id
  );

  return true;
end;
$function$;

revoke all on function public.set_learning_gradebook_entry_included(uuid, boolean, text) from public, anon;
grant execute on function public.set_learning_gradebook_entry_included(uuid, boolean, text) to authenticated;

commit;
