export declare function isAssessmentSubmitDisabled(input: {
  isSubmitting: boolean;
  pendingAnswerSaves: number;
  isRestoringAnswers: boolean;
}): boolean;

export declare function getAssessmentErrorMessage(error: unknown, fallback: string): string;
