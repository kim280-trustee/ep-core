# E&P Learning — Mathematics Teacher Pack Import Guide

## Academic coverage

The repository contains complete teacher-starter coverage for the 157 Mathematics indicators currently mapped to the Thai revised 2017 core curriculum:

| Stage | Curriculum | Indicators / lessons | Answer-keyed questions | Import status |
|---|---|---:|---:|---|
| Primary P1–P3 | `TH-BASIC-CORE-2008-2017` | 54 | 162 | Prepared; mapped to the active national core curriculum |
| Primary P4–P6 | `TH-BASIC-CORE-2008-2017` | 62 | 186 | Prepared; mapped to the active national core curriculum |
| Secondary M1 | `TH-MATH-M1-M6` | 9 | 27 | Ready for authorized teacher import |
| Secondary M2–M3 | `TH-MATH-M1-M6` | 24 | 72 | Ready for authorized teacher import |
| Secondary M4–M6 | `TH-MATH-M1-M6` | 8 | 24 | Ready for authorized teacher import |
| **Total** |  | **157** | **471** | **41 secondary lessons import-ready; 116 primary lessons gated** |

**Important scope note:** M4–M6 contains the eight grade-level indicators present in the revised 2017 core-curriculum tables. It is not a complete list of additional/elective upper-secondary course outcomes. Check each school's approved upper-secondary course map before adding elective outcomes.

The national Mathematics master contains 157 unique required objectives and grade alignments: 116 primary and 41 secondary. The primary catalogue has 116 aligned objectives classified 82 Must-Know / 34 Should-Know. The secondary catalogue has 41 aligned objectives, all classified Must-Know. The source crosswalk and priority reconciliation are documented in `PRIMARY-MATH-CURRICULUM-GAP-AUDIT.md`.

## Teacher pack files

| File | Grades | Lessons | Questions | Curriculum |
|---|---|---:|---:|---|
| `M1-mathematics-teacher-starter-pack.md` | M1 | 9 | 27 | `TH-MATH-M1-M6` |
| `M2-M3-mathematics-teacher-starter-pack.md` | M2–M3 | 24 | 72 | `TH-MATH-M1-M6` |
| `M4-M6-mathematics-teacher-starter-pack.md` | M4–M6 | 8 | 24 | `TH-MATH-M1-M6` |
| `PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md` | P1–P3 | 54 | 162 | `TH-BASIC-CORE-2008-2017` |
| `PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md` | P4–P6 | 62 | 186 | `TH-BASIC-CORE-2008-2017` |

Each lesson has an explicit objective code and three original formative questions with expected answers. The importer derives the grade from each objective code; the fallback-grade selector is not used for these packs.

## Current import gate

The three secondary packs use the existing `TH-MATH-M1-M6` catalogue and are ready for import as unpublished drafts. They are bundled into the teacher importer from the repository, so teachers can select them directly without downloading Markdown files.

The primary-specific `TH-MATH-P1-P6` catalogue remains `draft` pending its own academic approval. However, the national curriculum `TH-BASIC-CORE-2008-2017` is already active and contains the same 116 primary Mathematics objectives, all six P1–P6 grade alignments, and the verified 82 Must-Know / 34 Should-Know priority split. The two primary packs are therefore registered against this active national curriculum and are available in the teacher importer without changing the draft catalogue's status.

**Do not import primary P1–P6 packs against the secondary-only `TH-MATH-M1-M6` curriculum.** Use the active national curriculum `TH-BASIC-CORE-2008-2017`, select Mathematics, and allow the objective codes in each pack to resolve to the exact P1–P6 grade alignments. The separate `TH-MATH-P1-P6` catalogue remains draft and is not activated by this import.

## Authorized teacher import — primary and secondary Mathematics

1. Sign in with an authorized teacher account in the target school organization.
2. Open **Teacher Content Library → Import teacher pack** (`/teacher/content/import`).
3. Under **Organization access (teacher class)**, select one of your assigned classes in the target organization. This establishes organization access only; it does not change the selected class's curriculum, grade, subject, students or assignments.
4. For primary packs, select active curriculum `TH-BASIC-CORE-2008-2017`; for secondary packs, select `TH-MATH-M1-M6`.
5. Select subject **Mathematics (`MATH`)**.
6. Keep content language as **English (en)** for these English-first resources.
7. In **Load a prepared Mathematics pack from this repository**, select one pack. The selector appears only when both `TH-MATH-M1-M6` and Mathematics (`MATH`) are selected.
8. Review the detected lesson count, three questions per lesson, objective codes and inferred grade mappings. Resolve every mapping error before proceeding.
9. Choose **Import validated drafts** only when every lesson maps to its exact Mathematics objective and grade.
10. Repeat for the other two secondary packs. The existing Markdown file upload remains available for other teacher packs or a manually supplied revision.

Expected preview counts are shown in the selector: M1 has 9 lessons / 27 questions; M2–M3 has 24 / 72; M4–M6 has 8 / 24. The two primary packs (P1–P3: 54 / 162; P4–P6: 62 / 186) are registered against the active national core curriculum and are available alongside the secondary packs.

Expected preview counts:

- M1 pack: 9 lessons and 27 questions.
- M2–M3 pack: 24 lessons and 72 questions.
- M4–M6 pack: 8 lessons and 24 questions.

Do not select **Import assessment questions only** for these lesson packs. That option is reserved for a separate question-only pack.

## Draft and assessment behaviour

- Each lesson is created as a versioned content draft linked to its exact Mathematics objective and grade.
- Three short-answer question drafts are created for each lesson.
- Expected answers are stored in the protected evaluation-key table, not student-facing content.
- Questions use manual teacher review; nothing is auto-published.
- The importer checks existing import codes and verifies completeness before safely skipping a completed earlier import. Do not delete or edit existing records merely to retry an import.
- Teachers review and publish through the existing content and assessment workflows.

## Validation commands

Run both parser validators to validate all five packs against the actual TypeScript importer parser:

```powershell
npm.cmd run validate:maths-packs
npm.cmd run validate:maths-primary-packs
```

The national curriculum pack validator also checks that the five Mathematics packs cover 157 unique objective codes without cross-pack duplicates:

```powershell
npm.cmd run validate:national-curriculum-packs
```

Expected parser totals:

- Secondary: 41 lessons, 123 answer-keyed questions, 41 unique objective codes.
- Primary: 116 lessons, 348 answer-keyed questions, 116 unique objective codes, including the 82/34 priority split.
- Combined: 157 lessons and 471 answer-keyed questions.

## Current status

- Mathematics national master: 157 required objectives and 157 grade alignments verified.
- Secondary catalogue `TH-MATH-M1-M6`: 41 objectives aligned and classified Must-Know.
- Primary catalogue `TH-MATH-P1-P6`: 116 objectives aligned; 82 Must-Know and 34 Should-Know; catalogue remains draft pending approval.
- Five teacher packs: prepared and parser-validated (157 lessons, 471 answer-keyed questions).
- Secondary school-organization import: not yet run; requires an authorized teacher session.
- Primary school-organization import: available against the active `TH-BASIC-CORE-2008-2017` curriculum; the separate `TH-MATH-P1-P6` catalogue remains draft.
- No Maths pilot class, term, subject assignment or student membership is created by these pack files or their catalogue migrations.
- No content is published by the importer; all imported materials remain drafts for teacher review.

See `MATHS-ROLLOUT-READINESS.md` for the detailed rollout evidence and `PRIMARY-MATH-CURRICULUM-GAP-AUDIT.md` for the official primary indicator crosswalk.
