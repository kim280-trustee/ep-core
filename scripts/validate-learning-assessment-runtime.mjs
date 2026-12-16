import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const runtime = readFileSync("src/features/learning-dashboard/pages/LearningAssessmentRuntimePage.tsx", "utf8");

assert.ok(runtime.includes("useRef<Promise<void>>(Promise.resolve())"), "answer writes must use a persistent promise queue");
assert.ok(runtime.includes("answerSaveQueue.current = queuedSave"), "each save must extend the queue");
assert.ok(runtime.includes(".catch(() => undefined)\n      .then(async () => {"), "a failed save must not block later corrections");
assert.ok(runtime.includes("isAssessmentSubmitDisabled({"), "submission must use the shared submission guard");
assert.ok(runtime.includes("isRestoringAnswers: attemptAnswersQuery.isPending || attemptAnswersQuery.isError"), "submission must wait until saved answers are restored");
assert.ok(!runtime.includes("pendingAnswerSaves > 0 || saveAnswerMutation.isError"), "a failed answer save must not permanently block a retry");
assert.ok(runtime.includes('pendingAnswerSaves > 0 ? t("studentUi.savingAnswers")'), "the submit control must show the localized saving state");

console.log("Learning assessment runtime contract passed: answer writes are serialized and submission waits for persistence.");
