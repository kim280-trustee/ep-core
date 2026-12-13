import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Calculator, Download, Filter, Lock, RefreshCw, Save, Settings, Trash2, Unlock, UserRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningGradebookService } from "../services/learning-gradebook.service";
import { GradebookBulkImportPanel } from "../components/GradebookBulkImportPanel";
import { learningTeacherService } from "@/features/learning-teacher";
import type { LearningGradebookEntry, LearningGradebookEntryStatus, LearningTermGrade } from "../types/learning-gradebook.types";

const statuses: LearningGradebookEntryStatus[]=["graded","missing","absent","excused","pending"];

export default function TeacherGradebookPage() {
  const { t } = useTranslation();
  const { user }=useAuth(); const { classGroupId="" }=useParams(); const qc=useQueryClient();
  const [subjectId,setSubjectId]=useState(""); const [termId,setTermId]=useState(""); const [studentId,setStudentId]=useState("");
  const [title,setTitle]=useState(""); const [score,setScore]=useState(""); const [maxScore,setMaxScore]=useState("100"); const [categoryId,setCategoryId]=useState("");
  const [search,setSearch]=useState(""); const [statusFilter,setStatusFilter]=useState("all"); const [categoryFilter,setCategoryFilter]=useState("all");
  const [editing,setEditing]=useState<LearningGradebookEntry|null>(null);

  const classQuery=useQuery({queryKey:["learning","teacher-gradebook-class",user?.id,classGroupId],queryFn:()=>learningTeacherService.getClassOverview(user!.id,classGroupId),enabled:Boolean(user?.id&&classGroupId)});
  const organizationId=classQuery.data?.classInfo.membership.organizationId??""; const subjects=classQuery.data?.classInfo.subjects??[]; const selectedSubjectId=subjects.some((subject)=>subject.id===subjectId)?subjectId:subjects[0]?.id||"";
  const termsQuery=useQuery({queryKey:["learning","gradebook-terms",organizationId],queryFn:()=>learningGradebookService.listTerms(organizationId),enabled:Boolean(organizationId)});
  const selectedTermId=termsQuery.data?.some((term)=>term.id===termId)?termId:termsQuery.data?.[0]?.id||"";
  const entriesQuery=useQuery({queryKey:["learning","teacher-gradebook-entries",selectedTermId,selectedSubjectId],queryFn:()=>learningGradebookService.listEntries({termId:selectedTermId,classSubjectId:selectedSubjectId}),enabled:Boolean(selectedTermId&&selectedSubjectId)});
  const categoriesQuery=useQuery({queryKey:["learning","gradebook-categories",organizationId],queryFn:()=>learningGradebookService.listCategories(organizationId),enabled:Boolean(organizationId)});
  const termGradesQuery=useQuery({queryKey:["learning","teacher-term-grades",selectedTermId,selectedSubjectId],queryFn:()=>learningGradebookService.listTermGrades({termId:selectedTermId,classSubjectId:selectedSubjectId}),enabled:Boolean(selectedTermId&&selectedSubjectId)});
  const students = useMemo(() => classQuery.data?.students ?? [], [classQuery.data?.students]); const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]); const termGrades = useMemo(() => termGradesQuery.data ?? [], [termGradesQuery.data]);

  const assessmentColumns=useMemo(()=>{const m=new Map<string,{id:string;title:string}>();for(const e of entries)if(e.recordType==="assessment"&&e.assessmentId&&!m.has(e.assessmentId))m.set(e.assessmentId,{id:e.assessmentId,title:e.title});return[...m.values()]},[entries]);
  const entryByStudent=useMemo(()=>{const m=new Map<string,LearningGradebookEntry[]>();for(const e of entries){const a=m.get(e.studentUserId)??[];a.push(e);m.set(e.studentUserId,a)}return m},[entries]);
  const gradeByStudent=useMemo(()=>new Map(termGrades.map(g=>[g.studentUserId,g])),[termGrades]); const selectedCategoryFilter=categoriesQuery.data?.some((category)=>category.id===categoryFilter)?categoryFilter:"all";
  const auditQuery=useQuery({queryKey:["learning","gradebook-audit",selectedTermId,selectedSubjectId],queryFn:()=>learningGradebookService.listAudit({termId:selectedTermId,classSubjectId:selectedSubjectId}),enabled:Boolean(selectedTermId&&selectedSubjectId)});
  const filteredStudents=students.filter(s=>{const okName=!search||s.name.toLowerCase().includes(search.toLowerCase())||s.email.toLowerCase().includes(search.toLowerCase());if(!okName)return false;const es=entryByStudent.get(s.membership.userId)??[];return statusFilter==="all"||es.some(e=>e.status===statusFilter)||(statusFilter==="ungraded"&&!gradeByStudent.has(s.membership.userId))});
  const included=entries.filter(e=>e.includedInGrade&&e.status==="graded"); const classAvg=included.length?included.reduce((a,e)=>a+e.percentage,0)/included.length:0;
  const pass=included.filter(e=>e.percentage>=50).length; const low=included.filter(e=>e.percentage<50).length;
  const refresh=()=>{void entriesQuery.refetch();void termGradesQuery.refetch();void categoriesQuery.refetch()};

  const addScore=useMutation({mutationFn:()=>{if(!score.trim()||!maxScore.trim())throw new Error("Enter both score and maximum score.");const s=Number(score),m=Number(maxScore);if(!students.some((student)=>student.membership.userId===studentId))throw new Error("Select a student in this class.");if(categoryId&&!categoriesQuery.data?.some((category)=>category.id===categoryId))throw new Error("Select a grade category from this school.");if(!title.trim())throw new Error("Score title is required.");if(!Number.isFinite(s)||!Number.isFinite(m))throw new Error("Enter valid score values.");if(m<=0)throw new Error("Maximum score must be greater than zero.");if(s<0||s>m)throw new Error("Score must be between zero and the maximum score.");return learningGradebookService.createManualEntry({termId:selectedTermId,classSubjectId:selectedSubjectId,studentUserId:studentId,title:title.trim(),score:s,maxScore:m,categoryId:categoryId||null})},onSuccess:()=>{setTitle("");setScore("");setStudentId("");void qc.invalidateQueries({queryKey:["learning","teacher-gradebook-entries"]});void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})}});
  const update=useMutation({mutationFn:(v:{entry:LearningGradebookEntry;status:string;comment:string;late:boolean;reason:string})=>learningGradebookService.updateManualEntry({entryId:v.entry.id,title:v.entry.title,score:v.entry.score,maxScore:v.entry.maxScore,categoryId:v.entry.categoryId,status:v.status,comment:v.comment,late:v.late,reason:v.reason}),onSuccess:()=>{setEditing(null);void qc.invalidateQueries({queryKey:["learning","teacher-gradebook-entries"]});void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})}});
  const remove=useMutation({mutationFn:(v:{id:string;reason:string})=>learningGradebookService.deleteManualEntry(v.id,v.reason),onSuccess:()=>{void qc.invalidateQueries({queryKey:["learning","teacher-gradebook-entries"]});void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})}}); const toggleIncluded=useMutation({mutationFn:(v:{id:string;included:boolean;reason:string})=>learningGradebookService.setEntryIncludedInGrade(v.id,v.included,v.reason),onSuccess:()=>{void qc.invalidateQueries({queryKey:["learning","teacher-gradebook-entries"]});void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]});void qc.invalidateQueries({queryKey:["learning","gradebook-audit"]})}});
  const calculate=useMutation({mutationFn:(id:string)=>learningGradebookService.calculateTermGrade({termId:selectedTermId,classSubjectId:selectedSubjectId,studentUserId:id}),onSuccess:()=>void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})});
  const finalize=useMutation({mutationFn:(id:string)=>learningGradebookService.finalizeTermGrade({termId:selectedTermId,classSubjectId:selectedSubjectId,studentUserId:id}),onSuccess:()=>{void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]});void qc.invalidateQueries({queryKey:["learning","gradebook-audit"]})}});
  const override=useMutation({mutationFn:(v:{id:string;score:number;grade:string;reason:string})=>learningGradebookService.overrideTermGrade({termId:selectedTermId,classSubjectId:selectedSubjectId,studentUserId:v.id,score:v.score,grade:v.grade,reason:v.reason}),onSuccess:()=>void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})});
  const reopen=useMutation({mutationFn:(id:string)=>{const reason=window.prompt("Reason for reopening this finalized grade?");if(!reason?.trim())throw new Error("A reason is required.");return learningGradebookService.reopenTermGrade({termId:selectedTermId,classSubjectId:selectedSubjectId,studentUserId:id,reason})},onSuccess:()=>void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})});

  const actionError=[addScore,update,remove,calculate,finalize,override,reopen].find(m=>m.isError)?.error as Error|undefined;

  function exportCsv() {
    const rows = [
      ["student_id","student_name","email","title","category","status","score","max_score","percentage","included","late","comment"],
      ...entries.map((e) => {
        const s = students.find((x) => x.membership.userId === e.studentUserId);
        const category = categoriesQuery.data?.find((x) => x.id === e.categoryId);
        return [
          e.studentUserId,
          s?.name ?? "",
          s?.email ?? "",
          e.title,
          category?.name ?? "",
          e.status,
          e.score,
          e.maxScore,
          e.percentage.toFixed(2),
          e.includedInGrade,
          e.late,
          e.comment ?? "",
        ];
      }),
    ];
    const csv =
      "\uFEFF" +
      rows
        .map((row) =>
          row
            .map((value) => {
              const cell = String(value);
              // Quoting alone does not prevent spreadsheet formula execution.
              const safeCell = /^[\t\n\r ]*[=+\-@]/.test(cell) ? "'" + cell : cell;
              return '"' + safeCell.replaceAll('"', '""') + '"';
            })
            .join(","),
        )
        .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download =
      "gradebook-" +
      (selectedTerm?.code ?? selectedTermId) +
      "-" +
      (selectedSubject?.subject.code ?? "subject") +
      ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Keep the object URL alive long enough for the browser to begin the download.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if(!user)return <EmptyState text={t("teacherGradebook.signIn")}/>; if(classQuery.isPending||termsQuery.isPending)return <div className="h-64 animate-pulse rounded-2xl bg-slate-200"/>; if(classQuery.isError||termsQuery.isError)return <ErrorState onRetry={refresh}/>;
  const selectedSubject=subjects.find(x=>x.id===selectedSubjectId); const selectedTerm=termsQuery.data?.find(x=>x.id===selectedTermId);

  return <div className="space-y-6">
    <div className="flex flex-wrap justify-between gap-3"><Link to={"/teacher/classes/"+classGroupId} className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/>{t("teacherGradebook.backClass")}</Link><div className="flex gap-3"><Link to={"/teacher/classes/"+classGroupId+"/gradebook/reports"} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">{t("teacherGradebook.reports")}</Link><Link to={"/teacher/classes/"+classGroupId+"/analytics"} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">{t("teacherGradebook.analytics")}</Link><Link to={"/teacher/classes/"+classGroupId+"/gradebook/settings"} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><Settings size={16}/>{t("teacherGradebook.settings")}</Link><Link to="/teacher" className="text-sm font-medium text-slate-700">{t("teacherGradebook.dashboard")}</Link></div></div>
    <section className="rounded-2xl bg-slate-900 p-6 text-white"><p className="text-sm text-slate-300">{t("teacherGradebook.title")}</p><h1 className="mt-1 text-2xl font-bold">{classQuery.data?.classInfo.classGroup.name}</h1><p className="mt-2 text-sm text-slate-300">{t("teacherGradebook.intro")}</p></section>
    {actionError&&<div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><b>{t("teacherGradebook.actionFailed")}</b> {actionError.message}</div>}
    <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2"><label className="text-sm font-medium">{t("teacherGradebook.subject")}<select value={selectedSubjectId} onChange={e=>setSubjectId(e.target.value)} className="mt-2 w-full rounded-xl border px-3 py-2.5">{subjects.map(x=><option key={x.id} value={x.id}>{x.subject.name}</option>)}</select></label><label className="text-sm font-medium">{t("teacherGradebook.term")}<select value={selectedTermId} onChange={e=>setTermId(e.target.value)} className="mt-2 w-full rounded-xl border px-3 py-2.5">{(termsQuery.data??[]).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></section>
    <section className="grid gap-3 md:grid-cols-4"><Stat label={t("teacherGradebook.includedRecords")} value={String(included.length)}/><Stat label={t("teacherGradebook.recordAverage")} value={classAvg.toFixed(1)+"%"}/><Stat label={t("teacherGradebook.passingRecords")} value={String(pass)}/><Stat label={t("teacherGradebook.below50")} value={String(low)}/></section><p className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-xs leading-5 text-sky-950">The unweighted record average is the simple mean of included graded percentages. A term grade uses each included record’s configured weight, while point-based reports may divide total earned points by total possible points. These measures can differ; open a student’s calculation details before changing scores or weights.</p>
    <section className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2"><Save size={18}/><h2 className="font-semibold">{t("teacherGradebook.addManualScore")}</h2></div><div className="mt-4 grid gap-3 md:grid-cols-5"><select value={studentId} onChange={e=>setStudentId(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm"><option value="">{t("teacherGradebook.student")}</option>{students.map(s=><option key={s.membership.userId} value={s.membership.userId}>{s.name}</option>)}</select><input value={title} onChange={e=>setTitle(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm" placeholder={t("teacherGradebook.scoreTitle")}/><input value={score} onChange={e=>setScore(e.target.value)} type="number" min="0" className="rounded-xl border px-3 py-2.5 text-sm" placeholder={t("teacherGradebook.score")}/><input value={maxScore} onChange={e=>setMaxScore(e.target.value)} type="number" min="1" className="rounded-xl border px-3 py-2.5 text-sm" placeholder={t("teacherGradebook.maxScore")}/><select value={categoryId} onChange={e=>setCategoryId(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm"><option value="">{t("teacherGradebook.noCategory")}</option>{(categoriesQuery.data??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div><button type="button" disabled={addScore.isPending} onClick={()=>addScore.mutate()} className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"><Save size={16} className="mr-2 inline"/>{addScore.isPending?t("teacherGradebook.saving"):t("teacherGradebook.saveScore")}</button>{addScore.isError&&<p className="mt-3 text-sm text-red-700">{(addScore.error as Error).message}</p>}</section>
    {selectedTermId&&selectedSubjectId&&<GradebookBulkImportPanel termId={selectedTermId} classSubjectId={selectedSubjectId} students={students} categories={(categoriesQuery.data??[]).map(c=>({id:c.id,name:c.name}))} onImported={()=>{void qc.invalidateQueries({queryKey:["learning","teacher-gradebook-entries"]});void qc.invalidateQueries({queryKey:["learning","teacher-term-grades"]})}}/>}
    <section className="rounded-2xl border bg-white"><div className="flex flex-wrap items-center gap-3 border-b p-5"><div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3"><Filter size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("teacherGradebook.searchStudents")} className="w-full border-0 py-2 outline-none"/></div><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm"><option value="all">{t("teacherGradebook.allStatuses")}</option><option value="ungraded">{t("teacherGradebook.noTermGrade")}</option>{statuses.map(s=><option key={s} value={s}>{s}</option>)}</select><select value={selectedCategoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="rounded-xl border px-3 py-2.5 text-sm"><option value="all">{t("teacherGradebook.allCategories")}</option>{(categoriesQuery.data??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><button type="button" onClick={exportCsv} disabled={entriesQuery.isPending || entriesQuery.isError} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"><Download size={16}/>{t("teacherGradebook.exportCsv")}</button>{entriesQuery.isFetching&&<RefreshCw size={17} className="animate-spin text-slate-400"/>}</div>
      <div className="border-b bg-slate-50 px-5 py-3 text-xs text-slate-500">{t("teacherGradebook.calculationNotice")}</div>
      <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="sticky left-0 bg-slate-50 px-5 py-3">{t("teacherGradebook.student")}</th>{assessmentColumns.map(c=><th key={c.id} className="px-5 py-3">{c.title}</th>)}<th className="px-5 py-3">{t("teacherGradebook.manualOther")}</th><th className="px-5 py-3">{t("teacherGradebook.termGrade")}</th><th className="px-5 py-3">{t("teacherGradebook.action")}</th></tr></thead><tbody className="divide-y">{filteredStudents.map(student=>{const studentEntries=entryByStudent.get(student.membership.userId)??[];const es=studentEntries.filter(e=>selectedCategoryFilter==="all"||e.categoryId===selectedCategoryFilter);const grade=gradeByStudent.get(student.membership.userId);const manual=es.filter(e=>e.recordType!=="assessment");return <tr key={student.membership.id}><td className="sticky left-0 bg-white px-5 py-4"><b>{student.name}</b><p className="text-xs text-slate-500">{student.email}</p></td>{assessmentColumns.map(col=>{const e=es.find(x=>x.assessmentId===col.id&&x.includedInGrade)??es.find(x=>x.assessmentId===col.id);return <td key={col.id} className="px-5 py-4">{e?<span className={e.status!=="graded"?"text-amber-700":""}>{e.score}/{e.maxScore} <span className="text-xs text-slate-500">{e.status}</span></span>:<span className="text-slate-300">—</span>}</td>})}<td className="px-5 py-4"><div className="space-y-2">{manual.length?manual.map(e=><div key={e.id} className="flex min-w-[220px] items-center justify-between gap-2 text-xs"><span>{e.title}: <b>{e.score}/{e.maxScore}</b> • {e.status}{e.late?" • late":""}</span>{e.sourceType==="manual"&&e.notes.source!=="content_response"&&<span className="flex items-center gap-1">{grade?.status==="finalized"?<span className="inline-flex items-center gap-1 text-slate-500"><Lock size={12}/>{t("teacherGradebook.reopenToEdit")}</span>:<><button type="button" onClick={()=>setEditing(e)} className="rounded border px-2 py-1 font-semibold">{t("teacherGradebook.edit")}</button>{e.status==="graded"?<button type="button" onClick={()=>{const reason=window.prompt(e.includedInGrade?"Reason for excluding this score?":"Reason for including this score?");if(reason?.trim())toggleIncluded.mutate({id:e.id,included:!e.includedInGrade,reason:reason.trim()})}} className="rounded border px-2 py-1 font-semibold" title={e.includedInGrade?"Exclude from grade":"Include in grade"}>{e.includedInGrade?{e.includedInGrade?t("teacherGradebook.included"):t("teacherGradebook.excluded")}}</button>:<span className="text-slate-500">Excluded by status</span>}<button type="button" onClick={()=>{const reason=window.prompt("Reason for deleting this manual score?");if(reason?.trim())remove.mutate({id:e.id,reason})}} className="rounded border px-2 py-1 text-red-700"><Trash2 size={12}/></button></>}</span>}</div>):<span className="text-slate-300">—</span>}</div></td><td className="px-5 py-4">{grade?<><div className="whitespace-nowrap"><b>{grade.score.toFixed(2)}%</b>{grade.letterGrade&&<span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs">Grade {grade.letterGrade}</span>}<span className="ml-2 text-xs text-slate-500">{grade.status}</span></div><TermGradeDetails grade={grade} entries={studentEntries}/></>:<span className="text-slate-300">{t("teacherGradebook.notCalculated")}</span>}</td><td className="px-5 py-4">
  <div className="flex flex-wrap gap-2">
    <Link
      to={"/teacher/classes/" + classGroupId + "/gradebook/" + student.membership.userId}
      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold"
    >
      <UserRound size={14} />
      Performance
    </Link>

    {grade?.status === "finalized" ? (
      <>
        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
          <Lock size={14} />
          Finalized
        </span>
        <button
          type="button"
          onClick={() => reopen.mutate(student.membership.userId)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold"
        >
          <Unlock size={14} />
          Reopen
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => calculate.mutate(student.membership.userId)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold"
        >
          <Calculator size={14} />
          Calculate
        </button>

        {grade && (
          <>
            <button
              type="button"
              onClick={() => {
                const raw = window.prompt(
                  "Override percentage (0-100):",
                  String(grade.score),
                );
                if (raw === null) return;

                const score = Number(raw);
                if (!Number.isFinite(score)) return;

                const label = window.prompt(
                  "Override grade/label:",
                  grade.letterGrade ?? "",
                );
                if (label === null) return;

                const reason = window.prompt("Reason for override:");
                if (reason?.trim()) {
                  override.mutate({
                    id: student.membership.userId,
                    score,
                    grade: label,
                    reason,
                  });
                }
              }}
              className="rounded-lg border px-2.5 py-2 text-xs font-semibold"
            >
              Override
            </button>

            <button
              type="button"
              disabled={finalize.isPending}
              onClick={() => {
                const confirmed = window.confirm(
                  `Finalize ${student.name}'s ${selectedTerm?.name ?? "term"} grade at ${grade.score.toFixed(2)}%? Finalized grades are locked until reopened with an audit reason.`,
                );
                if (confirmed) finalize.mutate(student.membership.userId);
              }}
              className="rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {finalize.isPending ? "Finalizing…" : "Finalize"}
            </button>
          </>
        )}
      </>
    )}
  </div>
</td></tr>})}</tbody></table></div></section>
    {editing&&<EditPanel entry={editing} onCancel={()=>setEditing(null)} onSave={(v)=>update.mutate(v)}/>}
    <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold">{t("teacherGradebook.recentChanges")}</h2><p className="mt-1 text-sm text-slate-500">{t("teacherGradebook.auditIntro")}</p><div className="mt-4 space-y-2">{auditQuery.isPending?<p className="text-sm text-slate-400">{t("teacherGradebook.loadingChanges")}</p>:auditQuery.isError?<p role="alert" className="text-sm text-red-700">{t("teacherGradebook.loadChangesError")}</p>:<>{(auditQuery.data??[]).slice(0,10).map((a)=><div key={a.id} className="rounded-xl bg-slate-50 p-3 text-xs"><b>{a.action}</b><span className="ml-2 text-slate-500">{new Date(a.changed_at).toLocaleString()}</span>{a.reason&&<p className="mt-1 text-slate-600">Reason: {a.reason}</p>}</div>)}{!(auditQuery.data??[]).length&&<p className="text-sm text-slate-400">{t("teacherGradebook.noChanges")}</p>}</>}</div></section>    <p className="text-xs text-slate-400">{selectedSubject?.subject.name} • {selectedTerm?.name}. Finalized grades are protected; reopening and corrections require an audit reason.</p>
  </div>
}
function EditPanel({entry,onCancel,onSave}:{entry:LearningGradebookEntry;onCancel:()=>void;onSave:(v:{entry:LearningGradebookEntry;status:string;comment:string;late:boolean;reason:string})=>void}){const { t } = useTranslation(); const[status,setStatus]=useState(entry.status);const[comment,setComment]=useState(entry.comment??"");const[late,setLate]=useState(entry.late);return <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-semibold">{t("teacherGradebook.editScore")}</h2><p className="mt-1 text-sm text-slate-500">{entry.title} • {entry.score}/{entry.maxScore}</p><label className="mt-4 block text-sm font-medium">{t("teacherGradebook.status")}<select value={status} onChange={e=>setStatus(e.target.value as LearningGradebookEntryStatus)} className="mt-2 w-full rounded-xl border px-3 py-2.5">{statuses.map(s=><option key={s}>{s}</option>)}</select></label><label className="mt-4 block text-sm font-medium">{t("teacherGradebook.comment")}<textarea value={comment} onChange={e=>setComment(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border px-3 py-2.5"/></label><label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={late} onChange={e=>setLate(e.target.checked)}/>{t("teacherGradebook.lateWork")}</label><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onCancel} className="rounded-xl border px-4 py-2 text-sm">{t("teacherGradebook.cancel")}</button><button type="button" onClick={()=>{const reason=window.prompt("Reason for this correction?");if(reason?.trim())onSave({entry,status,comment,late,reason})}} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800">{t("teacherGradebook.saveCorrection")}</button></div></div></div>}
function Stat({label,value}:{label:string;value:string}){return <div className="rounded-2xl border bg-white p-4"><p className="text-xs uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>}

type GradeCalculationEntry = { title: string; recordType: string | null; percentage: number; weight: number };

function getGradeCalculationEntries(calculation: Record<string, unknown>): GradeCalculationEntry[] {
  const value = calculation.entries;
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    if (typeof row.title !== "string" || typeof row.percentage !== "number" || typeof row.weight !== "number") return [];
    return [{
      title: row.title,
      recordType: typeof row.recordType === "string" ? row.recordType : null,
      percentage: row.percentage,
      weight: row.weight,
    }];
  });
}

function TermGradeDetails({ grade, entries: currentEntries }: { grade: LearningTermGrade; entries: LearningGradebookEntry[] }) {
  const calculationEntries = getGradeCalculationEntries(grade.calculation);
  const calculatedScore = typeof grade.calculation.calculatedScore === "number"
    ? grade.calculation.calculatedScore
    : null;
  const totalWeight = typeof grade.calculation.totalWeight === "number"
    ? grade.calculation.totalWeight
    : null;
  const calculatedAt = typeof grade.calculation.calculatedAt === "string"
    ? grade.calculation.calculatedAt
    : null;
  const finalizedAt = grade.finalizedAt ? Date.parse(grade.finalizedAt) : null;
  const changedAfterFinalization = finalizedAt === null
    ? []
    : currentEntries.filter((entry) => Date.parse(entry.createdAt) > finalizedAt || Date.parse(entry.updatedAt) > finalizedAt);

  return <details className="mt-2 max-w-[340px] whitespace-normal text-xs">
    <summary className="cursor-pointer font-semibold text-sky-800 underline">{t("teacherGradebook.calculationDetails")}</summary>
    <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3 text-slate-700">
      <p>{t("teacherGradebook.weightedAverage")}</p>
      {calculatedScore !== null && <p>{t("teacherGradebook.beforeOverride")} <b>{calculatedScore.toFixed(2)}%</b></p>}
      {totalWeight !== null && <p>{t("teacherGradebook.totalWeight")} <b>{totalWeight}</b></p>}
      {calculatedAt && <p>Calculation snapshot: {new Date(calculatedAt).toLocaleString()}</p>}
      {grade.overrideScore !== null && <p>{t("teacherGradebook.teacherOverride")} <b>{grade.overrideScore.toFixed(2)}%</b>{grade.overrideReason ? <span className="block mt-1">Reason: {grade.overrideReason}</span> : null}</p>}
      {changedAfterFinalization.length > 0 && <p role="status" className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-950"> {changedAfterFinalization.length} current record{changedAfterFinalization.length === 1 ? " was" : "s were"} added or changed after this grade was finalized. The saved grade remains a snapshot and is not recalculated automatically. Reopen with an audit reason and recalculate only if school policy requires it.</p>}
      {calculationEntries.length > 0
        ? <ul className="space-y-1">{calculationEntries.map((entry, index) => <li key={entry.title + "-" + index} className="flex flex-wrap justify-between gap-2"><span>{entry.title}{entry.recordType ? " · " + entry.recordType : ""}</span><span>{entry.percentage.toFixed(2)}% × {entry.weight}</span></li>)}</ul>
        : <p>{t("teacherGradebook.calculationMissingDetails")}</p>}
      {grade.finalizedAt && <p className="border-t border-slate-200 pt-2">Finalized {new Date(grade.finalizedAt).toLocaleString()}.</p>}
    </div>
  </details>;
}
function EmptyState({text}:{text:string}){return <div className="rounded-2xl border bg-white p-8 text-sm text-slate-600">{text}</div>}
function ErrorState({onRetry}:{onRetry:()=>void}){const { t } = useTranslation(); return <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><b>{t("teacherGradebook.loadError")}</b><button type="button" onClick={onRetry} className="ml-3 rounded bg-white px-3 py-2 text-sm">{t("teacherGradebook.tryAgain")}</button></div>}






