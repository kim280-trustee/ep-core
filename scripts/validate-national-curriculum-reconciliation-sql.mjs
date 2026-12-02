import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const sql = await readFile(resolve(process.cwd(), "docs/learning/national-curriculum-reconciliation.sql"), "utf8");
const guide = await readFile(resolve(process.cwd(), "docs/learning/NATIONAL-CURRICULUM-IMPORT-RECONCILIATION.md"), "utf8");
const executableSql = sql.replace(/^\s*--.*$/gm, "");

assert.match(sql, /READ-ONLY national curriculum reconciliation/i);
assert.match(sql, /'00000000-0000-0000-0000-000000000000'::uuid/,
  "The report must require an explicit isolated curriculum ID rather than silently selecting a live curriculum.");
assert.match(sql, /a\.required = true/,
  "Expected lesson counts must come from required curriculum alignments.");
assert.match(sql, /ci\.metadata->>'source' = 'central_teacher_pack'/,
  "Lesson counts must include only central teacher-pack imports.");
assert.match(sql, /ci\.metadata->>'curriculum_id'/,
  "Lesson counts must be scoped to the selected curriculum.");
assert.match(sql, /ci\.metadata->>'grade_level_id'/,
  "Grade-level lesson counts must be scoped to the alignment grade.");
assert.match(sql, /left\(q\.code, length\('EP-' \|\| ra\.objective_code \|\| '- '\)\)/,
  "Question coverage must be scoped to the imported objective code.");
assert.match(sql, /q\.code ~ '-M\[4-6\]-Q\[0-9\]\+\$'/,
  "Shared M4-M6 questions must be counted only against their matching grade suffix.");
assert.match(sql, /q\.code ~ \('-' \|\| ra\.grade_code \|\| '-Q\[0-9\]\+\$'\)/,
  "Shared question codes must match the current required grade.");
assert.match(sql, /left\(q\.code, length\('EP-' \|\| upper\(o\.code\) \|\| '- '\)\)/,
  "Subject-level question totals must exclude unrelated questions linked to the same objective.");
for (const [subject, lessons, questions] of [
  ["Thai Language",391,1173],
  ["Mathematics",157,471],
  ["Science and Technology",415,1245],
  ["Social Studies",540,1620],
  ["Health and Physical Education",279,837],
  ["Arts",357,1071],
  ["Occupations and Career",76,228],
  ["Foreign Languages",235,705],
]) {
  assert.ok(sql.includes("('" + subject + "'," + lessons + "," + questions + ")"),
    "Missing expected reconciliation totals for " + subject);
}
assert.doesNotMatch(executableSql, /\b(insert|update|delete|truncate|alter|drop|create|grant|revoke)\b/i,
  "The reconciliation SQL must remain read-only.");
assert.match(guide, /isolated, authorized environment/i);
assert.match(guide, /Do not run it against the KKC pilot database/i);
assert.match(guide, /lesson and question deltas must both be zero/i);

process.stdout.write("PASS: national curriculum reconciliation is read-only, curriculum/grade scoped, objective-code scoped and matches all eight audited subject totals.\n");
