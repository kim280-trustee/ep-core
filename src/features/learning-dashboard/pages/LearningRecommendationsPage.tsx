import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningMasteryService } from "@/features/learning-mastery";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { useTranslation } from "@/core/i18n/useTranslation";

function label(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()); }

export default function LearningRecommendationsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const id = user?.id ?? "";
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "content" | "assessment" | "high_priority">("all");
  const query = useQuery({
    queryKey: ["learning", "recommendations", id],
    queryFn: async () => {
      const recommendations = await learningMasteryService.listRecommendations(id);
      const assignments = await learningAssignmentsService.listStudentAssignments(id);
      const assignmentItems = await learningAssignmentsService.listItemsForAssignments(
        assignments.map((assignment) => assignment.id),
      );
      const itemsByAssignment = new Map<string, typeof assignmentItems>();
      for (const activity of assignmentItems) {
        const items = itemsByAssignment.get(activity.assignmentId) ?? [];
        items.push(activity);
        itemsByAssignment.set(activity.assignmentId, items);
      }
      return recommendations.map((item) => {
        const candidate = assignments.find((assignment) =>
          (itemsByAssignment.get(assignment.id) ?? []).some((activity) =>
            item.assessmentId
              ? activity.itemType === "assessment" && activity.assessmentId === item.assessmentId
              : item.contentItemId
                ? activity.itemType === "content" && activity.contentItemId === item.contentItemId
                : false
          )
        );
        return { ...item, assignmentId: candidate?.id ?? null };
      }).filter((item) => !item.assessmentId || Boolean(item.assignmentId));
    },
    enabled: Boolean(id),
  });
  const dismiss = useMutation({
    mutationFn: (recommendationId: string) => learningMasteryService.dismissRecommendation(recommendationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["learning", "recommendations", id] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "student-overview", id] });
    },
  });
  const complete = useMutation({
    mutationFn: (recommendationId: string) => learningMasteryService.completeRecommendation(recommendationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["learning", "recommendations", id] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "student-overview", id] });
    },
  });

  if (!user) return <div className="rounded-2xl border border-slate-200 bg-white p-6">{t("studentUi.recommendationsSignIn")}</div>;
  if (query.isPending) return <div className="space-y-4"><div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" /><div className="h-48 animate-pulse rounded-2xl bg-slate-200" /></div>;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredRecommendations = query.data
    .filter((item) => {
      if (filter === "content" && !item.contentItemId) return false;
      if (filter === "assessment" && !item.assessmentId) return false;
      if (filter === "high_priority" && item.priority < 4) return false;
      if (!normalizedSearch) return true;
      return [label(item.recommendationType), reason(item.reason, t("studentUi.recommendationReasonFallback")), item.objectiveId ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    })
    .sort((a, b) => b.priority - a.priority);

  return (
    <div className="space-y-6">

      <section><p className="text-sm font-medium text-slate-500">{t("studentUi.studentLearning")}</p><h1 className="mt-1 text-2xl font-bold text-slate-900">{t("studentUi.recommendedForYou")}</h1><p className="mt-2 text-sm text-slate-500">{t("studentUi.recommendationsIntro")}</p></section>
      {query.data.length > 0 && (
        <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
          <label className="block text-sm font-medium text-slate-700">
            {t("studentUi.searchRecommendations")}
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("studentUi.recommendationsSearchPlaceholder")} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200" />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            {t("studentUi.filter")}
            <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200">
              <option value="all">{t("studentUi.allRecommendations")}</option>
              <option value="high_priority">{t("studentUi.highPriorityFilter")}</option>
              <option value="content">{t("studentUi.contentActivities")}</option>
              <option value="assessment">{t("studentUi.assessments")}</option>
            </select>
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2" aria-live="polite">{t("studentUi.showing")} {filteredRecommendations.length} {t("studentUi.of")} {query.data.length} {t("studentUi.recommendations")} · {t("studentUi.highestPriorityFirst")}.</p>
        </section>
      )}
      {query.data.length ? filteredRecommendations.length ? <div className="space-y-4">{filteredRecommendations.map((item) => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 sm:p-6"><div className="flex items-start gap-4"><span className="rounded-xl bg-slate-100 p-2 text-slate-600"><Compass size={20} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-slate-900">{label(item.recommendationType)}</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{t("studentUi.priority")} {item.priority}</span></div><p className="mt-2 text-sm text-slate-600">{reason(item.reason, t("studentUi.recommendationReasonFallback"))}</p><p className="mt-2 text-xs text-slate-400">{item.objectiveId ? t("studentUi.objective") + ": " + item.objectiveId : t("studentUi.personalizedLearningActivity")}</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={complete.isPending} onClick={() => complete.mutate(item.id)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50"><CheckCircle2 size={15} /> {t("studentUi.markReviewed")}</button><button type="button" disabled={dismiss.isPending} onClick={() => dismiss.mutate(item.id)} className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-200 disabled:opacity-50">{t("studentUi.dismiss")}</button>{item.contentItemId && item.assignmentId && <Link to={`/learning/assignments/${item.assignmentId}/content/${item.contentItemId}`} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800">{t("studentUi.openContent")}</Link>}{item.contentItemId && !item.assignmentId && <span className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{t("studentUi.contentNotInCurrentAssignment")}</span>}{item.assessmentId && (
  <Link
    to={item.assignmentId ? `/learning/assignments/${item.assignmentId}/assessments/${item.assessmentId}` : "#"}
    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
  >
    {t("studentUi.assessmentAvailable")}
  </Link>
)}</div></div></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><p className="font-medium text-slate-800">{t("studentUi.noRecommendationsMatch")}</p><p className="mt-1 text-sm text-slate-500">{t("studentUi.recommendationsTryDifferentFilters")}</p><button type="button" onClick={() => { setSearch(""); setFilter("all"); }} className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700">{t("studentUi.clearFilters")}</button></div> : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Compass className="mx-auto text-slate-400" size={28} /><p className="mt-3 font-medium text-slate-800">{t("studentUi.noRecommendationsYet")}</p><p className="mt-1 text-sm text-slate-500">{t("studentUi.recommendationsWillAppear")}</p><Link to="/learning/assignments" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-slate-700">{t("studentUi.viewAssignments")} <ArrowRight size={15} /></Link></div>}
    </div>
  );
}
function reason(value: Record<string, unknown>, fallback: string) {
  const candidate = value["reason"] ?? value["message"] ?? value["explanation"];
  return typeof candidate === "string" ? candidate : fallback;
}
function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20} /><div><p className="font-semibold">{t("studentUi.recommendationsLoadError")}</p><button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow-sm">{t("studentUi.tryAgain")}</button></div></div>;
}

