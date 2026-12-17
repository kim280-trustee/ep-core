import { learningAssessmentRepository } from "../repositories/learning-assessment.repository";
import type {
  LearningAssessmentInsert,
  LearningAttemptAnswerInput,
  LearningQuestionInsert,
  LearningQuestionBundleInput,
} from "../types/learning-assessment.types";

export const learningAssessmentService = {
  getAssessment: (id: string) =>
    learningAssessmentRepository.getAssessment(id),

  getQuestion: (id: string) =>
    learningAssessmentRepository.getQuestion(id),

  listQuestions: (org?: string) =>
    learningAssessmentRepository.listQuestions(org),

  listQuestionVersions: (id: string) =>
    learningAssessmentRepository.listQuestionVersions(id),

  listQuestionVersionsByIds: (ids: string[]) =>
    learningAssessmentRepository.listQuestionVersionsByIds(ids),

  listQuestionsByIds: (ids: string[]) =>
    learningAssessmentRepository.listQuestionsByIds(ids),

  listPublishedQuestionVersionsForQuestions: (ids: string[]) =>
    learningAssessmentRepository.listPublishedQuestionVersionsForQuestions(ids),

  getQuestionVersion: (id: string) =>
    learningAssessmentRepository.getQuestionVersion(id),

  listQuestionObjectives: (id: string) =>
    learningAssessmentRepository.listQuestionObjectives(id),

  listQuestionObjectivesForVersions: (ids: string[]) =>
    learningAssessmentRepository.listQuestionObjectivesForVersions(ids),

  saveQuestionEvaluationKey: (
    input: Parameters<typeof learningAssessmentRepository.saveQuestionEvaluationKey>[0],
  ) => learningAssessmentRepository.saveQuestionEvaluationKey(input),

  listAssessments: (org?: string) =>
    learningAssessmentRepository.listAssessments(org),

  listAssessmentQuestions: (id: string) =>
    learningAssessmentRepository.listAssessmentQuestions(id),

  listAttempts: (id: string) =>
    learningAssessmentRepository.listAttempts(id),

  listStudentAttemptsForAssessments: (assessmentIds: string[], studentUserId: string) =>
    learningAssessmentRepository.listStudentAttemptsForAssessments(assessmentIds, studentUserId),

  listAttemptsForAssessment: (assessmentId: string) =>
    learningAssessmentRepository.listAttemptsForAssessment(assessmentId),

  listAttemptAnswers: (id: string) =>
    learningAssessmentRepository.listAttemptAnswers(id),

  listResults: (id: string) =>
    learningAssessmentRepository.listResults(id),

  listResultsForAttempts: (attemptIds: string[], studentUserId: string) =>
    learningAssessmentRepository.listResultsForAttempts(attemptIds, studentUserId),

  createQuestion: (input: LearningQuestionInsert & { createdBy: string }) =>
    learningAssessmentRepository.createQuestion(input),

  createQuestionBundle: (input: LearningQuestionBundleInput) =>
    learningAssessmentRepository.createQuestionBundle(input),

  createQuestionVersion: (
    input: Parameters<
      typeof learningAssessmentRepository.createQuestionVersion
    >[0],
  ) => learningAssessmentRepository.createQuestionVersion(input),

  addQuestionObjective: (
    input: Parameters<
      typeof learningAssessmentRepository.addQuestionObjective
    >[0],
  ) => learningAssessmentRepository.addQuestionObjective(input),

  createAssessment: (
    input: LearningAssessmentInsert & { createdBy: string },
  ) => learningAssessmentRepository.createAssessment(input),

  addAssessmentQuestion: (
    input: Parameters<
      typeof learningAssessmentRepository.addAssessmentQuestion
    >[0],
  ) => learningAssessmentRepository.addAssessmentQuestion(input),

  addAssessmentQuestions: (input: Parameters<typeof learningAssessmentRepository.addAssessmentQuestions>[0]) =>
    learningAssessmentRepository.addAssessmentQuestions(input),

  publishQuestion: (id: string, reviewerId: string) =>
    learningAssessmentRepository.publishQuestion(id, reviewerId),

  publishAssessment: (id: string, reviewerId: string) =>
    learningAssessmentRepository.publishAssessment(id, reviewerId),

  updateQuestionStatus: (
    id: string,
    status: Parameters<
      typeof learningAssessmentRepository.updateQuestionStatus
    >[1],
    reviewerId?: string,
  ) => learningAssessmentRepository.updateQuestionStatus(id, status, reviewerId),

  updateAssessmentStatus: (
    id: string,
    status: Parameters<
      typeof learningAssessmentRepository.updateAssessmentStatus
    >[1],
    reviewerId?: string,
  ) =>
    learningAssessmentRepository.updateAssessmentStatus(
      id,
      status,
      reviewerId,
    ),

  createAttempt: (
    input: Parameters<typeof learningAssessmentRepository.createAttempt>[0],
  ) => learningAssessmentRepository.createAttempt(input),

  saveAnswer: (input: LearningAttemptAnswerInput) =>
    learningAssessmentRepository.saveAnswer(input),

  submitAttempt: (id: string) =>
    learningAssessmentRepository.submitAttempt(id),

  gradeAttemptAnswer: (input: { answerId: string; awardedPoints: number; teacherFeedback?: string | null }) =>
    learningAssessmentRepository.gradeAttemptAnswer(input),
};
