import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, BarChart3, BookOpen, Target, Trophy, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningGradebookService } from "../services/learning-gradebook.service";
import { learningTeacherService } from "@/features/learning-teacher";
import { learningRewardsService } from "@/features/learning-rewards";
import { useTranslation } from "@/core/i18n/useTranslation";

export default function TeacherLearningAnalyticsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { classGroupId = "" } = useParams();
  const [termId, setTermId] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const classQuery = useQuery({
    queryKey: ["learning", "teacher-analytics-class", user?.id, classGroupId],
    queryFn: () => learningTeacherService.getClassOverview(user!.id, classGroupId),
    enabled: Boolean(user?.id && classGroupId),
  });

  const organizationId = classQuery.data?.classInfo.membership.organizationId ?? "";
  const subjects = classQuery.data?.classInfo.subjects ?? [];
  const selectedSubject = subjects.find((item) => item.id === subjectId) ?? subjects[0];

  const termsQuery = useQuery({
    queryKey: ["learning", "teacher-analytics-terms", organizationId],
    queryFn: () => learningGradebookService.listTerms(organizationId),
    enabled: Boolean(organizationId),
  });
  const selectedTerm = termsQuery.data?.find((item) => item.id === termId) ?? termsQuery.data?.[0];

  const entriesQuery = useQuery({
    queryKey: ["learning", "teacher-analytics-entries", selectedTerm?.id, selectedSubject?.id],
    queryFn: () => learningGradebookService.listEntries({
      termId: selectedTerm!.id,
      classSubjectId: selectedSubject!.id,
    }),
    enabled: Boolean(selectedTerm?.id && selectedSubject?.id),
  });
  const gradesQuery = useQuery({
    queryKey: ["learning", "teacher-analytics-grades", selectedTerm?.id, selectedSubject?.id],
    queryFn: () => learningGradebookService.listTermGrades({
      termId: selectedTerm!.id,
      classSubjectId: selectedSubject!.id,
    }),
    enabled: Boolean(selectedTerm?.id && selectedSubject?.id),
  });

  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const topicIds = useMemo(
    () => [...new Set(entries.map((entry) => entry.topicId).filter((id): id is string => Boolean(id)))],
    [entries],
  );
  const topicsQuery = useQuery({
    queryKey: ["learning", "teacher-analytics-topics", topicIds],
    queryFn: () => learningGradebookService.listTopics(topicIds),
    enabled: entriesQuery.isSuccess,
  });

  const students = useMemo(() => classQuery.data?.students ?? [], [classQuery.data?.students]);
  const leaderboardQuery = useQuery({
    queryKey: ["learning", "teacher-class-reward-standings", user?.id, classGroupId],
    queryFn: () => learningRewardsService.listClassLedger(classGroupId),
    enabled: Boolean(user?.id && classGroupId && classQuery.isSuccess),
  });
  const leaderboardRows = useMemo(() => {
    const totals = new Map<string, number>();
    const completed = new Map<string, number>();
    for (const entry of leaderboardQuery.data ?? []) {
      if (entry.eventType !== "assignment_completed" || entry.classGroupId !== classGroupId) continue;
      totals.set(entry.studentUserId, (totals.get(entry.studentUserId) ?? 0) + entry.xpDelta);
      completed.set(entry.studentUserId, (completed.get(entry.studentUserId) ?? 0) + 1);
    }
    return students
      .map((student) => ({
        studentUserId: student.membership.userId,
        name: student.name,
        xp: totals.get(student.membership.userId) ?? 0,
        completedAssignments: completed.get(student.membership.userId) ?? 0,
      }))
      .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  }, [classGroupId, leaderboardQuery.data, students]);
  const grades = gradesQuery.data ?? [];
  const includedEntries = useMemo(() => entries.filter((entry) => entry.includedInGrade && entry.status === "graded"), [entries]);
  const classAverage = includedEntries.length
    ? includedEntries.reduce((sum, entry) => sum + entry.percentage, 0) / includedEntries.length
    : null;
  const finalized = grades.filter((grade) => grade.status === "finalized");
  const finalizedAverage = finalized.length
    ? finalized.reduce((sum, grade) => sum + grade.score, 0) / finalized.length
    : null;
  const needsAttention = finalized.filter((grade) => grade.score < 50).length;
  const topicNameById = useMemo(() => new Map((topicsQuery.data ?? []).map((topic) => [topic.id, topic.name])), [topicsQuery.data]);
  const topicMetrics = useMemo(() => {
    const grouped = new Map<string, number[]>();
    for (const entry of includedEntries) {
      if (!entry.topicId) continue;
      const scores = grouped.get(entry.topicId) ?? [];
      scores.push(entry.percentage);
      grouped.set(entry.topicId, scores);
    }
    return [...grouped.entries()]
      .map(([topicId, scores]) => ({
        topicId,
        name: topicNameById.get(topicId) ?? t("teacherUi.topic"),
        average: scores.reduce((sum, score) => sum + score, 0) / scores.length,
        records: scores.length,
      }))
      .sort((a, b) => a.average - b.average);
  }, [includedEntries, topicNameById, t]);

  if (!user) return <div className="rounded-2xl border bg-white p-6">{t("teacherUi.analyticsSignIn")}</div>;
  if (classQuery.isPending || termsQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classQuery.isError || termsQuery.isError) {
    return <ErrorState message={t("teacherUi.analyticsClassLoadError")} />;
  }
  if (!selectedTerm || !selectedSubject || !subjects.length) {
    return <section className="space-y-3 rounded-2xl border bg-white p-6">
      <Link to={`/teacher/classes/${classGroupId}/gradebook`} className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> {t("teacherUi.backToGradebook")}</Link>
      <h1 className="text-xl font-bold">{t("teacherUi.analyticsSetupIncomplete")}</h1>
      <p className="text-sm text-slate-600">{!selectedTerm ? t("teacherUi.analyticsCreateTerm") : t("teacherUi.analyticsAssignSubject")}</p>
    </section>;
  }
  if (entriesQuery.isPending || gradesQuery.isPending || topicsQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (entriesQuery.isError || gradesQuery.isError || topicsQuery.isError) {
    return <ErrorState message={t("teacherUi.analyticsEvidenceLoadError")} />;
  }

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link to={`/teacher/classes/${classGroupId}/gradebook`} className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16} /> {t("teacherUi.backToGradebook")}</Link>
      <Link to={`/teacher/classes/${classGroupId}/gradebook/reports`} className="text-sm font-semibold text-slate-700">{t("teacherUi.openGradeReports")}</Link>
    </div>
    <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
      <p className="text-sm text-slate-300">{t("teacherUi.learningAnalytics")}</p>
      <h1 className="mt-1 text-2xl font-bold">{classQuery.data?.classInfo.classGroup.name}</h1>
      <p className="mt-2 text-sm text-slate-300">{t("teacherUi.analyticsIntro")}</p>
    </section>
    <section className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-slate-700">{t("teacherUi.academicTerm")}
        <select value={selectedTerm.id} onChange={(event) => setTermId(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
          {(termsQuery.data ?? []).map((term) => <option key={term.id} value={term.id}>{term.name} ({term.code})</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-slate-700">{t("teacherUi.subjectLabel")}
        <select value={selectedSubject.id} onChange={(event) => setSubjectId(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.subject.name}</option>)}
        </select>
      </label>
    </section>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={<Users size={18} />} label={t("teacherUi.studentsInClass")} value={String(students.length)} detail={t("teacherUi.currentClassRoster")} />
      <Metric icon={<BookOpen size={18} />} label={t("teacherUi.recordedGradeItems")} value={String(includedEntries.length)} detail={t("teacherUi.gradedIncludedCalculations")} />
      <Metric icon={<BarChart3 size={18} />} label={t("teacherUi.recordedItemAverage")} value={classAverage === null ? "—" : classAverage.toFixed(1) + "%"} detail={t("teacherUi.includedItemMean")} />
      <Metric icon={<Target size={18} />} label={t("teacherUi.finalizedBelow50")} value={String(needsAttention)} detail={finalized.length + " " + t("teacherUi.finalizedGrades")} />
    </section>
    <section className="rounded-2xl border bg-white p-5 sm:p-6" aria-labelledby="class-reward-standings-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="class-reward-standings-heading" className="flex items-center gap-2 text-lg font-semibold text-slate-900"><Trophy size={20} /> {t("teacherUi.classChallengeStandings")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("teacherUi.classChallengeHelp")}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{t("teacherUi.teacherView")}</span>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t("teacherUi.classChallengePrivacy")}</p>
      {leaderboardQuery.isPending ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100" />
      ) : leaderboardQuery.isError ? (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("teacherUi.classStandingsLoadError")}</p>
      ) : !(leaderboardQuery.data ?? []).length ? (
        <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("teacherUi.noClassXpYet")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-slate-500"><th className="px-3 py-3">{t("teacherUi.rank")}</th><th className="px-3 py-3">{t("teacherUi.student")}</th><th className="px-3 py-3 text-right">{t("teacherUi.completed")}</th><th className="px-3 py-3 text-right">{t("teacherUi.classXp")}</th></tr></thead>
            <tbody>{leaderboardRows.map((student, index) => <tr key={student.studentUserId} className="border-b last:border-0">
              <td className="px-3 py-3 font-semibold text-slate-500">#{index + 1}</td>
              <td className="px-3 py-3 font-medium text-slate-900">{student.name}</td>
              <td className="px-3 py-3 text-right text-slate-600">{student.completedAssignments}</td>
              <td className="px-3 py-3 text-right font-bold text-slate-900">{student.xp}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold text-slate-900">{t("teacherUi.subjectGradeCoverage")}</h2><p className="mt-1 text-sm text-slate-500">{t("teacherUi.finalizedGradesSeparate")}</p></div>
        <p className="text-sm font-semibold text-slate-700">{finalized.length}/{students.length} {t("teacherUi.finalized")}</p>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-900" style={{ width: `${students.length ? Math.min(100, finalized.length / students.length * 100) : 0}%` }} /></div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-slate-500"><span>{finalizedAverage === null ? t("teacherUi.noFinalizedTermGrades") : t("teacherUi.finalizedGradeAverage") + ": " + finalizedAverage.toFixed(1) + "%"}</span><span>{students.length - finalized.length} {t("teacherUi.studentsWithoutFinalizedGrade")}</span></div>
    </section>
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <div><h2 className="text-lg font-semibold text-slate-900">{t("teacherUi.topicPerformance")}</h2><p className="mt-1 text-sm text-slate-500">{t("teacherUi.topicAnalyticsHelp")}</p></div>
      {topicMetrics.length ? <div className="mt-5 space-y-4">{topicMetrics.map((topic) => <div key={topic.topicId}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium text-slate-800">{topic.name}</span><span className="text-slate-500">{topic.average.toFixed(1)}% · {topic.records} {t("teacherUi.records")}</span></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-900" style={{ width: `${Math.max(0, Math.min(100, topic.average))}%` }} /></div>
        {topic.average < 50 && <p className="mt-1 text-xs font-medium text-amber-700">{t("teacherUi.topicReviewMayBeNeeded")}</p>}
      </div>)}</div> : <div className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("teacherUi.noTopicAnalyticsYet")}</div>}
    </section>
  </div>;
}

function Metric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2 text-slate-500">{icon}<span className="text-sm font-medium">{label}</span></div><p className="mt-3 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;
}

function ErrorState({ message }: { message: string }) {
  return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20} /><p className="text-sm">{message}</p></div>;
}
