import assert from "node:assert/strict";
import test from "node:test";
import { isAssessmentSubmitDisabled } from "../src/features/learning-dashboard/utils/assessmentSubmission.mjs";

test("assessment submission unlocks after an answer save fails so submit can retry the save", () => {
  assert.equal(
    isAssessmentSubmitDisabled({
      isSubmitting: false,
      pendingAnswerSaves: 0,
      isRestoringAnswers: false,
    }),
    false,
  );
});

test("assessment submission stays disabled while an answer save is pending", () => {
  assert.equal(
    isAssessmentSubmitDisabled({
      isSubmitting: false,
      pendingAnswerSaves: 1,
      isRestoringAnswers: false,
    }),
    true,
  );
});

test("assessment submission stays disabled while saved answers are being restored", () => {
  assert.equal(
    isAssessmentSubmitDisabled({
      isSubmitting: false,
      pendingAnswerSaves: 0,
      isRestoringAnswers: true,
    }),
    true,
  );
});

test("assessment submission displays an object-shaped Supabase error message", async () => {
  const { getAssessmentErrorMessage } = await import("../src/features/learning-dashboard/utils/assessmentSubmission.mjs");
  assert.equal(
    getAssessmentErrorMessage({ message: "An active student enrollment is required" }, "Could not submit the assessment."),
    "An active student enrollment is required",
  );
});

test("assessment submission uses a fallback for errors without a message", async () => {
  const { getAssessmentErrorMessage } = await import("../src/features/learning-dashboard/utils/assessmentSubmission.mjs");
  assert.equal(getAssessmentErrorMessage({}, "Could not submit the assessment."), "Could not submit the assessment.");
});
