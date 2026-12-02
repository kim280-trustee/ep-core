import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const manifestSource = await readFile(resolve(process.cwd(), "src/features/learning-content/utils/national-curriculum-pack-manifest.ts"), "utf8");
const compiled = ts.transpileModule(manifestSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.equal(compiled.diagnostics?.length ?? 0, 0, "National pack manifest must transpile without diagnostics.");
const manifestModule = await import("data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64"));
const page = await readFile(resolve(process.cwd(), "src/features/learning-content/pages/PlatformCurriculumBatchImportPage.tsx"), "utf8");
const { NATIONAL_CURRICULUM_PACK_MANIFEST, NATIONAL_CURRICULUM_SUBJECT_EXPECTATIONS, buildNationalCurriculumPreflight } = manifestModule;
assert.equal(NATIONAL_CURRICULUM_PACK_MANIFEST.length, 41, "The official national pack manifest must contain 41 files.");

const sharedBySubject = {
  "Thai Language": 36,
  "Mathematics": 0,
  "Science and Technology": 0,
  "Social Studies": 61,
  "Health and Physical Education": 29,
  "Arts": 39,
  "Occupations and Career": 11,
  "Foreign Languages": 21,
};
const remainingShared = { ...sharedBySubject };
const fixtures = NATIONAL_CURRICULUM_PACK_MANIFEST.map((entry) => {
  const sharedOutcomeCount = Math.min(entry.sourceLessons, remainingShared[entry.subject]);
  remainingShared[entry.subject] -= sharedOutcomeCount;
  const expandedLessonCount = entry.sourceLessons + (sharedOutcomeCount * 2);
  return {
    name: entry.fileName,
    lessonCount: entry.sourceLessons,
    expandedLessonCount,
    questionCount: expandedLessonCount * 3,
    sharedOutcomeCount,
  };
});
assert.deepEqual(Object.values(remainingShared), Array(8).fill(0), "Shared-outcome fixtures must be allocated across every subject pack.");

const full = buildNationalCurriculumPreflight(fixtures, true);
assert.equal(full.complete, true, "A complete manifest with audited totals must pass the national batch gate.");
assert.deepEqual(full.issues, [], "A valid full national batch must have no preflight issues.");
assert.equal(full.selectedPacks, 41);
assert.equal(full.sourceLessons, 2056);
assert.equal(full.expandedLessons, 2450);
assert.equal(full.questions, 7350);
assert.equal(full.sharedOutcomes, 197);
for (const subject of full.subjects) {
  const expected = NATIONAL_CURRICULUM_SUBJECT_EXPECTATIONS[subject.subject];
  assert.equal(subject.sourceLessons, expected.sourceLessons, subject.subject + " source total mismatch.");
  assert.equal(subject.expandedLessons, expected.expandedLessons, subject.subject + " expanded lesson total mismatch.");
  assert.equal(subject.questions, expected.questions, subject.subject + " question total mismatch.");
}

const partial = buildNationalCurriculumPreflight(fixtures.slice(0, 40), true);
assert.equal(partial.complete, false);
assert.ok(partial.issues.some((issue) => issue.includes("exactly 41 packs")));
assert.ok(partial.issues.some((issue) => issue.includes("Missing national packs")));
const optionalPartial = buildNationalCurriculumPreflight(fixtures.slice(0, 4), false);
assert.equal(optionalPartial.issues.length, 0, "Partial subject imports must remain supported when full-set mode is off.");

const wrongCount = fixtures.map((pack, index) => index === 0 ? { ...pack, lessonCount: pack.lessonCount + 1 } : pack);
const wrongCountReport = buildNationalCurriculumPreflight(wrongCount, true);
assert.equal(wrongCountReport.complete, false);
assert.ok(wrongCountReport.issues.some((issue) => issue.includes("expected 80 source lessons")));

const unexpected = buildNationalCurriculumPreflight([...fixtures, {
  name: "unlisted-pack.md", lessonCount: 1, expandedLessonCount: 1, questionCount: 3, sharedOutcomeCount: 0,
}], true);
assert.equal(unexpected.complete, false);
assert.ok(unexpected.issues.some((issue) => issue.includes("Files outside the national manifest")));

assert.match(page, /Require the complete 41-pack national batch/);
assert.match(page, /validationErrors\.length === 0/);
assert.match(page, /buildNationalCurriculumPreflight/);

process.stdout.write("PASS: the 41-pack manifest and preflight gate reconcile 2,056 source lessons, 197 shared outcomes, 2,450 grade-specific lessons and 7,350 questions. Missing files, unexpected files and incorrect pack counts block full-national mode; partial imports remain supported. Source Markdown parser validation remains covered by the national-pack validation workflow.\n");
