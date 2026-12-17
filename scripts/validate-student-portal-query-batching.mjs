import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [repository, dashboard, recommendations] = await Promise.all([
  read("../src/features/learning-assignments/repositories/learning-assignments.repository.ts"),
  read("../src/features/learning-dashboard/pages/LearningDashboardPage.tsx"),
  read("../src/features/learning-dashboard/pages/LearningRecommendationsPage.tsx"),
]);

const bulkStart = repository.indexOf(" async listItemsForAssignments(");
const bulkEnd = repository.indexOf("\n },", bulkStart);
assert.ok(bulkStart >= 0 && bulkEnd > bulkStart, "A bulk assignment-item lookup must exist.");
const bulkMethod = repository.slice(bulkStart, bulkEnd);
assert.match(bulkMethod, /\.in\("assignment_id",batch\)/, "Bulk lookup must query multiple assignment IDs at once.");
assert.match(bulkMethod, /\.range\(offset,offset\+999\)/, "Bulk lookup must paginate beyond the API row limit.");
assert.match(repository, /findStudentAssignmentsForAssessments\(assessmentIds:string\[\],studentUserId:string\)/,
  "Assessment recommendations must resolve their eligible assignments in one batched operation.");
assert.match(repository, /findStudentAssignmentForAssessment\(assessmentId:string,studentUserId:string\)[\s\S]*findStudentAssignmentsForAssessments\(\[assessmentId\],studentUserId\)/,
  "The single-assessment API must delegate to the batched implementation.");

assert.match(dashboard, /findStudentAssignmentsForAssessments\([\s\S]*assessmentIds,[\s\S]*studentUserId/,
  "The student dashboard must batch assessment-to-assignment resolution.");
assert.doesNotMatch(dashboard, /recommendations\.map\(async/,
  "The dashboard must not perform one assessment lookup per recommendation.");
assert.match(recommendations, /listItemsForAssignments\(/,
  "The recommendations page must load assignment items in bulk.");
assert.doesNotMatch(recommendations, /assignments\.map\(async/,
  "The recommendations page must not perform one item lookup per assignment.");

assert.match(repository, /legacyAttemptsByAssessment/, "Legacy attempts without assignment_id must count toward assignment attempt limits.");
assert.match(repository, /legacyAttemptsByAssessment\.get\(assessmentId\)/, "Eligible-assignment lookup must include unlinked attempts when enforcing max_attempts.");

console.log("Student Portal query batching contract passed.");
