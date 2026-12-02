-- Read-only reconciliation report for a centrally imported national curriculum.
-- Run in the isolated authorized environment after the batch import.
-- Replace the curriculum code below; this query does not modify data.
with expected(subject_code, expected_lessons, expected_questions) as (
  values
    ('THAI', 391, 1173),
    ('MATH', 157, 471),
    ('SCI', 415, 1245),
    ('SOC', 540, 1620),
    ('HEALTH_PE', 279, 837),
    ('ARTS', 357, 1071),
    ('CAREER', 76, 228),
    ('FOREIGN_LANG', 235, 705)
),
selected_curriculum as (
  select id, code, name
  from public.learning_curricula
  where code = 'THAI-BASIC-CORE'
),
actual_lessons as (
  select
    s.code as subject_code,
    count(distinct ci.id)::integer as actual_lessons
  from public.learning_content_items ci
  join public.learning_content_objectives co on co.content_item_id = ci.id
  join public.learning_objectives o on o.id = co.objective_id
  join public.learning_topics t on t.id = o.topic_id
  join public.learning_skills sk on sk.id = t.skill_id
  join public.learning_subjects s on s.id = sk.subject_id
  join selected_curriculum c on c.id = (ci.metadata->>'curriculum_id')::uuid
  where ci.organization_id is null
    and ci.metadata->>'source' = 'central_teacher_pack'
    and ci.status in ('draft','review','published','retired')
  group by s.code
),
actual_questions as (
  select
    s.code as subject_code,
    count(distinct q.id)::integer as actual_questions
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id = q.id
  join public.learning_subjects s on s.id = qv.subject_id
  join selected_curriculum c on c.id = qv.curriculum_id
  where q.organization_id is null
  group by s.code
)
select
  e.subject_code,
  e.expected_lessons,
  coalesce(l.actual_lessons, 0) as actual_lessons,
  e.expected_questions,
  coalesce(q.actual_questions, 0) as actual_questions,
  coalesce(l.actual_lessons, 0) - e.expected_lessons as lesson_delta,
  coalesce(q.actual_questions, 0) - e.expected_questions as question_delta,
  (coalesce(l.actual_lessons, 0) = e.expected_lessons
    and coalesce(q.actual_questions, 0) = e.expected_questions) as subject_pass
from expected e
left join actual_lessons l using (subject_code)
left join actual_questions q using (subject_code)
order by e.subject_code;

-- The totals must be exactly 2,450 lessons and 7,350 questions.
-- Any missing/extra subject row is a hard stop; do not publish on a partial match.
