import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const read = (path) => readFile(resolve(process.cwd(), path), "utf8");
const [migration, repository, page, types] = await Promise.all([
  read("supabase/migrations/20261123140000_verify_learning_pack_import_question_completeness.sql"),
  read("src/features/learning-content/repositories/learning-pack-import.repository.ts"),
  read("src/features/learning-content/pages/TeacherContentImportPage.tsx"),
  read("src/core/database/database.types.ts"),
]);

assert.match(migration, /security definer[\s\S]*set search_path = ''/i,
  "The protected-key verification must use a fixed search path.");
assert.match(migration, /auth\.uid\(\)/,
  "The verification RPC must require an authenticated user.");
assert.match(migration, /p_class_group_id uuid[\s\S]*public\.is_organization_member\(p_organization_id\)/,
  "The verification RPC must be scoped to the selected organization and class.");
assert.ok(
  migration.indexOf("v_expected_count := jsonb_array_length(p_expected_questions)") <
    migration.indexOf("if not v_is_academic_manager"),
  "The RPC must enforce its 100-question payload bound before expanding ownership checks.",
);
assert.match(migration, /question\.created_by is distinct from v_auth_user_id[\s\S]*academic manager/i,
  "Class teachers must not use the protected-key verifier to inspect another teacher's imported answers.");
assert.match(migration, /membership\.membership_type = 'teacher'[\s\S]*membership\.status = 'active'/,
  "The verification RPC must require an active teacher in the selected class or an academic manager.");
assert.match(migration, /public\.learning_can_manage_academic_records\(p_organization_id\)/,
  "The verification RPC must allow authorized academic managers.");
assert.match(migration, /public\.is_organization_member\(p_organization_id\)/,
  "The verification RPC must enforce organization membership.");
assert.match(migration, /revoke all on function public\.verify_learning_pack_import_questions\(uuid, uuid, jsonb\) from public, anon/i,
  "The verification RPC must not be executable by public or anonymous callers.");
assert.match(migration, /grant execute on function public\.verify_learning_pack_import_questions\(uuid, uuid, jsonb\) to authenticated/i,
  "The verification RPC must be callable by authenticated users.");
assert.match(migration, /question_version_count|version_count/,
  "The RPC must verify question versions.");
assert.match(migration, /learning_question_evaluation_keys/,
  "The RPC must verify protected evaluation-key presence and content internally.");
assert.match(migration, /learning_objective_alignments[\s\S]*learning_curriculum_subjects/,
  "The RPC must validate exact active objective-to-curriculum/grade/subject alignment.");
assert.match(migration, /learning_question_objectives/,
  "The RPC must verify objective mappings.");
assert.match(migration, /configuration->>'response_mode' = 'manual_review'/,
  "The RPC must verify the question version's manual-review response configuration.");
assert.match(migration, /evaluation_key->>'expected_answer'/,
  "The RPC must compare the protected expected answer without returning it.");
assert.match(migration, /returns table \([\s\S]*question_code text[\s\S]*question_exists boolean[\s\S]*is_complete boolean[\s\S]*issue text/i,
  "The RPC must return only question identifiers and completeness flags.");
assert.doesNotMatch(migration, /returns table[\s\S]*evaluation_key jsonb/i,
  "The RPC must never return protected answer-key JSON.");

assert.match(repository, /verify_learning_pack_import_questions/,
  "The repository must use the trusted completeness RPC.");
assert.match(repository, /const batchSize = 100/,
  "Question integrity RPC requests must remain bounded.");
assert.match(repository, /findIncompleteExistingContentCodes/,
  "The repository must inspect existing lesson versions and objective links.");
assert.match(repository, /hasSection\("Learning outcome"\)/,
  "Existing lesson versions must contain a non-empty learning outcome section.");
assert.match(repository, /hasSection\("Teaching activity"\)/,
  "Existing lesson versions must contain a non-empty teaching activity section.");
assert.match(repository, /hasSection\("Practice questions"\)/,
  "Existing lesson versions must contain a non-empty practice questions section.");
assert.match(repository, /Existing drafts are protected user content/,
  "Existing draft prose must be preserved rather than rewritten to match a newer pack byte-for-byte.");
assert.match(repository, /verifyExistingQuestionImports\([\s\S]*?existingQuestionInputs/,
  "Existing questions must be verified against prompt, protected answer key and academic links before reuse.");
assert.match(repository, /const newQuestionInputs = questionInputs\.filter/,
  "A retry must insert only missing question records.");
assert.match(repository, /objectives\.length === 1/,
  "Existing lessons must have exactly one expected objective link.");

const planningStart = page.indexOf("const questionCandidates");
const questionCheck = page.indexOf("verifyExistingQuestionImports", planningStart);
const questionPlan = page.indexOf("selectNewImportQuestions", planningStart);
const lessonCheck = page.indexOf("findIncompleteExistingContentCodes", planningStart);
const lessonPlan = page.indexOf("planResumableLessonImport", planningStart);
assert.ok(questionCheck >= 0 && questionPlan > questionCheck,
  "Question completeness must be verified before question-only retry planning.");
assert.ok(lessonCheck >= 0 && lessonPlan > lessonCheck,
  "Lesson completeness must be verified before lesson retry planning.");
assert.match(page, /!integrity\?\.questionExists \|\| !integrity\.isComplete/,
  "Existing question codes without a complete integrity result must block retries.");
assert.match(page, /artsP1M6Pack from "[^"]*docs\/learning\/arts\/ARTS-P1-M6-CONSOLIDATED-TEACHER-STARTER-PACK\.md\?raw"/,
  "The consolidated Arts source pack must be available in the prepared teacher-pack selector.");
assert.match(page, /curriculumCode: "TH-BASIC-CORE-2008-2017"[\s\S]*?subjectCode: "ARTS"[\s\S]*?lessonCount: 357/,
  "The Arts source pack must be registered against the exact national curriculum, Arts subject and 357 grade-specific import lessons (279 unique source indicators).");
assert.match(page, /<span>\{resolved\.rows\.length\} \{t\("teacherUi\.contentImportGradeLessonsDetected"\)\}<\/span>[\s\S]*?resolved\.rows\.reduce\(\(total, lesson\) => total \+ lesson\.questions\.length, 0\)/,
  "Step 3 must display grade-expanded lesson and question totals, not the unexpanded Markdown source-section count.");
assert.match(page, /const compatibleRepositoryPacks = repositoryTeacherPacks\.filter/,
  "Prepared pack selection must support subject-specific repository packs, not only Mathematics.");
const requiredCurriculumPacks = [
  ["thaiLanguageP1P3Pack", "THAI-LANGUAGE-P1-P3-TEACHER-STARTER-PACK.md", "thai-language-p1-p3", "THAI-LANGUAGE", 80],
  ["thaiLanguageP4P6Pack", "THAI-LANGUAGE-P4-P6-TEACHER-STARTER-PACK.md", "thai-language-p4-p6", "THAI-LANGUAGE", 100],
  ["thaiLanguageM1M3Pack", "THAI-LANGUAGE-M1-M3-TEACHER-STARTER-PACK.md", "thai-language-m1-m3", "THAI-LANGUAGE", 103],
  ["thaiLanguageM4M6Pack", "THAI-LANGUAGE-M4-M6-SHARED-TEACHER-STARTER-PACK.md", "thai-language-m4-m6", "THAI-LANGUAGE", 108],
  ["careerP1P3Pack", "CAREER-P1-P3-TEACHER-STARTER-PACK.md", "career-p1-p3", "CAREER", 9],
  ["careerP4P5Pack", "CAREER-P4-P5-TEACHER-STARTER-PACK.md", "career-p4-p5", "CAREER", 11],
  ["careerP6M6Pack", "CAREER-P6-M6-TEACHER-STARTER-PACK.md", "career-p6-m6", "CAREER", 56],
  ["foreignLanguagesP1P3Pack", "FOREIGN-LANGUAGES-P1-P3-TEACHER-STARTER-PACK.md", "foreign-languages-p1-p3", "FOREIGN-LANGUAGES", 50],
  ["foreignLanguagesP4P6Pack", "FOREIGN-LANGUAGES-P4-P6-TEACHER-STARTER-PACK.md", "foreign-languages-p4-p6", "FOREIGN-LANGUAGES", 60],
  ["foreignLanguagesM1M3Pack", "FOREIGN-LANGUAGES-M1-M3-TEACHER-STARTER-PACK.md", "foreign-languages-m1-m3", "FOREIGN-LANGUAGES", 62],
  ["foreignLanguagesM4M6Pack", "FOREIGN-LANGUAGES-M4-M6-SHARED-TEACHER-STARTER-PACK.md", "foreign-languages-m4-m6", "FOREIGN-LANGUAGES", 63],
  ["socialStudiesM1Pack", "SOCIAL-STUDIES-M1-TEACHER-STARTER-PACK.md", "social-studies-m1", "SOCIAL-STUDIES", 45],
  ["socialStudiesM2Pack", "SOCIAL-STUDIES-M2-TEACHER-STARTER-PACK.md", "social-studies-m2", "SOCIAL-STUDIES", 45],
  ["socialStudiesM3Pack", "SOCIAL-STUDIES-M3-TEACHER-STARTER-PACK.md", "social-studies-m3", "SOCIAL-STUDIES", 50],
  ["socialStudiesM4M6Pack", "SOCIAL-STUDIES-M4-M6-TEACHER-STARTER-PACK.md", "social-studies-m4-m6", "SOCIAL-STUDIES", 183],
  ["socialStudiesP1P3Pack", "SOCIAL-STUDIES-P1-P3-TEACHER-STARTER-PACK.md", "social-studies-p1-p3", "SOCIAL-STUDIES", 104],
  ["socialStudiesP4Pack", "SOCIAL-STUDIES-P4-TEACHER-STARTER-PACK.md", "social-studies-p4", "SOCIAL-STUDIES", 38],
  ["socialStudiesP5Pack", "SOCIAL-STUDIES-P5-TEACHER-STARTER-PACK.md", "social-studies-p5", "SOCIAL-STUDIES", 36],
  ["socialStudiesP6Pack", "SOCIAL-STUDIES-P6-TEACHER-STARTER-PACK.md", "social-studies-p6", "SOCIAL-STUDIES", 39],
  ["thaiPrimary2025Pack", "TH-PRIMARY-2025-P1-P3-COMPETENCY-IMPORT.md", "thai-primary-2025-p1-p3", "TH68-INTEGRATED-COMPETENCIES", 24],
  ["sciencePrimaryP1P3Pack", "P1-P3-science-w1-w3-teacher-starter-pack.md", "science-primary-p1-p3", "SCI", 42],
  ["sciencePrimaryP4P6Pack", "P4-P6-science-w1-w3-teacher-starter-pack.md", "science-primary-p4-p6", "SCI", 69],
  ["scienceW42PrimaryPack", "SCIENCE-TECHNOLOGY-W4.2-P1-P6-TEACHER-STARTER-PACK.md", "science-w4-2-primary-p1-p6", "SCI", 28],
  ["scienceM1M3Pack", "SCIENCE-M1-M3-COMPLETE-IMPORT.md", "science-m1-m3", "SCI", 174],
  ["scienceM4M6Pack", "SCIENCE-M4-M6-COMPLETE-IMPORT.md", "science-m4-m6", "SCI", 102],
  ["biologyM4Pack", "BIOLOGY-M4-IMPORT.md", "biology-m4", "BIOLOGY", 32],
  ["biologyM5Pack", "BIOLOGY-M5-IMPORT.md", "biology-m5", "BIOLOGY", 39],
  ["biologyM6Pack", "BIOLOGY-M6-IMPORT.md", "biology-m6", "BIOLOGY", 37],
  ["chemistryM4Pack", "CHEMISTRY-M4-IMPORT.md", "chemistry-m4", "CHEMISTRY", 28],
  ["chemistryM5Pack", "CHEMISTRY-M5-IMPORT.md", "chemistry-m5", "CHEMISTRY", 38],
  ["chemistryM6Pack", "CHEMISTRY-M6-IMPORT.md", "chemistry-m6", "CHEMISTRY", 15],
  ["physicsM4Pack", "PHYSICS-M4-IMPORT.md", "physics-m4", "PHYSICS", 17],
  ["physicsM5Pack", "PHYSICS-M5-IMPORT.md", "physics-m5", "PHYSICS", 26],
  ["physicsM6Pack", "PHYSICS-M6-IMPORT.md", "physics-m6", "PHYSICS", 24],
  ["earthSpaceM4Pack", "EARTH-SPACE-M4-IMPORT.md", "earth-space-m4", "EARTH_SPACE", 12],
  ["earthSpaceM5Pack", "EARTH-SPACE-M5-IMPORT.md", "earth-space-m5", "EARTH_SPACE", 13],
  ["earthSpaceM6Pack", "EARTH-SPACE-M6-IMPORT.md", "earth-space-m6", "EARTH_SPACE", 19],
];
assert.ok(page.includes('"arts-p1-m6": "th"') && page.includes('"career-p1-p3": "th"') && page.includes('"thai-language-p1-p3": "th"') && page.includes('"science-w4-2-primary-p1-p6": "th"'),
  "Arts, Career P1-P3, Thai-language and primary Thai curriculum packs must default to Thai content language.");
for (const [variable, filename, id, subjectCode, lessonCount] of requiredCurriculumPacks) {
  assert.ok(page.includes(`import ${variable} from "`) && page.includes(filename),
    `Missing repository source import: ${filename}`);
  assert.match(page, new RegExp(`id: "${id}"[\\s\\S]*?subjectCode: "${subjectCode}"[\\s\\S]*?lessonCount: ${lessonCount}[\\s\\S]*?markdown: ${variable}`),
    `Repository pack ${id} must use the correct subject, grade-expanded count and source markdown.`);
}
assert.match(types, /verify_learning_pack_import_questions:/,
  "Generated database types must include the verification RPC.");

process.stdout.write("PASS: import retries skip only complete lesson/question groups; protected answer keys remain server-side.\n");
