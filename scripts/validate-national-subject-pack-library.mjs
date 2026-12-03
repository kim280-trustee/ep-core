import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const manifest = await readFile("src/features/learning-content/utils/repository-teacher-packs.ts", "utf8");
const page = await readFile("src/features/learning-content/pages/TeacherContentImportPage.tsx", "utf8");
const packLines = manifest.split("\n").filter((line) => line.trim().startsWith("{ id:"));
assert.equal(packLines.length, 41, "All 41 national source packs must be registered.");

const expected = {
  "THAI-LANGUAGE": 319,
  MATH: 157,
  SCI: 415,
  "SOCIAL-STUDIES": 418,
  "HEALTH-PE": 221,
  ARTS: 279,
  CAREER: 54,
  "FOREIGN-LANGUAGES": 193,
};
const totals = Object.fromEntries(Object.keys(expected).map((key) => [key, 0]));
const ids = new Set();
const paths = new Set();
for (const line of packLines) {
  const id = line.match(/id: "([^"]+)"/)?.[1];
  const sourcePath = line.match(/sourcePath: "([^"]+)"/)?.[1];
  const subjectCode = line.match(/subjectCode: "([^"]+)"/)?.[1];
  const curriculumCode = line.match(/curriculumCode: "([^"]+)"/)?.[1];
  const lessonCount = Number(line.match(/lessonCount: (\d+)/)?.[1]);
  const languageCode = line.match(/languageCode: "(en|th)"/)?.[1];
  assert.ok(id && !ids.has(id), "Pack IDs must be present and unique.");
  assert.ok(sourcePath && !paths.has(sourcePath), "Source paths must be present and unique.");
  assert.ok(curriculumCode && languageCode, "Each pack must declare its curriculum and content language.");
  assert.ok(Number.isInteger(lessonCount) && lessonCount > 0, "Each pack must declare its audited source lesson count.");
  assert.ok(Object.hasOwn(totals, subjectCode), "Unexpected subject code: " + subjectCode);
  await readFile(sourcePath.replace("../../../../", ""));
  ids.add(id);
  paths.add(sourcePath);
  totals[subjectCode] += lessonCount;
}
assert.deepEqual(totals, expected, "Manifest source totals must match all eight audited learning areas.");
assert.equal(Object.values(totals).reduce((sum, count) => sum + count, 0), 2056);
assert.ok(manifest.includes("import.meta.glob<string>("), "Repository packs must be lazy-loaded.");
assert.ok(manifest.includes('query: "?raw", import: "default"'), "Markdown must be loaded as raw text.");
assert.ok(page.includes("repositoryTeacherPacks.filter("), "Importer must filter packs by curriculum and subject.");
assert.ok(page.includes("loadRepositoryTeacherPack(packId)"), "Importer must load the selected repository pack.");
assert.ok(page.includes("pack.lessonCount"), "Importer must check the parser lesson count.");
assert.ok(page.includes("setLanguageCode(pack.languageCode)"), "Importer must apply each pack's authored language.");
assert.ok(page.includes("Repository curriculum packs"), "Teacher UI must describe the repository curriculum library.");

process.stdout.write("PASS: 41 repository packs, eight national subjects, 2,056 source lessons, exact curriculum/subject gates, lazy loading and language defaults.\n");
