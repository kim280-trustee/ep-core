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
  assert.ok(page.includes('id: "' + pack.id + '"'), "Missing repository pack " + pack.id);
  assert.ok(page.includes('fileName: "' + pack.file + '"'), "Wrong or missing filename for " + pack.id);
  assert.ok(page.includes('curriculumCode: "' + pack.curriculum + '"'), "Wrong curriculum gate for " + pack.id);
  assert.ok(page.includes("lessonCount: " + pack.lessons + ","), "Wrong lesson count for " + pack.id);
  assert.ok(page.includes('from "../../../../docs/learning/maths/' + pack.file + '?raw";'), "Pack must be bundled as raw Markdown: " + pack.file);
}

assert.ok(page.includes("pack.curriculumCode === activeCurriculumCode && pack.subjectCode === activeSubjectCode"),
  "Repository packs must be filtered by both selected curriculum and Mathematics subject.");
assert.ok(page.includes("queryFn: () => learningContentService.listCurricula()"),
  "The selector must use the application's active curriculum catalogue.");
assert.ok(page.includes("Primary Mathematics remains separate in its own draft curriculum until academic approval."),
  "Primary Mathematics must remain separate and draft-only until academic approval.");
assert.ok(page.includes("function loadAllCompatibleRepositoryPacks()"),
  "Teachers must be able to load every compatible repository pack in one batch.");
assert.ok(page.includes("compatibleRepositoryMathsPacks.flatMap((pack) =>"),
  "The bulk repository action must combine only packs already filtered to the selected curriculum and subject.");
assert.ok(page.includes("Load all {compatibleRepositoryMathsPacks.length} compatible packs as one batch"),
  "The UI must expose a single action for loading all compatible prepared packs.");
assert.ok(page.includes('multiple onChange={handleFileChange}'),
  "The Markdown picker must support selecting multiple packs in one operation.");
assert.ok(page.includes("A multi-pack import requires explicit grade codes on every lesson"),
  "Multi-file imports must reject lessons without explicit grade codes rather than applying the fallback grade.");
assert.ok(page.includes("const totalBytes") && page.includes("20_000_000"),
  "Multi-file uploads must enforce a combined 20 MB size limit.");
assert.ok(page.includes('setRepositoryPackId("");') && page.includes("setParsedLessons([])"),
  "Changing academic scope must clear the selected repository pack and parsed preview.");
assert.ok(page.includes('setClassGroupId(event.target.value); setCurriculumId(""); setGradeLevelId(""); setSubjectId(""); clearLoadedPack();'),
  "Changing the authorized teacher class must clear a previously loaded pack.");
assert.ok(page.includes('setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); clearLoadedPack();'),
  "Changing curriculum must clear a previously loaded pack.");
assert.ok(page.includes("setSubjectId(event.target.value); clearLoadedPack();"),
  "Changing subject must clear a previously loaded pack.");
assert.ok(page.includes("setParsedLessons(parseTeacherPackMarkdown(pack.markdown))"),
  "Repository packs must pass through the production Markdown parser.");
assert.ok(page.includes("if (!resolved.rows.length || resolved.errors.length) return;"),
  "The import action must be blocked until objective mapping has no errors.");
assert.ok(page.includes("findExistingImportCodes("),
  "Repository pack imports must retain duplicate preflight.");
assert.ok(page.includes("All new items remain unpublished for teacher review") || page.includes("Nothing is published"),
  "The importer must retain draft-only publication safeguards.");

const totalSecondary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-M1-M6").reduce((sum, pack) => sum + pack.lessons, 0);
const totalPrimary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-P1-P6").reduce((sum, pack) => sum + pack.lessons, 0);
assert.equal(totalSecondary, 41, "Secondary M1–M6 registry total must remain 41 lessons.");
assert.equal(totalPrimary, 116, "Primary P1–P6 registry total must remain 116 lessons.");

process.stdout.write("PASS: repository Maths selector and batch import — five bundled packs, curriculum/subject isolation, multi-pack loading, explicit grade checks, bounded multi-file uploads, duplicate preflight and draft-only imports.\n");
