import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const parserPath = resolve(root, "src/features/learning-content/utils/teacher-pack-parser.ts");
const parserSource = await readFile(parserPath, "utf8");
const compiled = ts.transpileModule(parserSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.equal(compiled.diagnostics?.length ?? 0, 0, "Teacher-pack parser must transpile without diagnostics.");
const parserUrl = "data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64");
const { parseTeacherPackMarkdown, extractTeacherPackGradeCodes } = await import(parserUrl);

const packs = [
  ["Thai Language","docs/learning/thai-language/THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md",80],
  ["Thai Language","docs/learning/thai-language/THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md",100],
  ["Thai Language","docs/learning/thai-language/THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md",103],
  ["Thai Language","docs/learning/thai-language/THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md",36],
  ["Mathematics","docs/learning/maths/M1-mathematics-teacher-starter-pack.md",9],
  ["Mathematics","docs/learning/maths/M2-M3-mathematics-teacher-starter-pack.md",24],
  ["Mathematics","docs/learning/maths/M4-M6-mathematics-teacher-starter-pack.md",8],
  ["Mathematics","docs/learning/maths/PRIMARY-MATHEMATICS-P1-P3-TEACHER-STARTER-PACK.md",54],
  ["Mathematics","docs/learning/maths/PRIMARY-MATHEMATICS-P4-P6-TEACHER-STARTER-PACK.md",62],
  ["Science and Technology","docs/learning/science/P1-P3-science-w1-w3-teacher-starter-pack.md",42],
  ["Science and Technology","docs/learning/science/P4-P6-science-w1-w3-teacher-starter-pack.md",69],
  ["Science and Technology","docs/learning/science/SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md",28],
  ["Science and Technology","docs/learning/science/SCIENCE-M1-M3-COMPLETE-IMPORT.md",174],
  ["Science and Technology","docs/learning/science/SCIENCE-M4-M6-COMPLETE-IMPORT.md",102],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md",104],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md",38],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md",36],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md",39],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md",45],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md",45],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md",50],
  ["Social Studies","docs/learning/social-studies/SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md",61],
  ["Health and Physical Education","docs/learning/health-pe/HEALTH-PE-P1-P3-TEACHER-STARTER-PACK.md",54],
  ["Health and Physical Education","docs/learning/health-pe/HEALTH-PE-P4-P6-TEACHER-STARTER-PACK.md",66],
  ["Health and Physical Education","docs/learning/health-pe/HEALTH-PE-M1-M3-TEACHER-STARTER-PACK.md",72],
  ["Health and Physical Education","docs/learning/health-pe/HEALTH-PE-M4-M6-SHARED-TEACHER-STARTER-PACK.md",29],
  ["Arts","docs/learning/arts/ARTS-P1-P3-TEACHER-STARTER-PACK.md",72],
  ["Arts","docs/learning/arts/ARTS-P4-TEACHER-STARTER-PACK.md",29],
  ["Arts","docs/learning/arts/ARTS-P5-TEACHER-STARTER-PACK.md",26],
  ["Arts","docs/learning/arts/ARTS-P6-TEACHER-STARTER-PACK.md",27],
  ["Arts","docs/learning/arts/ARTS-M1-TEACHER-STARTER-PACK.md",27],
  ["Arts","docs/learning/arts/ARTS-M2-TEACHER-STARTER-PACK.md",27],
  ["Arts","docs/learning/arts/ARTS-M3-TEACHER-STARTER-PACK.md",32],
  ["Arts","docs/learning/arts/ARTS-M4-M6-TEACHER-STARTER-PACK.md",39],
  ["Occupations and Career","docs/learning/career/CAREER-P1-P3-TEACHER-STARTER-PACK.md",9],
  ["Occupations and Career","docs/learning/career/CAREER-P4-P5-TEACHER-STARTER-PACK.md",11],
  ["Occupations and Career","docs/learning/career/CAREER-P6-M6-TEACHER-STARTER-PACK.md",34],
  ["Foreign Languages","docs/learning/foreign-languages/FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md",50],
  ["Foreign Languages","docs/learning/foreign-languages/FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md",60],
  ["Foreign Languages","docs/learning/foreign-languages/FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md",62],
  ["Foreign Languages","docs/learning/foreign-languages/FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md",21],
];

const expected = {
  "Thai Language": { source: 319, shared: 36, expanded: 391 },
  "Mathematics": { source: 157, shared: 0, expanded: 157 },
  "Science and Technology": { source: 415, shared: 0, expanded: 415 },
  "Social Studies": { source: 418, shared: 61, expanded: 540 },
  "Health and Physical Education": { source: 221, shared: 29, expanded: 279 },
  "Arts": { source: 279, shared: 39, expanded: 357 },
  "Occupations and Career": { source: 54, shared: 11, expanded: 76 },
  "Foreign Languages": { source: 193, shared: 21, expanded: 235 },
};
const globalObjectives = new Map();
const generatedQuestionCodes = new Set();
const totals = Object.fromEntries(Object.keys(expected).map((area) => [area, { source: 0, shared: 0, expanded: 0, questions: 0 }]));
const failures = [];

assert.equal(packs.length, 41, "National source manifest must contain exactly 41 teacher packs.");

for (const [area, path, expectedLessons] of packs) {
  const markdown = await readFile(resolve(root, path), "utf8");
  const lessons = parseTeacherPackMarkdown(markdown);
  if (lessons.length !== expectedLessons) failures.push(path + ": expected " + expectedLessons + " parsed lessons, received " + lessons.length);

  for (const lesson of lessons) {
    const code = lesson.objectiveCode?.trim().toUpperCase();
    if (!code) {
      failures.push(path + ": lesson " + lesson.number + " has no objective code accepted by the importer parser");
      continue;
    }
    const prior = globalObjectives.get(code);
    if (prior) failures.push("Duplicate source objective " + code + " in " + prior + " and " + path);
    else globalObjectives.set(code, path);

    if (lesson.questions.length !== 3) {
      failures.push(path + ": " + code + " has " + lesson.questions.length + " answer-keyed questions; expected exactly 3");
      continue;
    }
    if (lesson.questions.some((question) => !question.prompt.trim() || !question.expectedAnswer.trim())) {
      failures.push(path + ": " + code + " contains an empty prompt or protected answer");
    }

    const gradeCodes = extractTeacherPackGradeCodes(code);
    if (gradeCodes.length !== 1 && gradeCodes.length !== 3) {
      failures.push(path + ": " + code + " resolves to " + gradeCodes.length + " grades; expected one grade or shared M4-M6");
      continue;
    }
    const shared = gradeCodes.length === 3;
    if (shared && JSON.stringify(gradeCodes) !== JSON.stringify(["M4","M5","M6"])) {
      failures.push(path + ": " + code + " has an invalid shared-grade expansion " + JSON.stringify(gradeCodes));
    }
    totals[area].source += 1;
    if (shared) totals[area].shared += 1;
    totals[area].expanded += gradeCodes.length;
    totals[area].questions += gradeCodes.length * 3;

    for (const grade of gradeCodes) {
      for (const question of lesson.questions) {
        const generatedCode = "EP-" + code + "-" + (shared ? grade + "-" : "") + "Q" + String(question.number).padStart(2, "0");
        if (generatedQuestionCodes.has(generatedCode)) failures.push("Generated question-code collision: " + generatedCode);
        generatedQuestionCodes.add(generatedCode);
      }
    }
  }
  process.stdout.write("Preflight " + path + ": " + lessons.length + " source lessons.\n");
}

for (const [area, expectedArea] of Object.entries(expected)) {
  const actual = totals[area];
  for (const key of ["source", "shared", "expanded"]) {
    if (actual[key] !== expectedArea[key]) failures.push(area + ": expected " + expectedArea[key] + " " + key + ", received " + actual[key]);
  }
  if (actual.questions !== expectedArea.expanded * 3) failures.push(area + ": expected " + (expectedArea.expanded * 3) + " expanded questions, received " + actual.questions);
  process.stdout.write(area + ": " + actual.source + " source / " + actual.shared + " shared / " + actual.expanded + " grade-specific lessons / " + actual.questions + " questions.\n");
}

const totalSource = Object.values(totals).reduce((sum, row) => sum + row.source, 0);
const totalShared = Object.values(totals).reduce((sum, row) => sum + row.shared, 0);
const totalExpanded = Object.values(totals).reduce((sum, row) => sum + row.expanded, 0);
const totalQuestions = Object.values(totals).reduce((sum, row) => sum + row.questions, 0);
if (totalSource !== 2056) failures.push("Expected 2,056 unique source lessons, received " + totalSource);
if (totalShared !== 197) failures.push("Expected 197 shared M4-M6 source outcomes, received " + totalShared);
if (totalExpanded !== 2450) failures.push("Expected 2,450 grade-specific lesson rows, received " + totalExpanded);
if (totalQuestions !== 7350) failures.push("Expected 7,350 grade-specific questions, received " + totalQuestions);
if (globalObjectives.size !== 2056) failures.push("Expected 2,056 unique objective codes, received " + globalObjectives.size);
if (generatedQuestionCodes.size !== 7350) failures.push("Expected 7,350 unique generated question codes, received " + generatedQuestionCodes.size);

if (failures.length) {
  process.stderr.write("\nNational curriculum batch-import preflight failed (" + failures.length + " issue(s)):\n");
  for (const failure of failures) process.stderr.write("- " + failure + "\n");
  process.exitCode = 1;
} else {
  process.stdout.write("\nPASS: all 41 national teacher packs parse through the production TypeScript importer parser; 2,056 unique source objectives expand to 2,450 grade-specific lesson rows and 7,350 collision-free question codes.\n");
  process.stdout.write("This is a repository-only preflight. It does not resolve live catalogue UUIDs or write, approve or publish database content.\n");
}
