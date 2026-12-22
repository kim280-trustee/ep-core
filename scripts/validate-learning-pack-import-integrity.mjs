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
assert.match(repository, /hasSection\("Learning outcome"/,
  "Existing lesson versions must be checked against the expected learning outcome.");
assert.match(repository, /hasSection\("Practice questions"/,
  "Existing lesson versions must be checked against their expected questions.");
assert.match(repository, /hasSection\("Teaching activity"\)/,
  "Existing lesson versions must contain a non-empty teaching activity section.");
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
assert.match(types, /verify_learning_pack_import_questions:/,
  "Generated database types must include the verification RPC.");

const repositoryPackRegistry = page.match(/const repositoryTeacherPacks = \[([\s\S]*?)\] as const;/)?.[1] ?? "";
assert.ok(repositoryPackRegistry.length > 0, "The teacher importer must expose its prepared repository pack registry.");
const registeredPacks = [...repositoryPackRegistry.matchAll(/\{\s*id:\s*"([^"]+)"[\s\S]*?fileName:\s*"([^"]+)"[\s\S]*?curriculumCode:\s*"([^"]+)"[\s\S]*?subjectCode:\s*"([^"]+)"[\s\S]*?lessonCount:\s*(\d+)[\s\S]*?loadMarkdown:\s*\(\)\s*=>\s*import\("([^"]+)"\)/g)]
  .map((match) => ({ id: match[1], fileName: match[2], curriculumCode: match[3], subjectCode: match[4], lessonCount: Number(match[5]), source: match[6] }));
assert.equal(registeredPacks.length, 48, "The importer must expose all 48 prepared packs across national subjects and Computer Studies.");
assert.equal(new Set(registeredPacks.map((pack) => pack.id)).size, 48, "Prepared teacher-pack IDs must be unique.");
assert.equal(new Set(registeredPacks.map((pack) => pack.subjectCode)).size, 14, "The prepared registry must cover all 14 registered subject categories.");
for (const pack of registeredPacks) {
  assert.ok(pack.lessonCount > 0, pack.id + ": prepared lesson count must be positive.");
  assert.ok(pack.source.endsWith(".md?raw"), pack.id + ": source must be a Markdown file.");
  await read(pack.source.replace("../../../../", "").replace("?raw", ""));
}
const packById = new Map(registeredPacks.map((pack) => [pack.id, pack]));
for (const [id, curriculumCode, subjectCode, lessonCount] of [
  ["maths-primary-p1-p3", "TH-MATH-P1-P6", "MATH", 54],
  ["social-studies-m1", "TH-BASIC-CORE-2008-2017", "SOCIAL-STUDIES", 45],
  ["science-m4-m6", "TH-SCI-M1-M6", "SCI", 102],
  ["health-pe-m4-m6", "TH-BASIC-CORE-2008-2017", "HEALTH-PE", 87],
  ["computer-studies-m1-m3", "CLICK-START-M1-M3", "COMPUTER-STUDIES", 29],
]) {
  const pack = packById.get(id);
  assert.ok(pack, "Prepared pack is missing: " + id);
  assert.equal(pack.curriculumCode, curriculumCode, id + ": curriculum must match the authoritative catalogue.");
  assert.equal(pack.subjectCode, subjectCode, id + ": subject must match the authoritative catalogue.");
  assert.equal(pack.lessonCount, lessonCount, id + ": grade-expanded lesson count is incorrect.");
}
assert.match(page, /const repositoryPackLanguages: Record<string, "en" \| "th">/,
  "Prepared source packs must retain their default content-language mapping.");
assert.match(page, /setLanguageCode\(repositoryPackLanguages\[pack\.id\] \?\? "en"\)/,
  "Loading a prepared pack must apply its content language without changing portal language preferences.");

assert.match(page, /const expectedLessonCount = parsed\\.reduce/,
  "Prepared pack lesson counts must be verified after grade expansion, including shared-grade packs.");
assert.match(page, /if \\(expectedLessonCount !== pack\\.lessonCount\\)/,
  "A prepared pack with an incomplete or unexpected parser result must be rejected before import.");
assert.match(page, /setLoadingRepositoryPack\\(true\\)/,
  "The importer must track asynchronous prepared-pack loading.");
assert.match(page, /finally \\{[\\s\\S]*?setLoadingRepositoryPack\\(false\\)/,
  "Prepared-pack loading state must be cleared only for the active request.");
assert.match(page, /!loadingRepositoryPack/,
  "The import readiness gate must remain closed while a prepared pack is loading.");
assert.match(page, /disabled=\\{!compatibleRepositoryPacks\\.length \\|\\| loadingRepositoryPack\\}/,
  "The pack selector must not start overlapping prepared-pack loads.");



process.stdout.write("PASS: import retries skip only complete lesson/question groups; protected answer keys remain server-side.\n");
