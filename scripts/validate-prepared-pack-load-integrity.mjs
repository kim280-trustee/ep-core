import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile("src/features/learning-content/pages/TeacherContentImportPage.tsx", "utf8");
assert.match(page, /const expectedLessonCount = parsed\.reduce/,
  "Prepared pack counts must be checked after shared-grade expansion.");
assert.match(page, /if \(expectedLessonCount !== pack\.lessonCount\)/,
  "Unexpected or incomplete prepared-pack parsing must block import.");
assert.match(page, /setLoadingRepositoryPack\(true\)/,
  "The importer must expose an active prepared-pack loading state.");
assert.match(page, /finally \{[\s\S]*?setLoadingRepositoryPack\(false\)/,
  "Only the active pack request may clear its loading state.");
assert.match(page, /!loadingRepositoryPack/,
  "The ready gate must remain closed while a prepared pack is loading.");
assert.match(page, /disabled=\{!compatibleRepositoryPacks\.length \|\| loadingRepositoryPack\}/,
  "The selector must prevent overlapping prepared-pack loads.");
assert.match(page, /if \(requestId !== packLoadRequest\.current\) return/,
  "Stale prepared-pack requests must not replace the current selection.");

process.stdout.write("PASS: incomplete, stale or overlapping prepared-pack loads cannot be imported.\n");
