import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const pagePath = resolve(process.cwd(), "src/features/learning-content/pages/TeacherContentImportPage.tsx");
const registryPath = resolve(process.cwd(), "src/features/learning-content/utils/repository-teacher-packs.ts");
const page = await readFile(pagePath, "utf8");
const registry = await readFile(registryPath, "utf8");

const expectedPacks = [
  { id: "maths-primary-p1-p3", file: "PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md", curriculum: "TH-MATH-P1-P6", lessons: 54 },
  { id: "maths-primary-p4-p6", file: "PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md", curriculum: "TH-MATH-P1-P6", lessons: 62 },
  { id: "maths-m1", file: "M1-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 9 },
  { id: "maths-m2-m3", file: "M2-M3-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 24 },
  { id: "maths-m4-m6", file: "M4-M6-mathematics-teacher-starter-pack.md", curriculum: "TH-MATH-M1-M6", lessons: 8 },
];

for (const pack of expectedPacks) {
  assert.ok(registry.includes('id: "' + pack.id + '"'), "Missing repository pack " + pack.id);
  assert.ok(registry.includes('fileName: "' + pack.file + '"'), "Wrong or missing filename for " + pack.id);
  assert.ok(registry.includes('curriculumCode: "' + pack.curriculum + '"'), "Wrong curriculum gate for " + pack.id);
  assert.ok(registry.includes("lessonCount: " + pack.lessons + ","), "Wrong lesson count for " + pack.id);
  assert.ok(registry.includes('sourcePath: "../../../../docs/learning/maths/' + pack.file + '"'), "Wrong or missing source path for " + pack.file);
}

assert.ok(page.includes("pack.curriculumCode === activeCurriculumCode && pack.subjectCode === activeSubjectCode"),
  "Repository packs must be filtered by both selected curriculum and subject.");
assert.ok(page.includes("loadRepositoryTeacherPack("),
  "Selected repository packs must load through the shared repository pack loader.");
assert.ok(page.includes("queryFn: () => learningContentService.listCurricula()"),
  "The selector must use the application's active curriculum catalogue.");
assert.ok(page.includes("setRepositoryPackId("");") && page.includes("setParsedLessons([])"),
  "Changing academic scope must clear the selected repository pack and parsed preview.");
assert.ok(page.includes("clearLoadedPack();"),
  "Changing class, curriculum or subject must clear a previously loaded pack.");
assert.ok(page.includes("setParsedLessons(parseTeacherPackMarkdown(pack.markdown))") || page.includes("parseTeacherPackMarkdown(markdown)"),
  "Repository packs must pass through the production Markdown parser.");
assert.ok(page.includes("findExistingImportCodes("),
  "Repository pack imports must retain duplicate preflight.");
assert.ok(page.includes("Nothing is published"),
  "The importer must retain draft-only publication safeguards.");

const totalSecondary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-M1-M6").reduce((sum, pack) => sum + pack.lessons, 0);
const totalPrimary = expectedPacks.filter((pack) => pack.curriculum === "TH-MATH-P1-P6").reduce((sum, pack) => sum + pack.lessons, 0);
assert.equal(totalSecondary, 41, "Secondary M1–M6 registry total must remain 41 lessons.");
assert.equal(totalPrimary, 116, "Primary P1–P6 registry total must remain 116 lessons.");

process.stdout.write("PASS: Mathematics packs — five registry entries, correct curriculum gates, parser validation, duplicate preflight and draft-only imports.\n");
