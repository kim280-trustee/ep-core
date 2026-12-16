import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, CheckCircle2, Circle, Clock3, Play } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningAssessmentService } from "@/features/learning-assessment";
import { learningActivityService } from "@/features/learning-activity";
import { learningContentService } from "@/features/learning-content";

function dateLabel(value: string | null, noDueDate: string, language: string) {
  if (!value) return noDueDate;
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function LearningAssignmentDetailPage() {
  const { t, language } = useTranslation();
  const { user } = useAuth();
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const id = assignmentId ?? "";

  const query = useQuery({
    queryKey: ["learning", "assignment", id, user?.id],
    queryFn: async () => {
      const result = await learningAssignmentsService.getStudentAssignment(id, user!.id);
      const assessmentIds = result.items.filter((item) => item.itemType === "assessment" && item.assessmentId).map((item) => item.assessmentId as string);
      const [attempts, results, contentResponses] = await Promise.all([
        assessmentIds.length ? learningAssessmentService.listAttempts(user!.id) : Promise.resolve([]),
        assessmentIds.length ? learningAssessmentService.listResults(user!.id) : Promise.resolve([]),
        learningContentService.listStudentResponses(user!.id),
      ]);
      const attemptIds = new Set(attempts.filter((attempt) => assessmentIds.includes(attempt.assessmentId)).map((attempt) => attempt.id));
      const subjectNames=await learningAssignmentsService.listStudentAssignmentSubjects([result.assignment]);
      return {
        ...result,
        subjectName:subjectNames[result.assignment.id]??null,
        assessmentResults: results.filter((item) => attemptIds.has(item.attemptId)).sort((a, b) => new Date(b.evaluatedAt).getTime() - new Date(a.evaluatedAt).getTime()),
        contentResponses: contentResponses.filter((response) => response.assignmentId === id),
      };
    },
    enabled: Boolean(id && user?.id),
  });

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("You must be signed in.");
      const result = await learningAssignmentsService.startForStudent(id, user.id);

      // Progress state is the critical operation. Activity logging is telemetry and
      // must never prevent the student from opening the assignment.
      void (async () => {
        try {
          const session = await learningActivityService.startForStudent(user.id, "assignment", id);
          await learningActivityService.logEvent({
            tenantId: session.tenantId,
            organizationId: session.organizationId,
            studentUserId: user.id,
            sessionId: session.id,
            activityType: "assignment_started",
            assignmentId: id,
          });
        } catch {
          // Telemetry failure must not block assignment navigation.
        }
      })();

      return result;
    },
    onSuccess: () => {
      const nextItem =
        query.data?.items.find((item) => item.itemType === "content" && item.contentItemId) ??
        query.data?.items.find((item) => item.itemType === "assessment" && item.assessmentId);
      if (nextItem?.itemType === "content" && nextItem.contentItemId) {
        navigate(`/learning/assignments/${id}/content/${nextItem.contentItemId}`);
        return;
      }
      if (nextItem?.itemType === "assessment" && nextItem.assessmentId) {
        navigate(`/learning/assignments/${id}/assessments/${nextItem.assessmentId}`);
      }
      void queryClient.invalidateQueries({ queryKey: ["learning", "assignment", id, user?.id] });
      void queryClient.invalidateQueries({ queryKey: ["learning", "student-overview", user?.id] });
    },
  });
  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        {t("studentAssignmentDetail.signIn")}
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-4">
        <Link
          to="/learning/assignments"
          className="inline-flex items-center gap-2 text-sm text-slate-600"
        >
          <ArrowLeft size={16} />
          {t("studentAssignmentDetail.back")}
        </Link>

        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
          <AlertCircle size={20} />

          <div>
            <p className="font-semibold">
              {t("studentAssignmentDetail.loadError")}
            </p>

            <p className="mt-1 text-sm">
              {t("studentAssignmentDetail.unavailable")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { assignment, items, progress } = query.data;
  const completed = progress?.status === "completed";

  return (
    <div className="space-y-6">

      <Link
        to="/learning/assignments"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft size={16} />
        {t("studentAssignmentDetail.back")}
      </Link>

      <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <p className="text-sm text-slate-300">{t("studentAssignmentDetail.assignment")}</p>

        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          {assignment.title}
        </h1>
        {query.data.subjectName && <p className="mt-2 inline-flex rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white">{query.data.subjectName}</p>}

        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          {assignment.description ||
            t("studentAssignmentDetail.description")}
        </p>

        <div className="mt-5 flex flex-wrap gap-4 text-sm text-slate-300">
          <span className="inline-flex items-center gap-2">
            <Clock3 size={16} />
            {assignment.dueAt
              ? `${t("studentAssignmentDetail.due")} ${dateLabel(assignment.dueAt, t("studentAssignmentDetail.noDueDate"), language)}`
              : t("studentAssignmentDetail.noDueDate")}
          </span>

          <span>
            {items.length} {items.length === 1 ? t("studentAssignmentDetail.item") : t("studentAssignmentDetail.items")}
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          {t("studentAssignmentDetail.progress")}
        </h2>

        <div className="mt-4 flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              completed
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {completed
              ? t("studentAssignmentDetail.completed")
              : progress?.status === "in_progress"
                ? t("studentAssignmentDetail.inProgress")
                : t("studentAssignmentDetail.notStarted")}
          </span>

          {progress?.lastActivityAt && (
            <span className="text-sm text-slate-500">
              {t("studentAssignmentDetail.lastActivity")}{dateLabel(progress.lastActivityAt, t("studentAssignmentDetail.noDueDate"), language)}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={startMutation.isPending || completed}
          onClick={() => startMutation.mutate()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {completed ? (
            <CheckCircle2 size={17} />
          ) : (
            <Play size={17} />
          )}

          {completed
            ? t("studentAssignmentDetail.completed")
            : startMutation.isPending
              ? t("studentAssignmentDetail.starting")
              : progress?.status === "in_progress"
                ? t("studentAssignmentDetail.continue")
                : t("studentAssignmentDetail.start")}
        </button>

        {startMutation.isError && (
          <p className="mt-3 text-sm text-red-600">
            {startMutation.error instanceof Error
              ? startMutation.error.message
              : t("studentAssignmentDetail.couldNotStart")}
          </p>
        )}
      </section>

      {query.data.contentResponses.some((response) => response.score !== null || Boolean(response.teacherFeedback?.trim())) && (
        <section aria-labelledby="assignment-feedback-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="assignment-feedback-heading" className="text-lg font-semibold text-slate-900">{t("studentAssignmentDetail.feedback")}</h2>
          <div className="mt-4 space-y-4">
            {query.data.contentResponses.filter((response) => response.score !== null || Boolean(response.teacherFeedback?.trim())).map((response) => (
              <article key={response.id} className="rounded-xl bg-slate-50 p-4">
                {response.score !== null && response.maxScore !== null && (
                  <p className="text-xl font-bold text-slate-900">
                    {response.score}/{response.maxScore}
                    <span className="ml-2 text-sm font-semibold text-slate-600">
                      ({response.maxScore > 0 ? ((response.score / response.maxScore) * 100).toFixed(2) : "0.00"}%)
                    </span>
                  </p>
                )}
                {response.teacherFeedback?.trim() && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("studentAssignmentDetail.teacherFeedback")}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{response.teacherFeedback}</p>
                  </div>
                )}
                {response.score === null && <p className="text-sm text-slate-600">{t("studentAssignmentDetail.awaitingGrading")}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          {t("studentAssignmentDetail.learningItems")}
        </h2>


        <div className="mt-4 divide-y divide-slate-100">
          {items.length ? items.map((item, index) => {
            const itemLabel = item.itemType === "assessment" ? t("studentAssignmentDetail.assessment") : t("studentAssignmentDetail.content");
            const itemContent = (
              <>
                <div className="flex items-center gap-3">
                  <Circle size={15} className="shrink-0 text-slate-400" />
                  <div>
                    <p className="font-medium text-slate-800">{t("studentAssignmentDetail.itemNumber")}{index + 1}: {itemLabel}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.required ? t("studentAssignmentDetail.required") : t("studentAssignmentDetail.optional")}{t("studentAssignmentDetail.activity")}</p>
                  </div>
                </div>
                {((item.itemType === "assessment" && item.assessmentId) || (item.itemType === "content" && item.contentItemId)) && (
                  <span className="text-sm font-semibold text-slate-900">{t("studentAssignmentDetail.open")}</span>
                )}
              </>
            );
            if (item.itemType === "assessment" && item.assessmentId) {
              return <Link key={item.id} to={`/learning/assignments/${id}/assessments/${item.assessmentId}`} className="flex items-center justify-between gap-4 py-4 transition hover:bg-slate-50 first:pt-0">{itemContent}</Link>;
            }
            if (item.itemType === "content" && item.contentItemId) {
              return <Link key={item.id} to={`/learning/assignments/${id}/content/${item.contentItemId}`} className="flex items-center justify-between gap-4 py-4 transition hover:bg-slate-50 first:pt-0">{itemContent}</Link>;
            }
            return <div key={item.id} className="flex items-center gap-3 py-4 first:pt-0">{itemContent}</div>;
          }) : (
            <p className="text-sm text-slate-500">{t("studentAssignmentDetail.noItems")}</p>
          )}
        </div>
      </section>
    </div>
  );
}