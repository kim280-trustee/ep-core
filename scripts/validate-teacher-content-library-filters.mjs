import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const source = await readFile(resolve(process.cwd(), "src/features/learning-content/pages/TeacherContentLibraryPage.tsx"), "utf8");
const gradeLevelsQuery = source.match(/const gradeLevels = useQuery\(\{([\s\S]*?)\n  \}\);/)?.[1] ?? "";
const gradeAlignmentsQuery = source.match(/const gradeObjectiveAlignments = useQuery\(\{([\s\S]*?)\n  \}\);/)?.[1] ?? "";
const gradeSelect = source.match(/<select value=\{gradeLevelId\}[\s\S]*?<\/select>/)?.[0] ?? "";

assert.ok(gradeLevelsQuery, "Grade-level options must load.");
assert.match(gradeLevelsQuery, /listGradeLevels\(curriculumId\)/);
assert.match(gradeLevelsQuery, /enabled:\s*Boolean\(user\?\.id\)/, "Grade levels must load when All curricula is selected.");
assert.match(gradeAlignmentsQuery, /listAlignments\(undefined,\s*curriculumId\s*\|\|\s*undefined,\s*gradeLevelId\)/);
assert.match(gradeAlignmentsQuery, /enabled:\s*Boolean\(user\?\.id\s*&&\s*gradeLevelId\)/);
assert.ok(gradeSelect, "The grade selector must exist.");
assert.doesNotMatch(gradeSelect, /disabled=\{[^}]*!curriculumId/, "The grade selector must remain available under All curricula.");
assert.match(gradeSelect, /curricula\.data\?\.find\(\(curriculum\) => curriculum\.id === item\.curriculumId\)/, "Grade options must identify their curriculum.");
assert.match(source, /mappedObjectiveIds\.some\(\(id\) => gradeObjectiveIds\.has\(id\)\)/);
assert.match(source, /setCurriculumId\(value\);\s*setGradeLevelId\("?"?"\);/);

process.stdout.write("PASS: Teacher Content Library grade filtering supports All curricula and objective alignment.\\n");
