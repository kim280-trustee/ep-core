import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Loader2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningTeacherService } from "@/features/learning-teacher/services/learning-teacher.service";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningAssessmentService } from "../services/learning-assessment.service";
import { useTranslation } from "@/core/i18n/useTranslation";

type GradeDraft = { score: string; feedback: string };

export default function TeacherAssessmentReviewPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { assessmentId = "" } = useParams();
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, GradeDraft>>({});

  const classesQuery = useQuery({
    queryKey: ["learning", "teacher-classes", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id),
  });
  const assessmentQuery = useQuery({
    queryKey: ["learning", "assessment-review", "assessment", assessmentId],
    queryFn: () => learningAssessmentService.getAssessment(assessmentId),
    enabled: Boolean(assessmentId && user?.id),
  });
  const canReview = Boolean(
    assessmentQuery.data?.organizationId &&
    classesQuery.data?.some((item) => item.membership.organizationId === assessmentQuery.data?.organizationId),
  );

  const reviewQuery = useQuery({
    queryKey: ["learning", "assessment-review", assessmentId],
    enabled: Boolean(canReview && assessmentQuery.data?.status === "published"),
    queryFn: async () => {
      const [assessmentQuestions, attempts] = await Promise.all([
        learningAssessmentService.listAssessmentQuestions(assessmentId),
        learningAssessmentService.listAttemptsForAssessment(assessmentId),
      ]);
      const [versions, answers] = await Promise.all([
        learningAssessmentService.listQuestionVersionsByIds(assessmentQuestions.map((item) => item.questionVersionId)),
        learningAssessmentService.listAttemptAnswersForAttempts(attempts.map((attempt) => attempt.id)),
      ]);
      const questionIds = [...new Set(versions.map((version) => version.questionId))];
      const questions = await learningAssessmentService.listQuestionsByIds(questionIds);
      const versionById = new Map(versions.map((version) => [version.id, version]));
      const questionById = new Map(questions.map((question) => [question.id, question]));
      const questionByAssessmentQuestionId = new Map(assessmentQuestions.map((item) => {
        const version = versionById.get(item.questionVersionId);
        const question = version ? questionById.get(version.questionId) : undefined;
        return [item.id, { item, version, question }] as const;
      }));
      const answersByAttempt = new Map<string, typeof answers>();
      for (const answer of answers) {
        const attemptAnswers = answersByAttempt.get(answer.attemptId) ?? [];
        attemptAnswers.push(answer);
        answersByAttempt.set(answer.attemptId, attemptAnswers);
      }
      const attemptsWithAnswers = attempts.map((attempt) => {
        const manualAnswers = (answersByAttempt.get(attempt.id) ?? []).flatMap((answer) => {
          const detail = questionByAssessmentQuestionId.get(answer.assessmentQuestionId);
          if (!detail?.version || !detail.question || detail.question.questionType !== "short_answer") return [];
          return [{
            answer,
            points: detail.item.points,
            prompt: typeof detail.version.prompt.text === "string" ? detail.version.prompt.text : detail.question.code,
            response: typeof answer.answer.text_response === "string" ? answer.answer.text_response : "",
          }];
        });
        return { attempt, answers: manualAnswers };
      });
          return attemptsWithAnswers
        .filter((row) =>
          row.attempt.status === "evaluating" ||
          (row.attempt.status === "evaluated" && row.answers.length > 0)
        )
        .sort((a, b) => b.attempt.createdAt.localeCompare(a.attempt.createdAt));
    },
  });

  const gradeMutation = useMutation({
    mutationFn: (input: { answerId: string; awardedPoints: number; teacherFeedback: string; assignmentId: string | null; studentUserId: string }) =>
      learningAssessmentService.gradeAttemptAnswer({
        answerId: input.answerId,
        awardedPoints: input.awardedPoints,
        teacherFeedback: input.teacherFeedback,
      }),
    onSuccess: async (result, variables) => {
      if (result.status === "evaluated" && variables.assignmentId) {
        try {
          await learningAssignmentsService.refreshProgressForStudent(variables.assignmentId, variables.studentUserId);
        } catch {
          // Marking is already persisted; assignment progress can be refreshed separately.
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-review", assessmentId] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-attempts"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "progress"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assignment"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "gradebook"] });
    },
  });

  const pendingCount = useMemo(
    () => (reviewQuery.data ?? []).reduce((count, row) => count + row.answers.filter((item) => item.answer.evaluationStatus === "pending").length, 0),
    [reviewQuery.data],
  );

  if (!user) return <Panel>{t("teacherUi.assessmentSignIn")}</Panel>;
  if (classesQuery.isPending || assessmentQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classesQuery.isError || assessmentQuery.isError || !assessmentQuery.data) {
    return <Panel>{t("teacherUi.assessmentLoadError")}</Panel>;
  }
  if (!canReview) return <Panel>{t("teacherUi.assessmentAccessError")}</Panel>;
  if (assessmentQuery.data.status !== "published") return <Panel>{t("teacherUi.publishedOnly")}</Panel>;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/teacher/assessments" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
        <ArrowLeft size={16} />{t("teacherUi.assessmentBack")}
      </Link>

      <header className="rounded-2xl bg-slate-900 p-6 text-white">
        <div className="flex items-center gap-2 text-sm text-slate-300"><ClipboardCheck size={17} />{t("teacherUi.teacherMarking")}</div>
        <h1 className="mt-1 text-2xl font-bold">{assessmentQuery.data.title}</h1>
        <p className="mt-2 text-sm text-slate-300">{t("teacherUi.reviewWrittenResponses")}</p>
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-300">
          <span>{reviewQuery.data?.length ?? 0} {t("teacherUi.attempts")}</span>
          <span>{pendingCount} {t("teacherUi.responsesAwaitingReview")}</span>
        </div>
      </header>

      {reviewQuery.isPending ? <div className="h-40 animate-pulse rounded-2xl bg-slate-100" /> : reviewQuery.isError ? (
        <Panel><div className="flex flex-wrap items-center justify-between gap-3"><span>{t("teacherUi.studentResponsesLoadError")}</span><button type="button" onClick={() => void reviewQuery.refetch()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">{t("teacherUi.retryLoadingResponses")}</button></div></Panel>
      ) : !reviewQuery.data?.length ? (
        <Panel>{t("teacherUi.noAttempts")}</Panel>
      ) : (
        <div className="space-y-4">
          {reviewQuery.data.map(({ attempt, answers }) => (
            <section key={attempt.id} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-semibold text-slate-900">{t("teacherUi.studentAccount")} · {attempt.studentUserId.slice(-8)}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t("teacherUi.attempt")} {attempt.attemptNumber} · {t("teacherUi.submitted")} {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "—"}</p>
                </div>
                <span className={attempt.status === "evaluated" ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800" : "rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"}>
                  {attempt.status === "evaluated" ? t("teacherUi.marked") : t("teacherUi.awaitingReview")}
                </span>
              </div>
              {!answers.length ? (
                <p className="mt-4 text-sm text-slate-500">{t("teacherUi.noWrittenAnswers")}</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {answers.map(({ answer, points, prompt, response }) => {
                    const draft = drafts[answer.id] ?? {
                      score: answer.awardedPoints === null ? "" : String(answer.awardedPoints),
                      feedback: typeof answer.feedback?.teacher_feedback === "string" ? answer.feedback.teacher_feedback : "",
                    };
                    const score = Number(draft.score);
                    const validScore = isValidGradeDraft(draft.score, points);
                    const pending = answer.evaluationStatus === "pending";
                    return (
                      <article key={answer.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-semibold text-slate-900">{prompt}</h3>
                          <span className="text-xs text-slate-500">{t("teacherUi.maximumPoints")} {points} {t("teacherUi.points")}</span>
                        </div>
                        <div className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-7 text-slate-800">{response || t("teacherUi.noWrittenResponse")}</div>
                        {pending ? (
                          <div className="mt-4 grid gap-3 md:grid-cols-[9rem_1fr_auto] md:items-end">
                            <label className="text-sm font-medium text-slate-700">{t("teacherUi.awardedPoints")}
                              <input type="number" min="0" max={points} step="0.01" required aria-invalid={!validScore && draft.score.trim() !== ""} value={draft.score} onChange={(event) => setDrafts((current) => ({ ...current, [answer.id]: { ...draft, score: event.target.value } }))} className="input mt-1 w-full" />
                            </label>
                            <label className="text-sm font-medium text-slate-700">{t("teacherUi.feedback")}
                              <textarea rows={2} maxLength={2000} value={draft.feedback} onChange={(event) => setDrafts((current) => ({ ...current, [answer.id]: { ...draft, feedback: event.target.value } }))} className="input mt-1 w-full resize-y" placeholder={t("teacherUi.feedbackPlaceholder")} />
                              <span className="mt-1 block text-right text-xs text-slate-500">{draft.feedback.length}/2000</span>
                            </label>
                            <button type="button" disabled={!validScore || gradeMutation.isPending} onClick={() => gradeMutation.mutate({ answerId: answer.id, awardedPoints: score, teacherFeedback: draft.feedback, assignmentId: attempt.assignmentId ?? null, studentUserId: attempt.studentUserId })} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                              {gradeMutation.isPending && gradeMutation.variables?.answerId === answer.id ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}{t("teacherUi.saveMark")}
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                            {t("teacherUi.markedLabel")} {answer.awardedPoints ?? 0} / {points}
                            {typeof answer.feedback?.teacher_feedback === "string" && answer.feedback.teacher_feedback && <p className="mt-1">{answer.feedback.teacher_feedback}</p>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
              {attempt.status === "evaluated" && attempt.score !== null && (
                <p className="mt-4 text-sm font-semibold text-emerald-800">{t("teacherUi.finalResult")} {attempt.score} / {attempt.maxScore} ({attempt.percentage ?? 0}%)</p>
              )}
            </section>
          ))}
        </div>
      )}
      {gradeMutation.isError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{gradeMutation.error instanceof Error ? gradeMutation.error.message : t("teacherUi.couldNotSaveMark")}</p>}
      {gradeMutation.isSuccess && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{gradeMutation.data?.status === "evaluated" ? t("teacherUi.allResponsesMarked") : t("teacherUi.markSavedPending")}</p>}
    </div>
  );
}

function isValidGradeDraft(value: string, maximum: number) {
  if (!value.trim()) return false;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 && score <= maximum && Math.abs(score * 100 - Math.round(score * 100)) < 0.000001;
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{children}</div>;
}
