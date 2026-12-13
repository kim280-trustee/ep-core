import { useMemo, useState } from "react";
import { ArrowLeft, Download, {t("teacher{t("teacherGradeReport.grade")}Report.print")}er } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learning{t("teacherGradeReport.grade")}bookService } from "../services/learning-gradebook.service";
import { learningTeacherService } from "@/features/learning-teacher";

type ReportRow = {
  student: { membership: { id: string; userId: string }; name: string; email: string };
  grade: Awaited<ReturnType<typeof learning{t("teacherGradeReport.grade")}bookService.listTerm{t("teacherGradeReport.grade")}s>>[number] | undefined;
};

function csvCell(value: string | number) {
  let text = String(value);
  // Prevent spreadsheet formula execution from untrusted names/emails or imported text.
  if (/^[\t\n\r ]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export default function Teacher{t("teacherGradeReport.grade")}bookReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { classGroupId = "" } = useParams();
  const [selectedTermId, setSelectedTermId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [grade{t("teacherGradeReport.statusLabel")}Filter, set{t("teacherGradeReport.grade")}{t("teacherGradeReport.statusLabel")}Filter] = useState<"all" | "finalized" | "draft" | "ungraded">("all");
  const [sortOrder, setSortOrder] = useState<"rank" | "name" | "score-low" | "score-high">("rank");

  const classQ = useQuery({
    queryKey: ["learning", "gradebook-report-class", user?.id, classGroupId],
    queryFn: () => learningTeacherService.getClassOverview(user!.id, classGroupId),
    enabled: Boolean(user?.id && classGroupId),
  });

  const organizationId = classQ.data?.classInfo.membership.organizationId ?? "";
  const subjects = classQ.data?.classInfo.subjects ?? [];

  const termsQ = useQuery({
    queryKey: ["learning", "gradebook-report-terms", organizationId],
    queryFn: () => learning{t("teacherGradeReport.grade")}bookService.listTerms(organizationId),
    enabled: Boolean(organizationId),
  });

  // Default to the most recent available term and the first class subject,
  // while allowing teachers to explicitly select either value.
  const term = termsQ.data?.find((item) => item.id === selectedTermId) ?? termsQ.data?.[0];
  const subject = subjects.find((item) => item.id === selectedSubjectId) ?? subjects[0];

  const gradesQ = useQuery({
    queryKey: ["learning", "gradebook-report-grades", classGroupId, term?.id, subject?.id],
    queryFn: () =>
      learning{t("teacherGradeReport.grade")}bookService.listTerm{t("teacherGradeReport.grade")}s({
        termId: term!.id,
        classSubjectId: subject!.id,
      }),
    enabled: Boolean(term?.id && subject?.id),
  });

  const students = useMemo(() => classQ.data?.students ?? [], [classQ.data?.students]);
  const grades = useMemo(() => gradesQ.data ?? [], [gradesQ.data]);

  const rows = useMemo<ReportRow[]>(
    () =>
      students
        .map((student) => ({
          student,
          grade: grades.find((grade) => grade.studentUserId === student.membership.userId),
        }))
        .sort((a, b) => {
          const aFinal = a.grade?.status === "finalized";
          const bFinal = b.grade?.status === "finalized";
          if (aFinal !== bFinal) return aFinal ? -1 : 1;
          return (b.grade?.score ?? -1) - (a.grade?.score ?? -1);
        }),
    [students, grades],
  );

  const normalizedStudentSearch = studentSearch.trim().toLocaleLowerCase();
  const visibleRows = [...rows].filter((row) => {
    const matchesSearch = !normalizedStudentSearch || row.student.name.toLocaleLowerCase().includes(normalizedStudentSearch) || row.student.email.toLocaleLowerCase().includes(normalizedStudentSearch);
    const status = row.grade?.status ?? "ungraded";
    return matchesSearch && (grade{t("teacherGradeReport.statusLabel")}Filter === "all" || status === grade{t("teacherGradeReport.statusLabel")}Filter);
  }).sort((a, b) => {
    if (sortOrder === "name") return a.student.name.localeCompare(b.student.name);
    if (sortOrder === "score-low") return (a.grade?.score ?? -1) - (b.grade?.score ?? -1);
    if (sortOrder === "score-high") return (b.grade?.score ?? -1) - (a.grade?.score ?? -1);
    const aFinal = a.grade?.status === "finalized"; const bFinal = b.grade?.status === "finalized";
    if (aFinal !== bFinal) return aFinal ? -1 : 1;
    return (b.grade?.score ?? -1) - (a.grade?.score ?? -1);
  });

  const visible{t("teacherGradeReport.grade")}s = rows.flatMap((row) => (row.grade ? [row.grade] : []));
  const finalized{t("teacherGradeReport.grade")}s = visible{t("teacherGradeReport.grade")}s.filter((grade) => grade.status === "finalized");
  const rankedRows = rows
    .filter((row) => row.grade?.status === "finalized")
    .sort((a, b) => (b.grade?.score ?? -1) - (a.grade?.score ?? -1));
  const rankByStudentId = new Map(rankedRows.map((row, index) => [row.student.membership.userId, index + 1]));

  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = row.grade?.letter{t("teacherGradeReport.grade")} ?? "{t("teacher{t("teacherGradeReport.grade")}Report.ungraded")}";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const distribution = [...counts.entries()];

  const finalizedAverage = finalized{t("teacherGradeReport.grade")}s.length
    ? finalized{t("teacherGradeReport.grade")}s.reduce((sum, grade) => sum + grade.score, 0) / finalized{t("teacherGradeReport.grade")}s.length
    : null;

  function exportCsv() {
    const csvRows = [
      ["rank", "student", "email", "percentage", "grade", "status"],
      ...visibleRows.map((row) => [
        row.grade?.status === "finalized"
          ? rankByStudentId.get(row.student.membership.userId) ?? ""
          : "",
        row.student.name,
        row.student.email,
        row.grade?.score.toFixed(2) ?? "",
        row.grade?.letter{t("teacherGradeReport.grade")} ?? "",
        row.grade?.status ?? "ungraded",
      ]),
    ];
    const csv = "\uFEFF" + csvRows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `gradebook-${term?.code ?? "term"}-${subject?.subject.code ?? "subject"}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!user) {
    return <div className="p-6">{t("teacher{t("teacherGradeReport.grade")}Report.signIn")}</div>;
  }

  if (classQ.isPending || termsQ.isPending) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  }

  if (classQ.isError || termsQ.isError) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
        <h1 className="font-semibold">{t("teacher{t("teacherGradeReport.grade")}Report.loadError")}</h1>
        <p className="mt-1 text-sm">{t("teacher{t("teacherGradeReport.grade")}Report.loadHelp")}</p>
      </section>
    );
  }

  if (!term || !subjects.length) {
    return (
      <section className="space-y-3 rounded-2xl border bg-white p-6">
        <Link to={`/teacher/classes/${classGroupId}/gradebook`} className="inline-flex items-center gap-2 text-sm text-slate-600">
          <ArrowLeft size={16} /> {t("teacher{t("teacherGradeReport.grade")}Report.back")}
        </Link>
        <h1 className="text-xl font-bold">{t("teacher{t("teacherGradeReport.grade")}Report.setup")}</h1>
        <p className="text-sm text-slate-600">
          {!term ? "{t("teacher{t("teacherGradeReport.grade")}Report.createTerm")}" : "{t("teacher{t("teacherGradeReport.grade")}Report.assignSubject")}"}
        </p>
      </section>
    );
  }

  if (gradesQ.isPending) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  }

  if (gradesQ.isError) {
    return (
      <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
        <h1 className="font-semibold">{t("teacher{t("teacherGradeReport.grade")}Report.gradesError")}</h1>
        <p className="mt-1 text-sm">{t("teacher{t("teacherGradeReport.grade")}Report.gradesHelp")}</p>
      </section>
    );
  }

  return (
    <div className="space-y-6 print:space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={`/teacher/classes/${classGroupId}/gradebook`}
          className="inline-flex items-center gap-2 text-sm text-slate-500"
        >
          <ArrowLeft size={16} /> {t("teacher{t("teacherGradeReport.grade")}Report.back")}
        </Link>
        <div className="flex gap-2"><Link to={`/teacher/classes/${classGroupId}/analytics`} className="rounded-xl border px-3 py-2 text-sm font-semibold">{t("teacher{t("teacherGradeReport.grade")}Report.analytics")}</Link>
          <button type="button" onClick={() => window.print()} className="rounded-xl border px-3 py-2 text-sm font-semibold">
            <{t("teacher{t("teacherGradeReport.grade")}Report.print")}er size={15} className="mr-1 inline" /> {t("teacher{t("teacherGradeReport.grade")}Report.print")}
          </button>
          <button type="button" onClick={exportCsv} disabled={!students.length} className="rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50">
            <Download size={15} className="mr-1 inline" /> {t("teacher{t("teacherGradeReport.grade")}Report.export")}
          </button>
        </div>
      </div>

      <section className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2 print:hidden">
        <label className="text-sm font-medium text-slate-700">
          {t("teacher{t("teacherGradeReport.grade")}Report.term")}
          <select
            value={term.id}
            onChange={(event) => setSelectedTermId(event.target.value)}
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
          >
            {(termsQ.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>{item.name} ({item.code})</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Subject
          <select
            value={subject.id}
            onChange={(event) => setSelectedSubjectId(event.target.value)}
            className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
          >
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>{item.subject.name}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-3 print:hidden">
        <label className="text-sm font-medium text-slate-700">
          {t("teacher{t("teacherGradeReport.grade")}Report.search")}
          <input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Name or email" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t("teacher{t("teacherGradeReport.grade")}Report.status")}
          <select value={grade{t("teacherGradeReport.statusLabel")}Filter} onChange={(event) => set{t("teacherGradeReport.grade")}{t("teacherGradeReport.statusLabel")}Filter(event.target.value as typeof grade{t("teacherGradeReport.statusLabel")}Filter)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="all">{t("teacher{t("teacherGradeReport.grade")}Report.allStudents")}</option><option value="finalized">{t("teacher{t("teacherGradeReport.grade")}Report.finalized")}</option><option value="draft">{t("teacher{t("teacherGradeReport.grade")}Report.draft")}</option><option value="ungraded">{t("teacher{t("teacherGradeReport.grade")}Report.ungraded")}</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t("teacher{t("teacherGradeReport.grade")}Report.sort")}
          <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="rank">{t("teacher{t("teacherGradeReport.grade")}Report.rank")}</option><option value="name">{t("teacher{t("teacherGradeReport.grade")}Report.name")}</option><option value="score-low">{t("teacher{t("teacherGradeReport.grade")}Report.low")}</option><option value="score-high">{t("teacher{t("teacherGradeReport.grade")}Report.high")}</option>
          </select>
        </label>
        {(studentSearch || grade{t("teacherGradeReport.statusLabel")}Filter !== "all" || sortOrder !== "rank") && <button type="button" onClick={() => { setStudentSearch(""); set{t("teacherGradeReport.grade")}{t("teacherGradeReport.statusLabel")}Filter("all"); setSortOrder("rank"); }} className="justify-self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold sm:col-span-3">{t("teacher{t("teacherGradeReport.grade")}Report.clear")}</button>}
        <p className="text-xs text-slate-500 sm:col-span-3" aria-live="polite">Showing {visibleRows.length} of {rows.length} students.</p>
      </section>

      <section className="rounded-2xl bg-slate-900 p-6 text-white print:bg-white print:p-0 print:text-black">
        <p className="text-sm text-slate-300 print:text-slate-500">{t("teacher{t("teacherGradeReport.grade")}Report.report")}</p>
        <h1 className="mt-1 text-2xl font-bold">{classQ.data?.classInfo.classGroup.name}</h1>
        <p className="mt-2 text-sm text-slate-300 print:text-slate-600">
          {subject.subject.name} · {term.name}
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-4">
        <Metric label="Students" value={String(students.length)} />
        <Metric label="With grades" value={String(visible{t("teacherGradeReport.grade")}s.length)} />
        <Metric label="{t("teacher{t("teacherGradeReport.grade")}Report.finalized")} average" value={finalizedAverage === null ? "—" : `${finalizedAverage.toFixed(2)}%`} />
        <Metric label="{t("teacher{t("teacherGradeReport.grade")}Report.finalized")}" value={String(finalized{t("teacherGradeReport.grade")}s.length)} />
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-semibold">{t("teacher{t("teacherGradeReport.grade")}Report.distribution")}</h2>
        <div className="mt-4 grid gap-2 md:grid-cols-4">
          {distribution.map(([grade, count]) => (
            <div key={grade} className="rounded-xl bg-slate-50 p-3">
              <b>{grade}</b>
              <p className="text-sm text-slate-500">{count} student{count === 1 ? "" : "s"}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border bg-white">
        <div className="border-b p-5">
          <h2 className="font-semibold">{t("teacher{t("teacherGradeReport.grade")}Report.classResults")}</h2>
          <p className="mt-1 text-sm text-slate-500">
            Only finalized grades are ranked. {t("teacher{t("teacherGradeReport.grade")}Report.draft")} grades remain visible to authorized teachers but are not included in the finalized average or ranking.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">{t("teacherGradeReport.rank")}</th>
                <th className="px-5 py-3">{t("teacherGradeReport.student")}</th>
                <th className="px-5 py-3">{t("teacher{t("teacherGradeReport.grade")}Report.email")}</th>
                <th className="px-5 py-3">{t("teacher{t("teacherGradeReport.grade")}Report.percentage")}</th>
                <th className="px-5 py-3">{t("teacherGradeReport.grade")}</th>
                <th className="px-5 py-3">{t("teacherGradeReport.statusLabel")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleRows.map((row) => (
                <tr key={row.student.membership.id}>
                  <td className="px-5 py-3">
                    {row.grade?.status === "finalized" ? rankByStudentId.get(row.student.membership.userId) : "—"}
                  </td>
                  <td className="px-5 py-3 font-semibold">{row.student.name}</td>
                  <td className="px-5 py-3 text-slate-500">{row.student.email}</td>
                  <td className="px-5 py-3">{row.grade ? `${row.grade.score.toFixed(2)}%` : "—"}</td>
                  <td className="px-5 py-3">{row.grade?.letter{t("teacherGradeReport.grade")} ?? "—"}</td>
                  <td className="px-5 py-3">{row.grade?.status ?? "ungraded"}</td>
                </tr>
              ))}
              {!visibleRows.length && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">{t("teacherGradeReport.noMatches")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-slate-400 print:hidden">
        {t("teacherGradeReport.scopeHelp")}
      </p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
