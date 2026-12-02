import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const parserPath = resolve(root, "src/features/learning-content/utils/teacher-pack-parser.ts");
const pagePath = resolve(root, "src/features/learning-content/pages/PlatformCurriculumBatchImportPage.tsx");
const migrationPath = resolve(root, "supabase/migrations/20261202000300_expand_shared_curriculum_lessons_by_grade.sql");
const [parserSource, pageSource, migrationSource] = await Promise.all([
  readFile(parserPath, "utf8"),
  readFile(pagePath, "utf8"),
  readFile(migrationPath, "utf8"),
]);
const compiled = ts.transpileModule(parserSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.equal(compiled.diagnostics?.length ?? 0, 0, "Teacher-pack parser must transpile cleanly.");
const parserUrl = "data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64");
const { extractTeacherPackGradeCodes } = await import(parserUrl);

const sharedCases = [
  "TH1.1-M4-6-01",
  "SO1.1-M46-01",
  "HPE-M46-01",
  "ARTS-M46-01",
  "CAREER-M46-01",
  "FL-M46-01",
];
for (const code of sharedCases) {
  assert.deepEqual(
    extractTeacherPackGradeCodes(code),
    ["M4", "M5", "M6"],
    code + " must expand to all three upper-secondary grades.",
  );
}
for (const code of ["SO2.1-P4-03", "HPE-M1-01", "FL-M3-12"]) {
  assert.equal(extractTeacherPackGradeCodes(code).length, 1, code + " must remain grade-specific.");
}

assert.match(pageSource, /extractTeacherPackGradeCodes/,
  "The central batch importer must use the shared parser grade resolver.");
assert.match(pageSource, /const targetGradeCodes = extractTeacherPackGradeCodes\(code\)/,
  "The batch importer must derive target grades from the parser rather than a second regex.");
assert.match(pageSource, /targetGradeCodes\.map\(\(gradeCodeValue\) =>/,
  "Every resolved grade must map to its own curriculum grade row.");
assert.match(pageSource, /targetGrades\.every\(\(grade\) => grade && mappings\.some/,
  "Every expanded grade must have a required objective alignment.");
assert.match(pageSource, /shared \? `\$\{grade\.code\}-` : ""/,
  "Shared question codes must include the specific grade to prevent collisions.");
assert.doesNotMatch(pageSource, /const shared = \/\(\?:\^\|\[-_\]\)M46/,
  "The importer must not use the former M46-only shared-grade detector.");
assert.ok(migrationSource.includes("M(46|4-6)"),
  "The SQL importer must add grade-specific lesson-code suffixes for both M46 and M4-6 objectives.");

process.stdout.write("PASS: central batch importer resolves both M46 and M4-6 shared codes into separate M4/M5/M6 lessons and grade-scoped questions.\n");
