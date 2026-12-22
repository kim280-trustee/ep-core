import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = await readFile(
  resolve(process.cwd(), "src/features/learning-content/pages/TeacherContentLibraryPage.tsx"),
  "utf8",
);

assert.match(source, /queryKey:\s*\["learning",\s*"grade-levels",\s*curriculumId\]/,
  "Grade-level options must remain keyed by the selected curriculum.");
assert.match(source, /queryFn:\s*\(\)\s*=>\s*learningContentService\.listGradeLevels\(curriculumId\)/,
  "The grade selector must use the repository's curriculum-scoped or all-curricula catalogue query.");
assert.match(source, /enabled:\s*Boolean\(user\?\.id\)/,
  "Active grade levels must load for teachers even when All curricula is selected.");
assert.match(source, /disabled=\{gradeLevels\.isPending\s*\|\|\s*!gradeLevels\.data\?\.length\}/,
  "The grade selector must not be disabled merely because no curriculum filter is selected.");
assert.match(source, /listAlignments\(undefined,\s*curriculumId\s*\|\|\s*undefined,\s*gradeLevelId\)/,
  "Grade objective alignments must support filtering by grade across all curricula.");
assert.match(source, /enabled:\s*Boolean\(user\?\.id\s*&&\s*gradeLevelId\)/,
  "Selecting a grade must load its objective alignments without requiring a curriculum selection.");
assert.match(source, /mappedObjectiveIds\.some\(\(id\)\s*=>\s*gradeObjectiveIds\.has\(id\)\)/,
  "Content filtering must match linked learning objectives against the selected grade.");
assert.match(source, /setCurriculumId\(value\);\s*setGradeLevelId\(""\);/,
  "Changing curriculum must clear a previously selected grade to prevent stale cross-curriculum filters.");

process.stdout.write("PASS: Teacher Content Library grade filter works with All curricula and applies grade objective alignments.\\n");
