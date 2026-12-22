import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const page = await readFile(resolve(root, "src/features/learning-content/pages/TeacherContentImportPage.tsx"), "utf8");
const repository = await readFile(resolve(root, "src/features/learning-content/repositories/learning-content.repository.ts"), "utf8");
const method = repository.match(/async listAlignments[\\s\\S]*?\\n  },/)?.[0] ?? "";

assert.match(page, /const expectedLessonCount = parsed\\.reduce/,
  "Prepared pack counts must be checked after shared-grade expansion.");
assert.match(page, /if \\(expectedLessonCount !== pack\\.lessonCount\\)/,
  "Unexpected or incomplete prepared-pack parsing must block import.");
assert.match(page, /setLoadingRepositoryPack\\(true\\)/,
  "The importer must expose an active prepared-pack loading state.");
assert.match(page, /finally \\{[\\s\\S]*?setLoadingRepositoryPack\\(false\\)/,
  "Only the active pack request may clear its loading state.");
assert.match(page, /!loadingRepositoryPack/,
  "The ready gate must remain closed while a prepared pack is loading.");
assert.match(page, /disabled=\\{!compatibleRepositoryPacks\\.length \\|\\| loadingRepositoryPack\\}/,
  "The selector must prevent overlapping prepared-pack loads.");
assert.match(page, /if \\(requestId !== packLoadRequest\\.current\\) return/,
  "Stale prepared-pack requests must not replace the current selection.");
assert.match(method, /const pageSize = 1000/,
  "Objective alignment reads must be paginated while the importer resolves prepared packs.");
assert.match(method, /\\.range\\(from, from \\+ pageSize - 1\\)/,
  "Objective alignment pagination must apply an explicit page range.");

const parserSource = await readFile(resolve(root, "src/features/learning-content/utils/teacher-pack-parser.ts"), "utf8");
const compiled = ts.transpileModule(parserSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
if (compiled.diagnostics?.length) {
  for (const diagnostic of compiled.diagnostics) {
    process.stderr.write("Parser TypeScript error: " + ts.flattenDiagnosticMessageText(diagnostic.messageText, "\\n") + "\\n");
  }
  process.exit(1);
}
const parserUrl = "data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64");
const { parseTeacherPackMarkdown, extractTeacherPackGradeCodes } = await import(parserUrl);

const registry = page.match(/const repositoryTeacherPacks = \\[([\\s\\S]*?)\\] as const;/)?.[1] ?? "";
const packs = [...registry.matchAll(/\\{\\s*id:\\s*"([^"]+)"[\\s\\S]*?fileName:\\s*"([^"]+)"[\\s\\S]*?curriculumCode:\\s*"([^"]+)"[\\s\\S]*?subjectCode:\\s*"([^"]+)"[\\s\\S]*?lessonCount:\\s*(\\d+)[\\s\\S]*?loadMarkdown:\\s*\\(\\)\\s*=>\\s*import\\("([^"]+)"\\)/g)]
  .map((match) => ({
    id: match[1],
    fileName: match[2],
    curriculumCode: match[3],
    subjectCode: match[4],
    lessonCount: Number(match[5]),
    source: match[6],
  }));
assert.equal(packs.length, 48, "All 48 prepared packs must be registered.");
assert.equal(new Set(packs.map((pack) => pack.id)).size, 48, "Prepared pack IDs must be unique.");
assert.equal(new Set(packs.map((pack) => pack.subjectCode)).size, 14, "All 14 prepared subject categories must be represented.");

for (const pack of packs) {
  const markdownPath = pack.source.replace("../../../../", "").replace("?raw", "");
  const markdown = await readFile(resolve(root, markdownPath), "utf8");
  const parsed = parseTeacherPackMarkdown(markdown);
  const expandedLessonCount = parsed.reduce(
    (count, lesson) => count + Math.max(1, extractTeacherPackGradeCodes(lesson.objectiveCode).length),
    0,
  );
  assert.equal(expandedLessonCount, pack.lessonCount,
    pack.id + ": registry count must match the actual parser's grade-expanded lesson count.");
}

process.stdout.write("PASS: all 48 prepared packs load, parse and match their grade-expanded lesson counts; stale or incomplete loads are blocked.\\n");
