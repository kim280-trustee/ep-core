import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Clock3, Search, SlidersHorizontal } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningRuntimeService } from "@/features/learning-runtime";
import type { LearningAssignmentProgress } from "@/features/learning-assignments";
import { useTranslation } from "@/core/i18n/useTranslation";

function dateLabel(value: string | null, noDueDate: string) {
  if (!value) return noDueDate;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

type AssignmentFilter = "all" | "not_started" | "in_progress" | "completed" | "overdue";

const filterOptions: { value: AssignmentFilter; label: string }[] = [
  { value: "all", label: "studentAssignments.all" },
  { value: "not_started", label: "studentAssignments.notStarted" },
  { value: "in_progress", label: "studentAssignments.inProgress" },
  { value: "completed", label: "studentAssignments.completed" },
  { value: "overdue", label: "studentAssignments.overdue" },
];

export default function LearningAssignmentsPage() {
  const { t, language } = useTranslation();
  const tx = (en: string, th: string) => language === "th" ? th : en;
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<AssignmentFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [subjectFilter, setSubjectFilter] = useState(searchParams.get("subject") || "all");
  const studentUserId = user?.id ?? "";
  const query = useQuery({
    queryKey: ["learning", "student-overview", studentUserId],
    queryFn: () => learningRuntimeService.getStudentOverview(studentUserId),
    enabled: Boolean(studentUserId),
  });

  if (!user) return <div className="rounded-2xl border border-slate-200 bg-white p-6">{t("studentAssignments.signIn")}</div>;
  if (query.isPending) return <div className="space-y-4"><div className="h-10 w-72 animate-pulse rounded-xl bg-slate-200" /><div className="h-40 animate-pulse rounded-2xl bg-slate-200" /></div>;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;

  const { assignments, progress } = query.data;
  const progressByAssignment = new Map(progress.map((item) => [item.assignmentId, item]));
  const subjectNames = [...new Set(Object.values(query.data.assignmentSubjects))].sort((a, b) => a.localeCompare(b));
  const subjectScopedAssignments = assignments.filter((assignment) => subjectFilter === "all" || query.data.assignmentSubjects[assignment.id] === subjectFilter);
  const counts = {
    all: subjectScopedAssignments.length,
    not_started: subjectScopedAssignments.filter((item) => (progressByAssignment.get(item.id)?.status ?? "not_started") === "not_started").length,
    in_progress: subjectScopedAssignments.filter((item) => progressByAssignment.get(item.id)?.status === "in_progress").length,
    completed: subjectScopedAssignments.filter((item) => progressByAssignment.get(item.id)?.status === "completed").length,
    overdue: subjectScopedAssignments.filter((item) => progressByAssignment.get(item.id)?.status === "overdue").length,
  };
  const search = searchText.trim().toLocaleLowerCase();
  const filteredAssignments = subjectScopedAssignments.filter((assignment) => {
    const status = progressByAssignment.get(assignment.id)?.status ?? "not_started";
    const matchesFilter = filter === "all" || status === filter;
    const matchesSearch = !search || [assignment.title, assignment.code, assignment.description ?? "", query.data.assignmentSubjects[assignment.id] ?? ""]
      .some((value) => value.toLocaleLowerCase().includes(search));
    return matchesFilter && matchesSearch;
  }).sort((a, b) => {
    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
    return aDue - bDue || a.title.localeCompare(b.title);
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-slate-500">{t("studentAssignments.studentLearning")}</p><h1 className="mt-1 text-2xl font-bold text-slate-900">{tx("Assignments","งานที่ได้รับมอบหมาย")}</h1><p className="mt-2 text-sm text-slate-500">{t("studentAssignments.intro")}</p></div>
        <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{assignments.length} {assignments.length === 1 ? t("studentAssignments.assignment") : t("studentAssignments.assignments")}</span>
      </section>
      {assignments.length > 0 && (
        <section aria-label={t("studentAssignments.filter")} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative block flex-1">
              <span className="sr-only">{t("studentAssignments.search")}</span>
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={t("studentAssignments.searchPlaceholder")} className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200" />
            </label>
            <div className="flex items-center gap-2 text-sm text-slate-500"><SlidersHorizontal size={16} /> {filteredAssignments.length} of {assignments.length}</div>
          </div>
          {subjectNames.length > 1 && (
            <label className="block max-w-sm space-y-1.5">
              <span className="text-xs font-semibold text-slate-600">{tx("Subject","วิชา")}</span>
              <select value={subjectFilter} onChange={(event) => { const nextSubject = event.target.value; setSubjectFilter(nextSubject); setSearchParams((current) => { const next = new URLSearchParams(current); if (nextSubject === "all") next.delete("subject"); else next.set("subject", nextSubject); return next; }, { replace: true }); }} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200">
                <option value="all">{tx("All subjects","ทุกวิชา")}</option>
                {subjectNames.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("studentAssignments.status")}>
            {filterOptions.map((option) => (
              <button key={option.value} type="button" onClick={() => setFilter(option.value)} aria-pressed={filter === option.value} className={"rounded-full border px-3 py-2 text-xs font-semibold transition " + (filter === option.value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50")}>
                {t(option.label)} ({counts[option.value]})
              </button>
            ))}
          </div>
        </section>
      )}
      {filteredAssignments.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredAssignments.map((assignment) => (
            <AssignmentCard key={assignment.id} assignment={assignment} progress={progressByAssignment.get(assignment.id)} subjectName={query.data.assignmentSubjects[assignment.id]} />
          ))}
        </div>
      ) : assignments.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><p className="font-semibold text-slate-800">{t("studentAssignments.noMatch")}</p><p className="mt-1 text-sm text-slate-500">{t("studentAssignments.tryFilters")}</p><button type="button" onClick={() => { setFilter("all"); setSearchText(""); setSubjectFilter("all"); setSearchParams((current) => { const next = new URLSearchParams(current); next.delete("subject"); return next; }, { replace: true }); }} className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">{t("studentAssignments.clearFilters")}</button></div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{t("studentAssignments.nonePublished")}</div>
      )}
    </div>
  );
}

function AssignmentCard({ assignment, progress, subjectName }: { assignment: (Awaited<ReturnType<typeof learningRuntimeService.getStudentOverview>>)["assignments"][number]; progress?: LearningAssignmentProgress; subjectName?: string }) {
  const { t, language } = useTranslation();
  const tx = (en: string, th: string) => language === "th" ? th : en;
  const status = progress?.status ?? "not_started";
  const statusText = status === "in_progress" ? t("studentAssignments.inProgress") : status === "completed" ? t("studentAssignments.completed") : status === "overdue" ? t("studentAssignments.overdue") : t("studentAssignments.notStarted");
  const Icon = status === "completed" ? CheckCircle2 : Clock3;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="rounded-xl bg-slate-100 p-2 text-slate-600"><BookOpen size={20} /></span>
          <div className="min-w-0">
            <h2 className="font-semibold text-slate-900">{assignment.title}</h2>
            <p className="mt-1 text-xs font-medium text-slate-500">{t("studentAssignments.code")}{assignment.code}</p>
            {subjectName && <p className="mt-1 inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{subjectName}</p>}
            <p className="mt-1 text-sm text-slate-500">{assignment.description || t("studentAssignments.learningAssignment")}</p>
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"><Icon size={13} />{statusText}</span>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <span className="text-xs text-slate-500">{assignment.dueAt ? `${t("studentAssignments.due")}${dateLabel(assignment.dueAt, t("studentAssignments.noDueDate"))}` : t("studentAssignments.noDueDate")}</span>
        <Link to={`/learning/assignments/${assignment.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800">
          {status === "in_progress" ? t("studentAssignments.continue") : status === "completed" ? t("studentAssignments.review") : t("studentAssignments.open")} <ArrowRight size={15} />
        </Link>
      </div>
    </article>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t, language } = useTranslation();
  const tx = (en: string, th: string) => language === "th" ? th : en;
  return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20} className="mt-0.5 shrink-0" /><div><p className="font-semibold">{t("studentAssignments.loadError")}</p><button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow-sm">{t("studentAssignments.tryAgain")}</button></div></div>;
}

