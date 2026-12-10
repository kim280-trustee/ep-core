export function isAssessmentSubmitDisabled(input) {
  return input.isSubmitting || input.pendingAnswerSaves > 0 || input.isRestoringAnswers;
}

export function getAssessmentErrorMessage(error, fallback) {
  if (typeof error === "string" && error.trim()) return error;

  if (error && typeof error === "object" && "message" in error) {
    const message = error.message;
    if (typeof message === "string" && message.trim()) return message;
  }

  return fallback;
}
