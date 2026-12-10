export function isAssessmentSubmitDisabled(input: {
  isSubmitting: boolean;
  pendingAnswerSaves: number;
  isRestoringAnswers: boolean;
}) {
  return input.isSubmitting || input.pendingAnswerSaves > 0 || input.isRestoringAnswers;
}

export function getAssessmentErrorMessage(error: unknown, fallback: string) {
  if (typeof error === "string" && error.trim()) return error;

  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }

  return fallback;
}
