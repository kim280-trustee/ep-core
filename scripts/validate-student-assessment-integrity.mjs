import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, service, runtime, assignmentDetail] = await Promise.all([
  read("../src/features/learning-assessment/repositories/learning-assessment.repository.ts"),
  read("../src/features/learning-assessment/services/learning-assessment.service.ts"),
  read("../src/features/learning-dashboard/pages/LearningAssessmentRuntimePage.tsx"),
  read("../src/features/learning-dashboard/pages/LearningAssignmentDetailPage.tsx"),
]);

assert.match(repository, /listQuestionVersionsByIds\(ids\)/,
  "Assessment runtime must support bulk question-version lookup.");
assert.match(repository, /listQuestionsByIds\(ids\)/,
  "Assessment runtime must support bulk question lookup.");
assert.match(repository, /listStudentAttemptsForAssessments\(assessmentIds,studentUserId\)/,
  "Student attempts must be scoped to both assessment and student.");
assert.match(repository, /\.eq\("student_user_id",studentUserId\)\.in\("assessment_id",batch\)/,
  "Attempt retrieval must enforce the current student filter in the database query.");
assert.match(repository, /listResultsForAttempts\(attemptIds,studentUserId\)[\s\S]*\.eq\("student_user_id",studentUserId\)/,
  "Assessment results must be scoped to the current student.");
assert.match(repository, /\.range\(offset,offset\+499\)/,
  "Attempt and result lookups must paginate beyond the API response limit.");

assert.match(service, /listQuestionVersionsByIds:[\s\S]*listQuestionsByIds:/,
  "Bulk question methods must be exposed through the service.");
assert.match(runtime, /learningAssessmentService\.getAssessment\(assessment\)/,
  "Runtime must fetch the requested assessment directly.");
assert.doesNotMatch(runtime, /learningAssessmentService\.listAssessments\(\)/,
  "Runtime must not load every assessment in the organization.");
assert.match(runtime, /listQuestionVersionsByIds\(/,
  "Runtime must load assessment question versions in a batch.");
assert.match(runtime, /listQuestionsByIds\(/,
  "Runtime must load only the questions used by the assessment.");
assert.doesNotMatch(runtime, /assessmentQuestions\.map\(async/,
  "Runtime must not issue one question-version request per assessment question.");
assert.match(runtime, /listStudentAttemptsForAssessments\(\[assessment\], user!\.id\)/,
  "Attempt-limit checks must use this student's attempts for the selected assessment.");
assert.match(runtime, /attemptsCountedForLimit\.length >= maxAttempts/,
  "The client-side maximum-attempt guard must remain active.");
assert.match(assignmentDetail, /listStudentAttemptsForAssessments\(assessmentIds, user!\.id\)/,
  "Assignment details must load only the current student's relevant attempts.");
assert.match(assignmentDetail, /listResultsForAttempts\(attemptIds, user!\.id\)/,
  "Assignment details must load results scoped to the current student.");

console.log("Student assessment integrity and batching contract passed.");
