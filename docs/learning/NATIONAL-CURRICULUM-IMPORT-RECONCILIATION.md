# National curriculum import reconciliation gate

This gate is required after importing the eight-area national curriculum batch and before any content is published.

## Expected totals

| Learning area | Lessons | Questions |
|---|---:|---:|
| Thai Language | 391 | 1,173 |
| Mathematics | 157 | 471 |
| Science and Technology | 415 | 1,245 |
| Social Studies | 540 | 1,620 |
| Health and Physical Education | 279 | 837 |
| Arts | 357 | 1,071 |
| Occupations and Career | 76 | 228 |
| Foreign Languages | 235 | 705 |
| **Total** | **2,450** | **7,350** |

These totals include the grade-specific expansion of 197 shared M4–M6 outcomes. They do not include the separate B.E. 2568 P1–P3 competency framework, upper-secondary specialist sciences, Cambridge Click Start Computer Studies, or Thai Studies.

## Procedure

1. Run this only against an isolated, authorized environment after the national batch import. Do not run it against the KKC pilot database.
2. In `national-curriculum-reconciliation.sql`, replace the all-zero curriculum UUID with the actual national curriculum ID used for the batch.
3. Execute the query read-only.
4. Check every subject-and-grade row: lesson and question deltas must both be zero. Shared M4–M6 outcomes are expected once in each aligned grade.
5. Independently sum unique subject-level records and compare with the audited national totals of 2,450 lessons and 7,350 questions. Do not sum grade-expanded shared outcomes as if they were unique source lessons.
6. Investigate missing/extra records and repeat the report after correction. Do not manually adjust counts or publish to make the report pass.
7. Keep all imported content in draft/review status until academic review and teacher/student acceptance are complete.

## Scope and limitations

- This is a count reconciliation gate, not proof of academic quality or completeness of every source field.
- The query counts centrally imported records by curriculum and subject, regardless of draft/review/published/retired status.
- The grade-level report derives expected counts from the selected curriculum's required objective alignments, rather than inventing fixed per-grade numbers. It assumes three questions for each required objective-grade alignment.
- Question counts are limited to central-import question codes prefixed by `EP-` and the corresponding official objective code, preventing unrelated question-bank records linked to the same objective from inflating totals.
- The report is read-only. It does not import, repair, approve, or publish content.
- No production or pilot database should be used for this gate.

## Release decision

A successful count report is necessary but not sufficient for release. Require migration/security validation, batch importer validation, an approved platform administrator, academic review, and teacher/student acceptance before publication.
