import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = await readFile(
  resolve(process.cwd(), "src/features/learning-content/pages/TeacherContentLibraryPage.tsx"),
  "utf8",
);
const gradeLevelsQuery = source.match(/const gradeLevels = useQuery\(\{([\s\S]*?)\n  \}\);/)?.[1] ?? "";
const gradeAlignmentsQuery = source.match(/const gradeObjectiveAlignments = useQuery\(\{([\s\S]*?)\n  \}\);/)?.[1] ?? "";
const gradeSelect = source.match(/<select value=\{gradeLevelId\}[\s\S]*?<\/select>/)?.[0] ?? "";

assert.ok(gradeLevelsQuery.length > 0, "The Teacher Content Library must load grade-level options.");
assert.match(gradeLevelsQuery, /queryFn:\s*\(\)\s*=>\s*learningContentService\.listGradeLevels\(curriculumId\)/,
  "The grade selector must use the repository's curriculum-scoped or all-curricula catalogue query.");
assert.match(gradeLevelsQuery, /enabled:\s*Boolean\(user\?\.id\)/,
  "Active grade levels must load for teachers even when All curricula is selected.");
assert.ok(gradeSelect.length > 0, "The grade-level selector must be present.");
assert.match(gradeSelect, /curricula\.data\?\.find\(\(curriculum\) => curriculum\.id === item\.curriculumId\)/,
  "All-curricula grade options must show their curriculum to distinguish duplicate grade names.");
assert.doesNotMatch(gradeSelect, /disabled=\{[^}]*!curriculumId/,
  "The grade selector must not be disabled merely because no curriculum filter is selected.");
assert.match(gradeAlignmentsQuery, /listAlignments\(undefined,\s*curriculumId\s*\|\|\s*undefined,\s*gradeLevelId\)/,
  "Grade objective alignments must support filtering by grade across all curricula.");
assert.match(gradeAlignmentsQuery, /enabled:\s*Boolean\(user\?\.id\s*&&\s*gradeLevelId\)/,
  "Selecting a grade must load its objective alignments without requiring a curriculum selection.");
assert.match(source, /mappedObjectiveIds\.some\(\(id\)\s*=>\s*gradeObjectiveIds\.has\(id\)\)/,
  "Content filtering must match linked learning objectives against the selected grade.");
assert.match(source, /setCurriculumId\(value\);\s*setGradeLevelId\(""\);/,
  "Changing curriculum must clear a previously selected grade to prevent stale cross-curriculum filters.");

process.stdout.write("PASS: Teacher Content Library grade filter works with All curricula and applies grade objective alignments.\n");
