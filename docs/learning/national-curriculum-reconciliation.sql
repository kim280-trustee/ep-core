-- READ-ONLY reconciliation report. Run only in an isolated, authorized environment.
-- Replace the curriculum UUID below with the selected national curriculum ID.
-- The expected counts below are the audited national rollout totals.
with selected_curriculum as (
  select id from public.learning_curricula
  where id = '00000000-0000-0000-0000-000000000000'::uuid
),
expected(subject_name, expected_lessons, expected_questions) as (
  values
    ('Thai Language', 391, 1173),
    ('Mathematics', 157, 471),
    ('Science and Technology', 415, 1245),
    ('Social Studies', 540, 1620),
    ('Health and Physical Education', 279, 837),
    ('Arts', 357, 1071),
    ('Occupations and Career', 76, 228),
    ('Foreign Languages', 235, 705)
),
actual_lessons as (
  select s.name as subject_name, count(distinct ci.id)::integer as actual_lessons
  from public.learning_content_items ci
  join public.learning_content_objectives co on co.content_item_id = ci.id
  join public.learning_objectives o on o.id = co.objective_id
  join public.learning_topics t on t.id = o.topic_id
  join public.learning_skills sk on sk.id = t.skill_id
  join public.learning_subjects s on s.id = sk.subject_id
  join selected_curriculum c on c.id = (ci.metadata->>'curriculum_id')::uuid
  where ci.organization_id is null
    and ci.metadata->>'source' = 'central_teacher_pack'
  group by s.name
),
actual_questions as (
  select s.name as subject_name, count(distinct q.id)::integer as actual_questions
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id = q.id
  join public.learning_subjects s on s.id = qv.subject_id
  join selected_curriculum c on c.id = qv.curriculum_id
  where q.organization_id is null
  group by s.name
)
select e.subject_name, e.expected_lessons,
       coalesce(l.actual_lessons, 0) as actual_lessons,
       e.expected_questions, coalesce(q.actual_questions, 0) as actual_questions,
       coalesce(l.actual_lessons, 0) - e.expected_lessons as lesson_delta,
       coalesce(q.actual_questions, 0) - e.expected_questions as question_delta,
       (coalesce(l.actual_lessons, 0) = e.expected_lessons
        and coalesce(q.actual_questions, 0) = e.expected_questions) as subject_pass
from expected e
left join actual_lessons l using (subject_name)
left join actual_questions q using (subject_name)
order by e.subject_name;

-- Acceptance totals: exactly 2,450 lessons and 7,350 questions.
-- Any missing/extra subject, non-zero delta, or unexpected central record is a hard stop.
-- This report counts all lifecycle states because drafts/review/published/retired
-- are all imported records; publication status is a separate academic approval gate.
