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
4. Check every subject row: lesson and question deltas must both be zero.
5. Independently sum the actual lesson and question columns. They must equal exactly 2,450 and 7,350.
6. Investigate missing/extra records and repeat the report after correction. Do not manually adjust counts or publish to make the report pass.
7. Keep all imported content in draft/review status until academic review and teacher/student acceptance are complete.

## Scope and limitations

- This is a count reconciliation gate, not proof of academic quality or completeness of every source field.
- The query counts centrally imported records by curriculum and subject, regardless of draft/review/published/retired status.
- It does not infer a grade-level expected split where the audited rollout manifest does not provide one. Grade-level validation is performed by the importer against official objective alignments.
- The report is read-only. It does not import, repair, approve, or publish content.
- No production or pilot database should be used for this gate.

## Release decision

A successful count report is necessary but not sufficient for release. Require migration/security validation, batch importer validation, an approved platform administrator, academic review, and teacher/student acceptance before publication.
