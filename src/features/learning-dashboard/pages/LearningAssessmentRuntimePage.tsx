import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, Send } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningActivityService } from "@/features/learning-activity";
import { learningAssessmentService } from "@/features/learning-assessment";
import { getAssessmentErrorMessage, isAssessmentSubmitDisabled } from "@/features/learning-dashboard/utils/assessmentSubmission.mjs";
import { useTranslation } from "@/core/i18n/useTranslation";

type QuestionDisplay = {
  id: string;
  assessmentQuestionId: string;
  questionType: string;
  prompt: string;
  options: Array<{ key: string; label: string }>;
  points: number;
  required: boolean;
};

function textFromJson(value: Record<string, unknown> | null | undefined) {
  if (!value) return "";
  const candidates = [value.text, value.question, value.content, value.en];
  const match = candidates.find((item) => typeof item === "string");
  return typeof match === "string" ? match : "";
}

function optionsFromConfiguration(value: Record<string, unknown>) {
  const raw = value.options;
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((option, index) => {
    if (typeof option === "string") {
      return [{ key: String.fromCharCode(97 + index), label: option }];
    }

    if (option && typeof option === "object") {
      const record = option as Record<string, unknown>;
      const key = typeof record.key === "string"
        ? record.key
        : typeof record.value === "string"
          ? record.value
          : String.fromCharCode(97 + index);
      const label = typeof record.label === "string"
        ? record.label
        : typeof record.text === "string"
          ? record.text
          : key;

      return [{ key, label }];
    }

    return [];
  });
}

function answerPayload(value: string, questionType: string) {
  return questionType === "short_answer"
    ? { text_response: value }
    : { option_id: value };
}

export default function LearningAssessmentRuntimePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { assignmentId, assessmentId } = useParams();
  const queryClient = useQueryClient();

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [submittedAttempt, setSubmittedAttempt] = useState<Awaited<
    ReturnType<typeof learningAssessmentService.submitAttempt>
  > | null>(null);
  const [started, setStarted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pendingAnswerSaves, setPendingAnswerSaves] = useState(0);
  // Serialize writes so a slower earlier request cannot overwrite a newer answer.
  const answerSaveQueue = useRef<Promise<void>>(Promise.resolve());

  const id = assignmentId ?? "";
  const assessment = assessmentId ?? "";

  const assignmentQuery = useQuery({
    queryKey: ["learning", "assignment", id, user?.id],
    queryFn: () => learningAssignmentsService.getStudentAssignment(id, user!.id),
    enabled: Boolean(id && user?.id),
  });

  const assessmentQuery = useQuery({
    queryKey: ["learning", "assessment", assessment, user?.id],
    queryFn: async () => {
      const current = await learningAssessmentService.getAssessment(assessment);

      if (current.status !== "published") {
        throw new Error(t("studentUi.assessmentNotAvailable"));
      }

      const assignment = await learningAssignmentsService.getStudentAssignment(id, user!.id);
      if (!assignment.items.some((item) => item.itemType === "assessment" && item.assessmentId === assessment)) {
        throw new Error(t("studentUi.assessmentNotInAssignment"));
      }

      const assessmentQuestions = await learningAssessmentService.listAssessmentQuestions(assessment);
      const versions = await learningAssessmentService.listQuestionVersionsByIds(
        assessmentQuestions.map((item) => item.questionVersionId),
      );
      const questionRows = await learningAssessmentService.listQuestionsByIds(
        [...new Set(versions.map((version) => version.questionId))],
      );
      const versionsById = new Map(versions.map((version) => [version.id, version]));
      const questionsById = new Map(questionRows.map((question) => [question.id, question]));

      const questions = assessmentQuestions.map((assessmentQuestion) => {
        const version = versionsById.get(assessmentQuestion.questionVersionId);
        const question = version ? questionsById.get(version.questionId) : undefined;

        if (!version || !question) {
          throw new Error(t("studentUi.assessmentQuestionLoadError"));
        }
        if (question.questionType !== "single_choice" && question.questionType !== "true_false" && question.questionType !== "short_answer") {
          throw new Error(t("studentUi.assessmentUnsupportedQuestionType"));
        }

        const prompt = textFromJson(version.prompt);

        return {
          id: version.id,
          assessmentQuestionId: assessmentQuestion.id,
          questionType: question.questionType,
          prompt: prompt || t("studentAssessmentUi.questionFallback"),
          options: optionsFromConfiguration(version.configuration),
          points: assessmentQuestion.points,
          required: assessmentQuestion.required,
        } satisfies QuestionDisplay;
      });

      return { assessment: current, questions };
    },
    enabled: Boolean(assessment && user?.id),
  });

  const attemptsQuery = useQuery({
    queryKey: ["learning", "assessment-attempts", assessment, user?.id],
    queryFn: () => learningAssessmentService.listStudentAttemptsForAssessments([assessment], user!.id),
    enabled: Boolean(assessment && user?.id),
  });

  const allAssessmentAttempts = useMemo(
    () => (attemptsQuery.data ?? []).filter((attempt) => attempt.assessmentId === assessment),
    [attemptsQuery.data, assessment],
  );
  const existingAttempts = useMemo(
    () => allAssessmentAttempts.filter((attempt) => attempt.assignmentId === id),
    [allAssessmentAttempts, id],
  );
  // The database also counts legacy attempts without an assignment_id
  // against the selected assignment's max_attempts limit.
  const attemptsCountedForLimit = useMemo(
    () => allAssessmentAttempts.filter((attempt) => attempt.assignmentId === id || attempt.assignmentId === null),
    [allAssessmentAttempts, id],
  );
  const resumableAttempt = useMemo(
    () => [...existingAttempts]
      .filter((attempt) => attempt.status === "in_progress")
      .sort((a, b) => b.attemptNumber - a.attemptNumber)[0] ?? null,
    [existingAttempts],
  );
  const attemptAnswersQuery = useQuery({
    queryKey: ["learning", "assessment-attempt-answers", attemptId],
    queryFn: () => learningAssessmentService.listAttemptAnswers(attemptId!),
    enabled: Boolean(attemptId && started),
  });

  const answers = useMemo(() => {
    const restoredAnswers = Object.fromEntries(
      (attemptAnswersQuery.data ?? []).flatMap((answer) => {
        const savedValue = answer.answer.text_response ?? answer.answer.option_id;
        return typeof savedValue === "string" ? [[answer.assessmentQuestionId, savedValue]] : [];
      }),
    );
    return { ...restoredAnswers, ...answerDrafts };
  }, [attemptAnswersQuery.data, answerDrafts]);

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error(t("studentUi.assessmentSignInRequired"));
      if (!assignmentQuery.data) {
        throw new Error(t("studentUi.assignmentInfoUnavailable"));
      }
      if (!assessmentQuery.data) {
        throw new Error(t("studentUi.assessmentInfoUnavailable"));
      }

      const maxAttempts = assignmentQuery.data.assignment.maxAttempts;
      let attempt = resumableAttempt;

      if (!attempt) {
        // The database applies max_attempts per assignment (including legacy
        // unlinked attempts), while attempt_number is sequenced per assessment.
        if (maxAttempts !== null && attemptsCountedForLimit.length >= maxAttempts) {
          throw new Error(t("studentUi.maximumAttemptsReached"));
        }

        const previousAttempt = [...allAssessmentAttempts].sort(
          (a, b) => b.attemptNumber - a.attemptNumber,
        )[0] ?? null;

        attempt = await learningAssessmentService.createAttempt({
          tenantId: user.tenantId,
          organizationId: assignmentQuery.data.assignment.organizationId,
          assignmentId: id,
          assessmentId: assessment,
          studentUserId: user.id,
          attemptNumber: (previousAttempt?.attemptNumber ?? 0) + 1,
          previousAttemptId: previousAttempt?.id ?? null,
        });
      }

      let session: Awaited<ReturnType<typeof learningActivityService.startForStudent>> | null = null;
      try {
        session = await learningActivityService.startForStudent(
          user.id,
          "assessment",
          assessment,
        );
        await learningActivityService.logEvent({
          tenantId: session.tenantId,
          organizationId: session.organizationId,
          studentUserId: user.id,
          sessionId: session.id,
          activityType: "assessment_started",
          assessmentId: assessment,
          assignmentId: id,
        });
      } catch {
        // Activity telemetry must not strand an already-created assessment attempt.
      }
      return { attempt, session };
    },
    onSuccess: ({ attempt, session }) => {
      setAttemptId(attempt.id);
      setSessionId(session?.id ?? null);
      setStarted(true);
    },
  });

  const saveAnswerMutation = useMutation({
    mutationFn: async ({
      questionId,
      value,
      questionType,
    }: {
      questionId: string;
      value: string;
      questionType: string;
    }) => {
      if (!attemptId) throw new Error(t("studentUi.assessmentAttemptNotStarted"));

      return learningAssessmentService.saveAnswer({
        attemptId,
        assessmentQuestionId: questionId,
        answer: answerPayload(value, questionType),
      });
    },
  });

  const persistAnswer = async (questionId: string, value: string, questionType: string) => {
    setPendingAnswerSaves((count) => count + 1);
    const queuedSave = answerSaveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await saveAnswerMutation.mutateAsync({ questionId, value, questionType });
      });
    answerSaveQueue.current = queuedSave;
    try {
      await queuedSave;
    } catch {
      // Keep the rejection handled; the mutation error is shown below.
    } finally {
      setPendingAnswerSaves((count) => Math.max(0, count - 1));
    }
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!attemptId) throw new Error(t("studentUi.assessmentAttemptNotStarted"));

      const questions = assessmentQuery.data?.questions ?? [];

      for (const question of questions) {
        const value = answers[question.assessmentQuestionId];

        if (question.required && !value?.trim()) {
          throw new Error(t("studentUi.answerQuestionPrefix") + (questions.indexOf(question) + 1) + t("studentUi.answerQuestionSuffix"));
        }

        if (value?.trim()) {
          await learningAssessmentService.saveAnswer({
            attemptId,
            assessmentQuestionId: question.assessmentQuestionId,
            answer: answerPayload(value, question.questionType),
          });
        }
      }

      return learningAssessmentService.submitAttempt(attemptId);
    },
    onSuccess: async (attempt) => {
      setSubmittedAttempt(attempt);

      if (sessionId && user?.id) {
        try {
          const session = await learningActivityService.listSessions(user.id);
          const activeSession = session.find((item) => item.id === sessionId);
          if (activeSession) {
            await learningActivityService.logEvent({
              tenantId: activeSession.tenantId,
              organizationId: activeSession.organizationId,
              studentUserId: user.id,
              sessionId,
              activityType: "assessment_submitted",
              assessmentId: assessment,
              assignmentId: id,
            });
          }
          await learningActivityService.endSession(sessionId);
        } catch {
          // Submission has succeeded; telemetry failures must not hide the result.
        }
      }
      if (attempt.status !== "evaluated") {
        await queryClient.invalidateQueries({
          queryKey: ["learning", "assessment-attempts", assessment, user?.id],
        });
        return;
      }

      const wasCompleted = assignmentQuery.data?.progress?.status === "completed";
      let progress: Awaited<ReturnType<typeof learningAssignmentsService.refreshProgressForStudent>> | null = null;
      try {
        progress = await learningAssignmentsService.refreshProgressForStudent(id, user!.id);
      } catch {
        // The assessment result is already saved; progress refresh can be retried later.
      }

      if (!wasCompleted && progress?.status === "completed") {
        try {
          const assignmentSession = await learningActivityService.startForStudent(
            user!.id,
            "assignment",
            id,
          );
          await learningActivityService.logEvent({
            tenantId: assignmentSession.tenantId,
            organizationId: assignmentSession.organizationId,
            studentUserId: user!.id,
            sessionId: assignmentSession.id,
            activityType: "assignment_completed",
            assignmentId: id,
          });
        } catch {
          // Completion is persisted separately; its activity event is best-effort.
        }
      }

      await queryClient.invalidateQueries({
        queryKey: ["learning", "assessment-attempts", assessment, user?.id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["learning", "student-overview", user?.id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["learning", "progress", user?.id],
      });
    },
  });

  useEffect(() => {
    if (!started || !attemptId) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!submittedAttempt) {
        event.preventDefault();
        event.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [started, attemptId, submittedAttempt]);

  const loadError = assignmentQuery.error ?? assessmentQuery.error ?? attemptsQuery.error;

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        Sign in to take this assessment.
      </div>
    );
  }

  if (assignmentQuery.isPending || assessmentQuery.isPending || attemptsQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (assignmentQuery.isError || assessmentQuery.isError || attemptsQuery.isError) {
    return (
      <div className="space-y-4">
        <Link
          to={`/learning/assignments/${id}`}
          className="inline-flex items-center gap-2 text-sm text-slate-600"
        >
          <ArrowLeft size={16} />
          Back to assignment
        </Link>

        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
          <AlertCircle size={20} />
          <div>
            <p className="font-semibold">{t("studentUi.assessmentLoadError")}</p>
            <p className="mt-1 text-sm">
              {attemptsQuery.isError
                ? t("studentUi.assessmentAttemptHistoryUnavailable")
                : t("studentUi.assessmentUnavailableToAccount")}
            </p>

            {loadError instanceof Error && (
              <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-red-100 p-3 text-xs">
                {loadError.message}
              </pre>
            )}
            <button
              type="button"
              onClick={() => {
                void assignmentQuery.refetch();
                void assessmentQuery.refetch();
                void attemptsQuery.refetch();
              }}
              className="mt-3 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow-sm"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { assessment: currentAssessment, questions } = assessmentQuery.data;
  const maxAttempts = assignmentQuery.data.assignment.maxAttempts;
  // max_attempts belongs to the assignment; attempt numbers are shared by
  // the student across assignments that reuse the same assessment.
  const attemptsRemaining = maxAttempts === null ? null : Math.max(maxAttempts - attemptsCountedForLimit.length, 0);
  const latestEvaluatedAttempt = [...existingAttempts]
    .filter((attempt) => attempt.status === "evaluated")
    .sort((a, b) => b.attemptNumber - a.attemptNumber)[0];

  if (submittedAttempt) {
    return (
      <div className="space-y-6">

        <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
          <CheckCircle2 size={28} />
          <h1 className="mt-3 text-2xl font-bold">{t("studentUi.assessmentSubmitted")}</h1>
          <p className="mt-2 text-sm text-slate-300">
            {submittedAttempt.status === "evaluated" ? t("studentUi.assessmentAnswersEvaluated") : t("studentUi.assessmentAnswersSubmittedForReview")}
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {submittedAttempt.status === "evaluated" ? (
              <>
                <div>
                  <p className="text-sm text-slate-500">{t("studentUi.score")}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {submittedAttempt.score ?? 0} / {submittedAttempt.maxScore ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">{t("studentUi.percentage")}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {submittedAttempt.percentage ?? 0}%
                  </p>
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <p className="text-sm text-slate-500">{t("studentUi.result")}</p>
                <p className="mt-1 text-lg font-semibold text-amber-700">{t("studentUi.awaitingTeacherReview")}</p>
              </div>
            )}
            <div>
              <p className="text-sm text-slate-500">{t("studentUi.status")}</p>
              <p className="mt-1 text-2xl font-bold capitalize text-slate-900">
                {submittedAttempt.status.replace("_", " ")}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/learning/assignments/${id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <ArrowLeft size={17} />
              Back to assignment
            </Link>

            <Link
              to="/learning/progress"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              View progress
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!started && attemptsRemaining === 0 && !resumableAttempt) {
    return (
      <div className="space-y-6">

        <Link
          to={`/learning/assignments/${id}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600"
        >
          <ArrowLeft size={16} />
          Back to assignment
        </Link>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="text-sm font-medium text-slate-500">{t("studentUi.assessment")}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {currentAssessment.title}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            You have used all available attempts for this assessment.
          </p>

          {latestEvaluatedAttempt && (
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-sm text-slate-500">{t("studentUi.latestScore")}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {latestEvaluatedAttempt.score ?? 0} / {latestEvaluatedAttempt.maxScore ?? 0}
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-500">{t("studentUi.percentage")}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {latestEvaluatedAttempt.percentage ?? 0}%
                </p>
              </div>
              <div>
                <p className="text-sm text-slate-500">{t("studentUi.attemptsUsed")}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {existingAttempts.length}
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/learning/assignments/${id}`}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <ArrowLeft size={17} />
              Back to assignment
            </Link>
            <Link
              to="/learning/progress"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              View progress
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="space-y-6">

        <Link
          to={`/learning/assignments/${id}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600"
        >
          <ArrowLeft size={16} />
          Back to assignment
        </Link>

        <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
          <p className="text-sm text-slate-300">{t("studentUi.assessment")}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {currentAssessment.title}
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            {currentAssessment.description || t("studentUi.assessmentCompleteAndSubmit")}
          </p>

          <div className="mt-5 flex flex-wrap gap-4 text-sm text-slate-300">
            <span className="inline-flex items-center gap-2">
              <Clock3 size={16} />
              {questions.length} {questions.length === 1 ? "question" : "questions"}
            </span>
            <span>{attemptsRemaining === null ? t("studentUi.unlimitedAttempts") : `${attemptsRemaining} ${t("studentUi.attemptsRemaining")}`}</span>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <button
            type="button"
            disabled={startMutation.isPending || (attemptsRemaining === 0 && !resumableAttempt) || questions.length === 0}
            onClick={() => startMutation.mutate()}
            className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startMutation.isPending ? t("studentUi.assessmentStarting") : questions.length === 0 ? t("studentUi.assessmentNoQuestions") : attemptsRemaining === 0 && !resumableAttempt ? t("studentUi.assessmentNoAttemptsRemaining") : resumableAttempt ? t("studentUi.assessmentResume") : t("studentUi.assessmentStart")}
          </button>

          {questions.length === 0 && (
            <p className="mt-3 text-sm text-amber-700">
              This assessment has no available questions, so it cannot be started yet. Please contact your teacher.
            </p>
          )}

          {startMutation.isError && (
            <p className="mt-3 text-sm text-red-600">
              {startMutation.error instanceof Error
                ? startMutation.error.message
                : t("studentUi.assessmentStartError")}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <p className="text-sm text-slate-300">{t("studentUi.assessmentAttempt")}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          {currentAssessment.title}
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          Answer all required questions before submitting.
        </p>
      </section>

      <div className="space-y-4">
        {questions.map((question, index) => (
          <section
            key={question.assessmentQuestionId}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Question {index + 1}
                </p>
                <h2 className="mt-2 font-semibold text-slate-900">
                  {question.prompt}
                </h2>
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-500">
                {question.points} pt
              </span>
            </div>

            {(question.questionType === "single_choice" || question.questionType === "true_false") && (
              <div className="mt-5 space-y-3">
                {question.options.map((option) => (
                  <label
                    key={option.key}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <input
                      type="radio"
                      disabled={submitMutation.isPending || Boolean(submittedAttempt)}
                      name={question.assessmentQuestionId}
                      value={option.key}
                      checked={answers[question.assessmentQuestionId] === option.key}
                      onChange={(event) => {
                        const value = event.target.value;
                        setAnswerDrafts((current) => ({
                          ...current,
                          [question.assessmentQuestionId]: value,
                        }));
                        void persistAnswer(question.assessmentQuestionId, value, question.questionType);
                      }}
                    />
                    <span className="text-sm text-slate-700">
                      {option.key}. {option.label}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {question.questionType === "short_answer" && (
              <label className="mt-5 block">
                <span className="mb-2 block text-sm font-medium text-slate-700">{t("studentUi.yourWrittenAnswer")}</span>
                <textarea
                  value={answers[question.assessmentQuestionId] ?? ""}
                  disabled={submitMutation.isPending || Boolean(submittedAttempt)}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAnswerDrafts((current) => ({
                      ...current,
                      [question.assessmentQuestionId]: value,
                    }));
                  }}
                  rows={4}
                  maxLength={10000}
                  className="input min-h-28 w-full resize-y"
                  placeholder={t("studentUi.answerPlaceholder")}
                />
                <span className="mt-1 block text-xs text-slate-500">{t("studentUi.teacherWillMarkResponse")}</span>
              </label>
            )}

          </section>
        ))}
      </div>

      <section className="sticky bottom-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
        <button
          type="button"
          disabled={isAssessmentSubmitDisabled({ isSubmitting: submitMutation.isPending, pendingAnswerSaves, isRestoringAnswers: attemptAnswersQuery.isPending || attemptAnswersQuery.isError })}
          onClick={() => submitMutation.mutate()}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send size={17} />
          {submitMutation.isPending ? t("studentUi.submitting") : pendingAnswerSaves > 0 ? t("studentUi.savingAnswers") : t("studentUi.submitAssessment")}
        </button>

        {attemptAnswersQuery.isError && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-red-600">
            <span>{t("studentUi.answersRestoreError")}</span>
            <button type="button" onClick={() => void attemptAnswersQuery.refetch()} className="rounded-lg border border-red-200 px-2 py-1 font-semibold">{t("studentUi.tryAgain")}</button>
          </div>
        )}
        {attemptAnswersQuery.isPending && (
          <p className="mt-3 text-sm text-slate-500">{t("studentUi.restoringSavedAnswers")}</p>
        )}
        {saveAnswerMutation.isError && (
          <p className="mt-3 text-sm text-red-600">
            {getAssessmentErrorMessage(saveAnswerMutation.error, t("studentUi.answerSaveError"))}
          </p>
        )}
        {submitMutation.isError && (
          <p className="mt-3 text-sm text-red-600">
            {getAssessmentErrorMessage(submitMutation.error, t("studentUi.assessmentSubmitError"))}
          </p>
        )}
      </section>
    </div>
  );
}





