import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const parserPath = resolve(process.cwd(), "src/features/learning-content/utils/teacher-pack-parser.ts");
const source = await readFile(parserPath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
});
assert.equal(compiled.diagnostics?.length ?? 0, 0, "Teacher-pack parser must transpile cleanly.");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled.outputText).toString("base64");
const { parseTeacherPackMarkdown, extractTeacherPackGradeCode, extractTeacherPackGradeCodes } = await import(moduleUrl);

const gradeCodeCases = [
  ["SCI-M1-01", ["M1"]],
  ["MATH-P2-04", ["P2"]],
  ["SO1.1-P4-01", ["P4"]],
  ["HPE-M3-02", ["M3"]],
  ["ARTS-P6-03", ["P6"]],
  ["THAI-P3-05", ["P3"]],
  ["CAREER-M2-07", ["M2"]],
  ["FL-M4-02", ["M4"]],
  ["SCI-M46-01", ["M4", "M5", "M6"]],
];
for (const [code, expected] of gradeCodeCases) {
  assert.deepEqual(extractTeacherPackGradeCodes(code), expected, `Grade resolution failed for ${code}`);
  if (expected.length === 1) assert.equal(extractTeacherPackGradeCode(code), expected[0]);
}
assert.equal(extractTeacherPackGradeCode("SCI-M46-01"), null,
  "A shared M4-M6 code must not be collapsed to a single grade.");
assert.deepEqual(extractTeacherPackGradeCodes("unknown-objective"), [],
  "Unrecognized objective codes must not be assigned a guessed grade.");

function packWithQuestionNumbers(numbers) {
  const questions = numbers.map((number) => `${number}. Question ${number}? **Answer:** Expected answer ${number}.`).join("\n");
  return `## Lesson 1. Sample lesson

**Objective code:** \`SCI-M1-01\`
**Learning outcome:** Explain the sample concept.
**Suggested activity:** Observe, discuss and record the result.

**Formative assessment**
${questions}
`;
}

const valid = parseTeacherPackMarkdown(packWithQuestionNumbers([1, 2, 3]));
assert.equal(valid.length, 1);
assert.deepEqual(valid[0].questions.map((question) => question.number), [1, 2, 3]);

const englishContextPrompt = 'For the learning objective "Explain breathing and gas exchange": What happens during inhalation?';
const thaiContextPrompt = 'สำหรับตัวชี้วัดเรื่อง "อธิบายการเปลี่ยนแปลงของสาร": สารเปลี่ยนสถานะได้อย่างไร?';
const contextualPack = `## Lesson 1. Context preservation check

**Objective code:** \`SCI-M1-01\`
**Learning outcome:** Explain the sample concept.
**Suggested activity:** Observe and explain the result.

**Formative assessment**
1. ${englishContextPrompt} **Answer:** The expected English answer.
2. ${thaiContextPrompt} **Answer:** คำตอบที่คาดหวัง
3. Apply the concept to a new example. **Answer:** A valid application.
`;
const contextualQuestions = parseTeacherPackMarkdown(contextualPack)[0].questions;
assert.equal(contextualQuestions[0].prompt, englishContextPrompt,
  "The parser must preserve the complete English objective-context prefix in the student prompt.");
assert.equal(contextualQuestions[1].prompt, thaiContextPrompt,
  "The parser must preserve the complete Thai objective-context prefix in the student prompt.");

// Social Studies packs place the Thai-only official-indicator text before the
// explicit objective-code line. The parser must prefer the latter.
const socialStudiesFormat = `### 1. SO1.1-P4-01

- **Official indicator:** อธิบายความสำคัญของศาสนาและการอยู่ร่วมกันอย่างเคารพ
**Objective:** \`SO1.1-P4-01\` — อธิบายความสำคัญของศาสนาและการอยู่ร่วมกันอย่างเคารพ
**Practical activity:** Compare two respectful community choices and explain the evidence.

**Independent practice**
1. Identify the indicator idea: อธิบายความสำคัญของศาสนาและการอยู่ร่วมกันอย่างเคารพ. **Answer:** Identify the relevant idea.
2. Explain the indicator idea: อธิบายความสำคัญของศาสนาและการอยู่ร่วมกันอย่างเคารพ. **Answer:** Give an accurate explanation.
3. Apply the indicator idea: อธิบายความสำคัญของศาสนาและการอยู่ร่วมกันอย่างเคารพ. **Answer:** Apply it to the scenario.
`;
const socialStudiesLesson = parseTeacherPackMarkdown(socialStudiesFormat)[0];
assert.equal(socialStudiesLesson.objectiveCode, "SO1.1-P4-01");


for (const numbers of [[1, 1, 3], [2, 3, 4], [1, 3, 2], [0, 1, 2]]) {
  assert.throws(
    () => parseTeacherPackMarkdown(packWithQuestionNumbers(numbers)),
    /numbered 1, 2 and 3 in order/,
    `Parser must reject question numbering ${numbers.join(", ")}`,
  );
}

assert.throws(
  () => parseTeacherPackMarkdown(packWithQuestionNumbers([1, 2])),
  /exactly three answer-keyed questions numbered 1, 2 and 3 in order/,
);

process.stdout.write("PASS: teacher-pack parser accepts ordered questions 1–3 and rejects missing, repeated, reordered or shifted numbering.\n");
