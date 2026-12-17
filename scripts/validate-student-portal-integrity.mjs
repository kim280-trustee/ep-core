import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [assignmentRepository, assessmentRuntime, assessmentRepository, contentRepository, contentRuntime, attemptLimitSql] = await Promise.all([
  read("../src/features/learning-assignments/repositories/learning-assignments.repository.ts"),
  read("../src/features/learning-dashboard/pages/LearningAssessmentRuntimePage.tsx"),
  read("../src/features/learning-assessment/repositories/learning-assessment.repository.ts"),
  read("../src/features/learning-content/repositories/learning-content.repository.ts"),
  read("../src/features/learning-dashboard/pages/LearningContentRuntimePage.tsx"),
  read("../supabase/migrations/20261010000100_learning_attempt_limits_and_release_time.sql"),
]);

assert.match(assignmentRepository, /async getStudentAssignment\(assignmentId:string,studentUserId:string\)[\s\S]*listStudentAssignments\(studentUserId\)/,
  "Assignment detail must be resolved through the authenticated student's accessible assignments.");
assert.match(assignmentRepository, /async startForStudent\(assignmentId:string,studentUserId:string\)[\s\S]*listAccessibleTargets\(studentUserId\)/,
  "Starting an assignment must require an active target for the current student.");
assert.match(assignmentRepository, /legacyAttemptsByAssessment/,
  "Batched recommendation lookup must count legacy attempts without assignment_id.");
assert.match(assignmentRepository, /legacyAttemptsByAssessment\.get\(assessmentId\)/,
  "Batched recommendation lookup must apply legacy attempt counts to max_attempts.");

assert.match(assessmentRuntime, /queryKey: \["learning", "assessment", id, assessment, user\?\.id\]/,
  "Assessment cache keys must include assignment ID to prevent cross-assignment cache reuse.");
assert.match(assessmentRuntime, /enabled: Boolean\(id && assessment && user\?\.id\)/,
  "Assessment loading must require both assignment and assessment IDs.");
assert.match(assessmentRuntime, /attempt\.assignmentId === id \|\| attempt\.assignmentId === null/,
  "Student assessment UI must count legacy unlinked attempts against the assignment limit.");
assert.match(assessmentRepository, /async listAttempts\(id\)[\s\S]*eq\("student_user_id",id\)/,
  "Assessment attempt history must be scoped to the requested student.");
assert.match(assessmentRepository, /async listAttemptAnswers\(id\)[\s\S]*eq\("attempt_id",id\)/,
  "Attempt answers must be fetched only for the selected attempt.");

assert.match(attemptLimitSql, /new\.student_user_id <> v_user_id/,
  "Database attempt creation must reject attempts created for another student.");
assert.match(attemptLimitSql, /la\.assignment_id = new\.assignment_id or la\.assignment_id is null/,
  "Database max-attempt enforcement must count legacy unlinked attempts.");
assert.match(attemptLimitSql, /private\.learning_student_has_assignment_target\(a\.id, new\.student_user_id\)/,
  "Database attempt creation must validate the student's assignment target.");

assert.match(contentRepository, /if\(existing\.status==="submitted"\)[\s\S]*cannot be edited/,
  "Submitted content responses must remain immutable.");
assert.match(contentRepository, /eq\("student_user_id",studentUserId\)/,
  "Content response retrieval must be scoped to the student.");
assert.match(contentRuntime, /\}, \[content, id, query\.data, responseQuery\.data, user\?\.id\]\);/,
  "Student response restoration must track the route and authenticated-user dependencies.");

console.log("Student Portal assignment and assessment integrity contract passed.");
