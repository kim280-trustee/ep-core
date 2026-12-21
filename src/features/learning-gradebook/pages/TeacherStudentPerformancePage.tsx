import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Lock } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningTeacherService } from "@/features/learning-teacher";
import { learningGradebookService } from "../services/learning-gradebook.service";
import { useTranslation } from "@/core/i18n/useTranslation";

export default function TeacherStudentPerformancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { classGroupId = "", studentUserId = "" } = useParams();
  const classQuery = useQuery({
    queryKey: ["learning", "teacher-performance-class", user?.id, classGroupId],
    queryFn: () => learningTeacherService.getClassOverview(user!.id, classGroupId),
    enabled: Boolean(user?.id && classGroupId),
  });
  const organizationId = classQuery.data?.classInfo.membership.organizationId ?? "";
  const subjects = useMemo(() => classQuery.data?.classInfo.subjects ?? [], [classQuery.data?.classInfo.subjects]);
  const student = classQuery.data?.students.find((item) => item.membership.userId === studentUserId);
  const termsQuery = useQuery({
    queryKey: ["learning", "performance-terms", organizationId],
    queryFn: () => learningGradebookService.listTerms(organizationId),
    enabled: Boolean(organizationId),
  });
  const [selectedTermId, setSelectedTermId] = useState("");
  const termId = selectedTermId || termsQuery.data?.[0]?.id || "";
  const categoriesQuery = useQuery({
    queryKey: ["learning", "performance-categories", organizationId],
    queryFn: () => learningGradebookService.listCategories(organizationId),
    enabled: Boolean(organizationId),
  });
  const categoryMap = useMemo(() => new Map((categoriesQuery.data ?? []).map((category) => [category.id, category.name])), [categoriesQuery.data]);
  const entryQueries = useQueries({
    queries: subjects.map((subject) => ({
      queryKey: ["learning", "student-performance-entries", termId, subject.id, studentUserId],
      queryFn: () => learningGradebookService.listEntries({ termId, classSubjectId: subject.id, studentUserId }),
      enabled: Boolean(termId && subject.id && studentUserId),
    })),
  });
  const gradeQueries = useQueries({
    queries: subjects.map((subject) => ({
      queryKey: ["learning", "student-performance-grades", termId, subject.id, studentUserId],
      queryFn: () => learningGradebookService.listTermGrades({ termId, classSubjectId: subject.id, studentUserId }),
      enabled: Boolean(termId && subject.id && studentUserId),
    })),
  });
  const entries = entryQueries.flatMap((query) => query.data ?? []);
  const grades = gradeQueries.flatMap((query) => query.data ?? []);
  const topicIds = useMemo(() => [...new Set(entries.filter((entry) => entry.includedInGrade && entry.topicId).map((entry) => entry.topicId as string))], [entries]);
  const topicsQuery = useQuery({
    queryKey: ["learning", "student-performance-topics", topicIds.join(",")],
    queryFn: () => learningGradebookService.listTopics(topicIds),
    enabled: topicIds.length > 0,
  });
  const topicMap = useMemo(() => new Map((topicsQuery.data ?? []).map((topic) => [topic.id, topic])), [topicsQuery.data]);
  const subjectMap = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject.subject.name])), [subjects]);
  const subjectRows = subjects.map((subject, index) => ({
    id: subject.id,
    name: subject.subject.name,
    grade: gradeQueries[index]?.data?.[0],
  }));
  const topicRows = useMemo(() => {
    const groups = new Map<string, { score: number; max: number; count: number }>();
    for (const entry of entries) {
      if (!entry.includedInGrade || !entry.topicId) continue;
      const current = groups.get(entry.topicId) ?? { score: 0, max: 0, count: 0 };
      current.score += entry.score;
      current.max += entry.maxScore;
      current.count += 1;
      groups.set(entry.topicId, current);
    }
    return [...groups.entries()].map(([id, value]) => ({ id, ...value, percentage: value.max > 0 ? value.score / value.max * 100 : 0 })).sort((a, b) => a.percentage - b.percentage);
  }, [entries]);
  const categoryRows = useMemo(() => {
    const groups = new Map<string, { name: string; score: number; max: number; count: number }>();
    for (const entry of entries) {
      if (!entry.includedInGrade) continue;
      const key = entry.categoryId ?? "uncategorized";
      const current = groups.get(key) ?? { name: entry.categoryId ? (categoryMap.get(entry.categoryId) ?? t("teacherUi.category"))  : t("teacherUi.other"), score: 0, max: 0, count: 0 };
      current.score += entry.score;
      current.max += entry.maxScore;
      current.count += 1;
      groups.set(key, current);
    }
    return [...groups.values()].map((value) => ({ ...value, percentage: value.max > 0 ? value.score / value.max * 100 : 0 }));
  }, [entries, categoryMap, t]);

  function exportPerformanceCsv() {
    const rows: string[][] = [
      [t("teacherUi.student"), t("teacherUi.email"), t("teacherUi.term"), t("teacherUi.subjectLabel"), t("teacherUi.recordTitle"), t("teacherUi.category"), t("teacherUi.status"), t("teacherUi.score"), t("teacherUi.maximumScore"), t("teacherUi.percentage"), t("teacherUi.includedInGrade"), t("teacherUi.late"), t("teacherUi.comment")],
    ];
    for (const entry of entries) {
      rows.push([student?.name ?? "", student?.email ?? "", termId, subjectMap.get(entry.classSubjectId) ?? "", entry.title, entry.categoryId ? (categoryMap.get(entry.categoryId) ?? t("teacherUi.category"))  : t("teacherUi.other"), t("teacherUi.gradebookStatus_" + entry.status), String(entry.score), String(entry.maxScore), entry.percentage.toFixed(2), String(entry.includedInGrade), String(entry.late), entry.comment ?? ""]);
    }
    for (const grade of grades) {
      rows.push([student?.name ?? "", student?.email ?? "", termId, subjectMap.get(grade.classSubjectId) ?? "", t("teacherUi.termGradeExport"), "", grade.status === "finalized" ? t("teacherUi.finalized") : t("teacherUi.draft"), grade.score.toFixed(2), "100", grade.score.toFixed(2), "", "", grade.letterGrade ?? ""]);
    }
    const csvCell = (value: string) => {
      let safe = value;
      const firstNonWhitespace = safe.trimStart()[0];
      if (firstNonWhitespace && "=+-@".includes(firstNonWhitespace)) safe = "'" + safe;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    const csv = "\\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\\r\\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "student-performance-" + (student?.membership.userId ?? "student") + "-" + (termId || "term") + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!user) return <State text={t("teacherUi.studentPerformanceSignIn")} />;
  if (classQuery.isPending || termsQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classQuery.isError || termsQuery.isError || !student) return <State text={t("teacherUi.studentPerformanceLoadError")} />;

  const allLoading = entryQueries.some((query) => query.isPending) || gradeQueries.some((query) => query.isPending) || categoriesQuery.isPending || topicsQuery.isPending;
  const queryFailed = categoriesQuery.isError || topicsQuery.isError || entryQueries.some((query) => query.isError) || gradeQueries.some((query) => query.isError);
  if (queryFailed) return <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"><p className="font-semibold">{t("teacherUi.studentPerformanceLoadError")}</p><button type="button" onClick={() => { void categoriesQuery.refetch(); void topicsQuery.refetch(); void Promise.all(entryQueries.map((query) => query.refetch())); void Promise.all(gradeQueries.map((query) => query.refetch())); }} className="mt-3 rounded-lg bg-white px-3 py-2 font-semibold">{t("teacherUi.tryAgain")}</button></section>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={"/teacher/classes/" + classGroupId + "/gradebook"} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft size={16} />{t("teacherUi.backToGradebook")}</Link>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={exportPerformanceCsv} disabled={allLoading || (!entries.length && !grades.length)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"><Download size={15}/>{t("teacherUi.exportCsv")}</button><Link to="/teacher" className="text-sm font-medium text-slate-700 hover:text-slate-950">{t("teacherUi.teacherDashboard")}</Link></div>
      </div>
      <section className="rounded-2xl bg-slate-900 p-6 text-white">
        <p className="text-sm text-slate-300">{t("teacherUi.studentPerformance")}</p>
        <h1 className="mt-1 text-2xl font-bold">{student.name}</h1>
        <p className="mt-1 text-sm text-slate-300">{student.email}</p>
        <p className="mt-3 text-sm text-slate-300">{classQuery.data?.classInfo.classGroup.name}</p>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="text-sm font-medium text-slate-700">{t("teacherUi.academicTerm")}
          <select value={termId} onChange={(event) => setSelectedTermId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal text-slate-900">
            {(termsQuery.data ?? []).map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.subjectPerformance")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.subjectPerformanceHelp")}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">{t("teacherUi.subjectLabel")}</th><th className="px-4 py-3">{t("teacherUi.percentage")}</th><th className="px-4 py-3">{t("teacherUi.grade")}</th><th className="px-4 py-3">{t("teacherUi.status")}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {subjectRows.map((row) => <tr key={row.id}><td className="px-4 py-3 font-medium">{row.name}</td><td className="px-4 py-3">{row.grade ? row.grade.score.toFixed(2) + "%" : t("teacherUi.notCalculated")}</td><td className="px-4 py-3">{row.grade?.letterGrade ?? "—"}</td><td className="px-4 py-3">{row.grade?.status === "finalized" ? t("teacherUi.finalized") : row.grade?.status === "draft" ? t("teacherUi.draft") : "—"}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.topicPerformance")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.topicPerformanceHelp")}</p>
        {allLoading ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100" /> : topicRows.length ? (
          <div className="mt-4 space-y-3">{topicRows.map((row) => <div key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-medium text-slate-900">{topicMap.get(row.id)?.name ?? t("teacherUi.topic")}</p><p className="text-xs text-slate-500">{row.count} {row.count === 1 ? t("teacherUi.recordSingular") : t("teacherUi.recordsPlural")}</p></div><p className="font-semibold">{row.percentage.toFixed(1)}%</p></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-slate-900" style={{ width: Math.min(100, Math.max(0, row.percentage)) + "%" }} /></div></div>)}</div>
        ) : <p className="mt-4 text-sm text-slate-500">{t("teacherUi.noTopicScores")}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.categoryPerformance")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.categoryPerformanceHelp")}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">{t("teacherUi.category")}</th><th className="px-4 py-3">{t("teacherUi.records")}</th><th className="px-4 py-3">{t("teacherUi.score")}</th><th className="px-4 py-3">{t("teacherUi.percentage")}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {categoryRows.map((row) => <tr key={row.name}><td className="px-4 py-3 font-medium">{row.name}</td><td className="px-4 py-3">{row.count}</td><td className="px-4 py-3">{row.score}/{row.max}</td><td className="px-4 py-3">{row.percentage.toFixed(1)}%</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">{t("teacherUi.assessmentCategoryBreakdown")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.includedRecordsOnly")}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">{t("teacherUi.assessmentRecord")}</th><th className="px-4 py-3">{t("teacherUi.category")}</th><th className="px-4 py-3">{t("teacherUi.score")}</th><th className="px-4 py-3">{t("teacherUi.percentage")}</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {entries.filter((entry) => entry.includedInGrade).map((entry) => <tr key={entry.id}><td className="px-4 py-3 font-medium">{entry.title}</td><td className="px-4 py-3">{entry.categoryId ? (categoryMap.get(entry.categoryId) ?? t("teacherUi.category"))  : t("teacherUi.other")}</td><td className="px-4 py-3">{entry.score}/{entry.maxScore}</td><td className="px-4 py-3">{entry.percentage.toFixed(1)}%</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2"><Lock size={17} /><h2 className="font-semibold text-slate-900">{t("teacherUi.historicalTermGrades")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("teacherUi.historicalGradesHelp")}</p>
        <div className="mt-4 space-y-2">{grades.length ? grades.map((grade) => <div key={grade.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"><div><p className="font-medium">{subjectMap.get(grade.classSubjectId) ?? t("teacherUi.subjectLabel")}</p><p className="text-xs text-slate-500">{grade.finalizedAt ? t("teacherUi.finalized") + " " + new Date(grade.finalizedAt).toLocaleString() : t("teacherUi.draft")}</p></div><p className="font-semibold">{grade.score.toFixed(2)}% · {grade.status === "finalized" ? t("teacherUi.finalized") : t("teacherUi.draft")}</p></div>) : <p className="text-sm text-slate-500">{t("teacherUi.noTermGradeSnapshots")}</p>}</div>
      </section>
    </div>
  );
}

function State({ text }: { text: string }) { return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">{text}</div>; }
