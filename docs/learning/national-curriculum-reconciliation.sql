-- READ-ONLY national curriculum reconciliation.
-- Replace the UUID below with the isolated target curriculum ID.
-- Reports subject + grade alignment coverage, lessons and questions.
with selected_curriculum as (
  select id from public.learning_curricula
  where id = '00000000-0000-0000-0000-000000000000'::uuid
),
required_alignments as (
  select distinct
    s.id as subject_id,
    s.name as subject_name,
    g.id as grade_id,
    g.code as grade_code,
    o.id as objective_id,
    upper(o.code) as objective_code
  from public.learning_objective_alignments a
  join public.learning_objectives o on o.id = a.objective_id
  join public.learning_topics t on t.id = o.topic_id
  join public.learning_skills sk on sk.id = t.skill_id
  join public.learning_subjects s on s.id = sk.subject_id
  join public.learning_grade_levels g on g.id = a.grade_level_id
  join selected_curriculum c on c.id = a.curriculum_id
  where a.required = true
),
lesson_coverage as (
  select
    ra.subject_id, ra.grade_id, ra.objective_id,
    count(distinct ci.id)::integer as lesson_count
  from required_alignments ra
  left join public.learning_content_objectives co on co.objective_id = ra.objective_id
  left join public.learning_content_items ci
    on ci.id = co.content_item_id
   and ci.organization_id is null
   and ci.metadata->>'source' = 'central_teacher_pack'
   and (ci.metadata->>'curriculum_id')::uuid = (select id from selected_curriculum)
   and (ci.metadata->>'grade_level_id')::uuid = ra.grade_id
  group by ra.subject_id, ra.grade_id, ra.objective_id
),
question_coverage as (
  select
    ra.subject_id, ra.grade_id, ra.objective_id,
    count(distinct q.id)::integer as question_count
  from required_alignments ra
  left join public.learning_question_objectives qo on qo.objective_id = ra.objective_id
  left join public.learning_question_versions qv on qv.id = qo.question_version_id
  left join public.learning_questions q
    on q.id = qv.question_id
   and q.organization_id is null
   and left(q.code, length('EP-' || ra.objective_code || '-')) = 'EP-' || ra.objective_code || '-'
   and (
     (q.code ~ '-M[4-6]-Q[0-9]+$' and q.code ~ ('-' || ra.grade_code || '-Q[0-9]+$'))
     or
     (q.code !~ '-M[4-6]-Q[0-9]+$' and q.code ~ '-Q[0-9]+$')
   )
  group by ra.subject_id, ra.grade_id, ra.objective_id
),
grade_subject_report as (
  select
    ra.subject_id, ra.subject_name, ra.grade_id, ra.grade_code,
    count(distinct ra.objective_id)::integer as expected_lessons,
    count(distinct ra.objective_id) filter (where lc.lesson_count > 0)::integer as actual_lessons,
    (count(distinct ra.objective_id) * 3)::integer as expected_questions,
    coalesce(sum(qc.question_count),0)::integer as actual_questions
  from required_alignments ra
  left join lesson_coverage lc
    on lc.subject_id=ra.subject_id and lc.grade_id=ra.grade_id and lc.objective_id=ra.objective_id
  left join question_coverage qc
    on qc.subject_id=ra.subject_id and qc.grade_id=ra.grade_id and qc.objective_id=ra.objective_id
  group by ra.subject_id, ra.subject_name, ra.grade_id, ra.grade_code
)
select
  subject_name, grade_code,
  expected_lessons, actual_lessons,
  expected_questions, actual_questions,
  actual_lessons - expected_lessons as lesson_delta,
  actual_questions - expected_questions as question_delta,
  (actual_lessons = expected_lessons and actual_questions = expected_questions) as grade_subject_pass
from grade_subject_report
order by subject_name, grade_code;


-- Unique source-record totals by subject (do not sum the grade-expanded report above).
with selected_curriculum as (
  select id from public.learning_curricula
  where id = '00000000-0000-0000-0000-000000000000'::uuid
),
expected(subject_name, expected_lessons, expected_questions) as (
  values
    ('Thai Language',391,1173),
    ('Mathematics',157,471),
    ('Science and Technology',415,1245),
    ('Social Studies',540,1620),
    ('Health and Physical Education',279,837),
    ('Arts',357,1071),
    ('Occupations and Career',76,228),
    ('Foreign Languages',235,705)
),
lesson_totals as (
  select s.name as subject_name, count(distinct ci.id)::integer as actual_lessons
  from public.learning_content_items ci
  join public.learning_content_objectives co on co.content_item_id=ci.id
  join public.learning_objectives o on o.id=co.objective_id
  join public.learning_topics t on t.id=o.topic_id
  join public.learning_skills sk on sk.id=t.skill_id
  join public.learning_subjects s on s.id=sk.subject_id
  join selected_curriculum c on c.id=(ci.metadata->>'curriculum_id')::uuid
  where ci.organization_id is null
    and ci.metadata->>'source'='central_teacher_pack'
  group by s.name
),
question_totals as (
  select s.name as subject_name, count(distinct q.id)::integer as actual_questions
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id=q.id
  join public.learning_question_objectives qo on qo.question_version_id=qv.id
  join public.learning_objectives o on o.id=qo.objective_id
  join public.learning_topics t on t.id=o.topic_id
  join public.learning_skills sk on sk.id=t.skill_id
  join public.learning_subjects s on s.id=sk.subject_id
  where q.organization_id is null
    and left(q.code, length('EP-' || upper(o.code) || '-')) = 'EP-' || upper(o.code) || '-'
    and exists (
      select 1 from public.learning_objective_alignments a
      join selected_curriculum c on c.id=a.curriculum_id
      where a.objective_id=o.id and a.required=true
    )
  group by s.name
)
select e.subject_name, e.expected_lessons,
       coalesce(l.actual_lessons,0) as actual_lessons,
       e.expected_questions, coalesce(q.actual_questions,0) as actual_questions,
       coalesce(l.actual_lessons,0)-e.expected_lessons as lesson_delta,
       coalesce(q.actual_questions,0)-e.expected_questions as question_delta,
       (coalesce(l.actual_lessons,0)=e.expected_lessons
        and coalesce(q.actual_questions,0)=e.expected_questions) as subject_pass
from expected e
left join lesson_totals l using(subject_name)
left join question_totals q using(subject_name)
order by e.subject_name;

-- This report assumes the selected curriculum's required alignments are the authoritative
-- grade-level manifest and that each required alignment receives exactly three questions.
-- Shared M4-M6 outcomes are counted once in each aligned grade.
-- It is read-only and does not approve, repair, publish or import any records.
 and q.code ~ ('-' || ra.grade_code || '-Q[0-9]+$'))
     or
     (q.code !~ '-M[4-6]-Q[0-9]+$' and q.code ~ '-Q[0-9]+$')
   )
  group by ra.subject_id, ra.grade_id, ra.objective_id
),
grade_subject_report as (
  select
    ra.subject_id, ra.subject_name, ra.grade_id, ra.grade_code,
    count(distinct ra.objective_id)::integer as expected_lessons,
    count(distinct ra.objective_id) filter (where lc.lesson_count > 0)::integer as actual_lessons,
    (count(distinct ra.objective_id) * 3)::integer as expected_questions,
    coalesce(sum(qc.question_count),0)::integer as actual_questions
  from required_alignments ra
  left join lesson_coverage lc
    on lc.subject_id=ra.subject_id and lc.grade_id=ra.grade_id and lc.objective_id=ra.objective_id
  left join question_coverage qc
    on qc.subject_id=ra.subject_id and qc.grade_id=ra.grade_id and qc.objective_id=ra.objective_id
  group by ra.subject_id, ra.subject_name, ra.grade_id, ra.grade_code
)
select
  subject_name, grade_code,
  expected_lessons, actual_lessons,
  expected_questions, actual_questions,
  actual_lessons - expected_lessons as lesson_delta,
  actual_questions - expected_questions as question_delta,
  (actual_lessons = expected_lessons and actual_questions = expected_questions) as grade_subject_pass
from grade_subject_report
order by subject_name, grade_code;


-- Unique source-record totals by subject (do not sum the grade-expanded report above).
with selected_curriculum as (
  select id from public.learning_curricula
  where id = '00000000-0000-0000-0000-000000000000'::uuid
),
expected(subject_name, expected_lessons, expected_questions) as (
  values
    ('Thai Language',391,1173),
    ('Mathematics',157,471),
    ('Science and Technology',415,1245),
    ('Social Studies',540,1620),
    ('Health and Physical Education',279,837),
    ('Arts',357,1071),
    ('Occupations and Career',76,228),
    ('Foreign Languages',235,705)
),
lesson_totals as (
  select s.name as subject_name, count(distinct ci.id)::integer as actual_lessons
  from public.learning_content_items ci
  join public.learning_content_objectives co on co.content_item_id=ci.id
  join public.learning_objectives o on o.id=co.objective_id
  join public.learning_topics t on t.id=o.topic_id
  join public.learning_skills sk on sk.id=t.skill_id
  join public.learning_subjects s on s.id=sk.subject_id
  join selected_curriculum c on c.id=(ci.metadata->>'curriculum_id')::uuid
  where ci.organization_id is null
    and ci.metadata->>'source'='central_teacher_pack'
  group by s.name
),
question_totals as (
  select s.name as subject_name, count(distinct q.id)::integer as actual_questions
  from public.learning_questions q
  join public.learning_question_versions qv on qv.question_id=q.id
  join public.learning_question_objectives qo on qo.question_version_id=qv.id
  join public.learning_objectives o on o.id=qo.objective_id
  join public.learning_topics t on t.id=o.topic_id
  join public.learning_skills sk on sk.id=t.skill_id
  join public.learning_subjects s on s.id=sk.subject_id
  where q.organization_id is null
    and exists (
      select 1 from public.learning_objective_alignments a
      join selected_curriculum c on c.id=a.curriculum_id
      where a.objective_id=o.id and a.required=true
    )
  group by s.name
)
select e.subject_name, e.expected_lessons,
       coalesce(l.actual_lessons,0) as actual_lessons,
       e.expected_questions, coalesce(q.actual_questions,0) as actual_questions,
       coalesce(l.actual_lessons,0)-e.expected_lessons as lesson_delta,
       coalesce(q.actual_questions,0)-e.expected_questions as question_delta,
       (coalesce(l.actual_lessons,0)=e.expected_lessons
        and coalesce(q.actual_questions,0)=e.expected_questions) as subject_pass
from expected e
left join lesson_totals l using(subject_name)
left join question_totals q using(subject_name)
order by e.subject_name;

-- This report assumes the selected curriculum's required alignments are the authoritative
-- grade-level manifest and that each required alignment receives exactly three questions.
-- Shared M4-M6 outcomes are counted once in each aligned grade.
-- It is read-only and does not approve, repair, publish or import any records.
