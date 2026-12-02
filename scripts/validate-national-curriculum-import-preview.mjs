import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

async function loadTypeScriptModule(path) {
  const source = await readFile(resolve(process.cwd(), path), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics?.length ?? 0, 0, path + " must transpile without diagnostics.");
  return import("data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64"));
}

const parser = await loadTypeScriptModule("src/features/learning-content/utils/teacher-pack-parser.ts");
const manifestModule = await loadTypeScriptModule("src/features/learning-content/utils/national-curriculum-pack-manifest.ts");
const page = await readFile(resolve(process.cwd(), "src/features/learning-content/pages/PlatformCurriculumBatchImportPage.tsx"), "utf8");
const { NATIONAL_CURRICULUM_PACK_MANIFEST, buildNationalCurriculumPreflight } = manifestModule;
assert.equal(NATIONAL_CURRICULUM_PACK_MANIFEST.length, 41, "The official national pack manifest must contain 41 files.");

const actualPacks = [];
for (const entry of NATIONAL_CURRICULUM_PACK_MANIFEST) {
  const markdown = await readFile(resolve(process.cwd(), entry.path), "utf8");
  const lessons = parser.parseTeacherPackMarkdown(markdown);
  const gradeCodes = lessons.map((lesson) => parser.extractTeacherPackGradeCodes(lesson.objectiveCode));
  actualPacks.push({
    name: entry.fileName,
    lessonCount: lessons.length,
    expandedLessonCount: gradeCodes.reduce((sum, grades) => sum + grades.length, 0),
    questionCount: lessons.reduce((sum, lesson, index) => sum + lesson.questions.length * gradeCodes[index].length, 0),
    sharedOutcomeCount: gradeCodes.filter((grades) => grades.length === 3).length,
  });
}

const full = buildNationalCurriculumPreflight(actualPacks, true);
assert.equal(full.complete, true, "All official source packs must pass the complete national batch gate.");
assert.deepEqual(full.issues, [], "A valid full national batch must have no preflight issues.");
assert.equal(full.selectedPacks, 41);
assert.equal(full.sourceLessons, 2056);
assert.equal(full.expandedLessons, 2450);
assert.equal(full.questions, 7350);
assert.equal(full.sharedOutcomes, 197);
for (const subject of full.subjects) {
  assert.equal(subject.sourceLessons, subject.expectedSourceLessons, subject.subject + " source total mismatch.");
  assert.equal(subject.expandedLessons, subject.expectedExpandedLessons, subject.subject + " expanded lesson total mismatch.");
  assert.equal(subject.questions, subject.expectedQuestions, subject.subject + " question total mismatch.");
}

const partial = buildNationalCurriculumPreflight(actualPacks.slice(0, 40), true);
assert.equal(partial.complete, false);
assert.ok(partial.issues.some((issue) => issue.includes("exactly 41 packs")));
assert.ok(partial.issues.some((issue) => issue.includes("Missing national packs")));
const optionalPartial = buildNationalCurriculumPreflight(actualPacks.slice(0, 4), false);
assert.equal(optionalPartial.issues.length, 0, "Partial subject imports must remain supported when full-set mode is off.");

const wrongCount = actualPacks.map((pack, index) => index === 0 ? { ...pack, lessonCount: pack.lessonCount + 1 } : pack);
const wrongCountReport = buildNationalCurriculumPreflight(wrongCount, true);
assert.equal(wrongCountReport.complete, false);
assert.ok(wrongCountReport.issues.some((issue) => issue.includes("expected 80 source lessons")));

const unexpected = buildNationalCurriculumPreflight([...actualPacks, {
  name: "unlisted-pack.md", lessonCount: 1, expandedLessonCount: 1, questionCount: 3, sharedOutcomeCount: 0,
}], true);
assert.equal(unexpected.complete, false);
assert.ok(unexpected.issues.some((issue) => issue.includes("Files outside the national manifest")));

assert.match(page, /Require the complete 41-pack national batch/);
assert.match(page, /validationErrors\.length === 0/);
assert.match(page, /buildNationalCurriculumPreflight/);

process.stdout.write("PASS: all 41 official packs match the importer parser and manifest: 2,056 source lessons, 197 shared outcomes, 2,450 grade-specific lessons and 7,350 questions. Missing files, unexpected files and incorrect pack counts block full-national mode; partial imports remain supported.\n");
