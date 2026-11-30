import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const pagePath = resolve(process.cwd(), "src/features/learning-content/pages/TeacherContentImportPage.tsx");
const page = await readFile(pagePath, "utf8");

const expectedPacks = [
  { id: "maths-primary-p1-p3", file: "PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md", curriculum: "TH-MATH-P1-P6", lessons: 54 },
  { id: "maths-primary-p4-p6", file: "PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md", curriculum: "TH-MATH-P1-P6", lessons: 62 },
  { id: "maths-m1", file: "M1-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 9 },
  { id: "maths-m2-m3", file: "M2-M3-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 24 },
  { id: "maths-m4-m6", file: "M4-M6-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 8 },
];

for (const pack of expectedPacks) {
  assert.match(page, new RegExp('id: "' + pack.id + '"'), "Missing repository pack " + pack.id);
  assert.match(page, new RegExp('fileName: "' + pack.file + '"'), "Wrong or missing filename for " + pack.id);
  assert.match(page, new RegExp('curriculumCode: "' + pack.curriculum + '"'), "Wrong curriculum gate for " + pack.id);
  assert.match(page, new RegExp('lessonCount: ' + pack.lessons + '(?:,|\\n)'), "Wrong lesson count for " + pack.id);
  assert.match(page, new RegExp('import .* from ".*' + pack.file.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&") + '\\?raw"'), "Pack must be bundled as raw Markdown: " + pack.file);
}

assert.match(page, /pack\.curriculumCode === activeCurriculumCode && pack\.subjectCode === activeSubjectCode/,
  "Repository packs must be filtered by both selected curriculum and Mathematics subject.");
assert.match(page, /queryFn: \(\) => learningContentService\.listCurricula\(\)/,
  "The selector must use the application's active curriculum catalogue.");
assert.match(page, /Primary P1–P6 packs remain unavailable here until their separate curriculum receives academic approval/,
  "The primary curriculum approval gate must remain visible to teachers.");
assert.match(page, /function clearLoadedPack\(\)[\s\S]*?setRepositoryPackId\("\"\);[\s\S]*?setParsedLessons\(\[\]\)/,
  "Changing academic scope must clear the selected repository pack and parsed preview.");
assert.match(page, /onChange=\{\(event\) => \{ setClassGroupId\(event\.target\.value\);[\s\S]*?clearLoadedPack\(\); \}\}/,
  "Changing the authorized teacher class must clear a previously loaded pack.");
assert.match(page, /onChange=\{\(event\) => \{ setCurriculumId\(event\.target\.value\);[\s\S]*?clearLoadedPack\(\); \}\}/,
  "Changing curriculum must clear a previously loaded pack.");
assert.match(page, /onChange=\{\(event\) => \{ setSubjectId\(event\.target\.value\); clearLoadedPack\(\); \}\}/,
  "Changing subject must clear a previously loaded pack.");
assert.match(page, /setParsedLessons\(parseTeacherPackMarkdown\(pack\.markdown\)\)/,
  "Repository packs must pass through the production Markdown parser.");
assert.match(page, /if \(!resolved\.rows\.length \|\| resolved\.errors\.length\) return;/,
  "The import action must be blocked until objective mapping has no errors.");
assert.match(page, /findExistingImportCodes\(/,
  "Repository pack imports must retain duplicate preflight.");
assert.match(page, /All new items remain unpublished for teacher review|Nothing is published/,
  "The importer must retain draft-only publication safeguards.");

const totalSecondary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-M1-M6").reduce((sum, pack) => sum + pack.lessons, 0);
const totalPrimary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-P1-P6").reduce((sum, pack) => sum + pack.lessons, 0);
assert.equal(totalSecondary, 41, "Secondary M1–M6 registry total must remain 41 lessons.");
assert.equal(totalPrimary, 116, "Primary P1–P6 registry total must remain 116 lessons.");

process.stdout.write("PASS: repository Maths selector — five bundled packs, correct curriculum/subject gates, stale-selection resets, parser validation, duplicate preflight and draft-only imports.\\n");
