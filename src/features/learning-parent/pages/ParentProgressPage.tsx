import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Award, Bell, BookOpen, CalendarDays, MessageSquare, Target, TrendingUp, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@/core/auth";
import { learningParentService } from "../services/learning-parent.service";
import type { LearningParentOverview } from "../types/learning-parent.types";

type Language="en"|"th";
const copy={
  en:{portal:"E&P Learning Parent Portal",title:"Children's Progress",intro:"Monitor verified academic results, completed work, strengths, and areas that need attention.",none:"No linked children yet.",noneHelp:"A school administrator or teacher must link a child to this parent account before progress can be displayed.",signIn:"Sign in to view the parent portal.",load:"Parent progress could not be loaded.",secure:"Only children explicitly linked to your parent account are shown.",average:"Current average",xp:"Learning XP",streak:"Learning streak",badges:"Badges unlocked",badgesUnlocked:"Achievements",rewardHistory:"Recent rewards",noRewards:"No rewards earned yet.",rewardNotifications:"Achievement notifications",noRewardNotifications:"No achievement notifications yet.",unread:"Not yet seen by student",read:"Seen by student",noGrades:"No finalized grades",grade:"Grade",masteryState:"Mastery state",student:"Student",status:"Status",assignments:"Assignments",completed:"completed",inProgress:"in progress",subjects:"Subjects graded",finalized:"finalized records",objectives:"Objectives",attention:"needing attention",comments:"Teacher comments",recent:"recent comments",performance:"Subject performance",strengths:"Learning strengths & improvement",objective:"Learning objective",masteryEmpty:"Mastery information will appear after more learning evidence is recorded.",assignmentProgress:"Assignment progress",due:"Due",noDue:"No due date",reminders:"Assignment reminders",overdue:"Overdue",dueSoon:"Due soon",teacherComments:"Teacher comments",completedStatus:"Completed",inProgressStatus:"In progress",notStartedStatus:"Not started",noAssignments:"No assignments have been assigned yet.",recommendationPractice:"Practice",recommendationReview:"Review",recommendationExtend:"Extend learning",noComments:"No teacher comments have been recorded.",recommendation:"learning recommendation",recommendations:"learning recommendations",available:"available for this student",recommendationDetails:"Learning recommendations",reason:"Why",generated:"Generated",language:"Language",vocabularyProgress:"Dictionary progress",vocabularyCount:"Published words",practicedCount:"Words practiced",knownCount:"Marked known",dueCount:"Due to review",reviewAttempts:"Review attempts",accuracy:"Practice accuracy",vocabularyUnavailable:"Vocabulary progress is not available right now.",attendanceProgress:"Attendance (last 30 submitted sessions)",attendanceSessions:"Submitted sessions",present:"Present",absent:"Absent",late:"Late",excused:"Excused",latestAttendance:"Latest attendance",noAttendance:"No submitted attendance records are available yet.",attendanceUnavailable:"Attendance summary is not available right now.",languageLoadError:"The saved language preference could not be loaded. English is shown until it can be retrieved.",languageSaveError:"The language preference could not be saved. Please try again.",downloadCsv:"Download progress CSV",days:"days"},
  th:{portal:"พอร์ทัลผู้ปกครอง E&P Learning",title:"ความก้าวหน้าของบุตรหลาน",intro:"ติดตามผลการเรียนที่ยืนยันแล้ว งานที่ทำสำเร็จ จุดแข็ง และด้านที่ควรได้รับการดูแลเพิ่มเติม",none:"ยังไม่มีบุตรหลานที่เชื่อมโยง",noneHelp:"ผู้ดูแลระบบของโรงเรียนหรือครูต้องเชื่อมโยงบุตรหลานกับบัญชีผู้ปกครองนี้ก่อนจึงจะแสดงข้อมูลได้",signIn:"เข้าสู่ระบบเพื่อดูพอร์ทัลผู้ปกครอง",load:"ไม่สามารถโหลดข้อมูลความก้าวหน้าของบุตรหลานได้",secure:"จะแสดงเฉพาะบุตรหลานที่เชื่อมโยงกับบัญชีผู้ปกครองของคุณเท่านั้น",average:"ค่าเฉลี่ยปัจจุบัน",xp:"XP การเรียนรู้",streak:"สถิติการเรียนต่อเนื่อง",badges:"เหรียญตราที่ได้รับ",badgesUnlocked:"ความสำเร็จ",rewardHistory:"รางวัลล่าสุด",noRewards:"ยังไม่มีรางวัล",rewardNotifications:"การแจ้งเตือนความสำเร็จ",noRewardNotifications:"ยังไม่มีการแจ้งเตือนความสำเร็จ",unread:"นักเรียนยังไม่อ่าน",read:"นักเรียนอ่านแล้ว",noGrades:"ยังไม่มีผลการเรียนที่สรุปแล้ว",grade:"เกรด",masteryState:"สถานะความเชี่ยวชาญ",student:"นักเรียน",status:"สถานะ",assignments:"งานที่ได้รับมอบหมาย",completed:"เสร็จแล้ว",inProgress:"กำลังทำ",subjects:"วิชาที่มีผลการเรียน",finalized:"รายการที่สรุปแล้ว",objectives:"จุดประสงค์การเรียนรู้",attention:"ควรติดตาม",comments:"ความคิดเห็นจากครู",recent:"ความคิดเห็นล่าสุด",performance:"ผลการเรียนรายวิชา",strengths:"จุดแข็งและด้านที่ควรพัฒนา",objective:"จุดประสงค์การเรียนรู้",masteryEmpty:"ข้อมูลความเชี่ยวชาญจะแสดงเมื่อมีหลักฐานการเรียนรู้เพิ่มขึ้น",assignmentProgress:"ความคืบหน้าของงาน",due:"กำหนดส่ง",noDue:"ไม่มีกำหนดส่ง",reminders:"การแจ้งเตือนงาน",overdue:"เลยกำหนดส่ง",dueSoon:"ใกล้ถึงกำหนดส่ง",teacherComments:"ความคิดเห็นจากครู",completedStatus:"เสร็จแล้ว",inProgressStatus:"กำลังทำ",notStartedStatus:"ยังไม่เริ่ม",noAssignments:"ยังไม่มีงานที่ได้รับมอบหมาย",recommendationPractice:"ฝึกฝน",recommendationReview:"ทบทวน",recommendationExtend:"ต่อยอดการเรียนรู้",noComments:"ยังไม่มีความคิดเห็นจากครู",recommendation:"คำแนะนำการเรียนรู้",recommendations:"คำแนะนำการเรียนรู้",available:"รายการสำหรับนักเรียนคนนี้",recommendationDetails:"คำแนะนำการเรียนรู้",reason:"เหตุผล",generated:"สร้างเมื่อ",language:"ภาษา",vocabularyProgress:"ความก้าวหน้าด้านคำศัพท์",vocabularyCount:"คำศัพท์ที่เผยแพร่",practicedCount:"คำที่ฝึกแล้ว",knownCount:"คำที่รู้แล้ว",dueCount:"คำที่ควรทบทวน",reviewAttempts:"จำนวนครั้งที่ทบทวน",accuracy:"ความแม่นยำในการฝึก",vocabularyUnavailable:"ขณะนี้ไม่สามารถแสดงความก้าวหน้าด้านคำศัพท์ได้",attendanceProgress:"การเข้าเรียน (30 ครั้งล่าสุดที่ส่งแล้ว)",attendanceSessions:"จำนวนครั้งที่ส่งแล้ว",present:"มาเรียน",absent:"ขาดเรียน",late:"มาสาย",excused:"ลา",latestAttendance:"วันที่เข้าเรียนล่าสุด",noAttendance:"ยังไม่มีข้อมูลการเข้าเรียนที่ส่งแล้ว",attendanceUnavailable:"ขณะนี้ไม่สามารถแสดงสรุปการเข้าเรียนได้",languageLoadError:"ไม่สามารถโหลดการตั้งค่าภาษาได้ ขณะนี้จะแสดงภาษาอังกฤษจนกว่าจะโหลดข้อมูลได้",languageSaveError:"ไม่สามารถบันทึกการตั้งค่าภาษาได้ โปรดลองอีกครั้ง",downloadCsv:"ดาวน์โหลดรายงานความก้าวหน้า CSV",days:"วัน"}
} as const;
type Copy=typeof copy[Language];

function parentSystemText(value: string, language: Language): string {
  if (language !== "th") return value;
  const exact: Record<string, string> = {
    "assignment_completed": "ทำงานที่ได้รับมอบหมายเสร็จแล้ว", "assignment completed": "ทำงานที่ได้รับมอบหมายเสร็จแล้ว",
    "assessment_passed": "ผ่านการประเมิน", "assessment passed": "ผ่านการประเมิน",
    "weekly_quest_completed": "ทำภารกิจประจำสัปดาห์สำเร็จ", "weekly quest completed": "ทำภารกิจประจำสัปดาห์สำเร็จ",
    "objective_mastered": "เชี่ยวชาญจุดประสงค์การเรียนรู้แล้ว", "objective mastered": "เชี่ยวชาญจุดประสงค์การเรียนรู้แล้ว",
    "First Steps": "ก้าวแรก", "Dedicated Learner": "ผู้เรียนที่มุ่งมั่น",
    "English": "ภาษาอังกฤษ", "Mathematics": "คณิตศาสตร์", "Math": "คณิตศาสตร์", "Science": "วิทยาศาสตร์", "Social Studies": "สังคมศึกษา", "Computer Studies": "คอมพิวเตอร์", "Thai Language": "ภาษาไทย",
    "mastered": "เชี่ยวชาญแล้ว", "developing": "กำลังพัฒนา", "needs review": "ควรทบทวน", "needs_review": "ควรทบทวน",
  };
  return exact[value] ?? value;
}

function parentTermText(value: string | null, language: Language): string {
  if (!value) return "";
  if (language !== "th") return value;
  return value.replace(/^Term\s+(\d+)$/i, "ภาคเรียนที่ $1");
}

function parentNotificationText(title: string, message: string, language: Language): { title: string; message: string } {
  if (language !== "th") return { title, message };
  let translatedTitle = title;
  const titleMap: Record<string, string> = {
    "Badge unlocked: Dedicated Learner": "ปลดล็อกเหรียญตรา: ผู้เรียนที่มุ่งมั่น",
    "Weekly quest completed": "ทำภารกิจประจำสัปดาห์สำเร็จ",
    "Assessment passed": "ผ่านการประเมิน",
    "Learning objective mastered": "เชี่ยวชาญจุดประสงค์การเรียนรู้แล้ว",
    "Assignment completed": "ทำงานที่ได้รับมอบหมายเสร็จแล้ว",
  };
  translatedTitle = titleMap[title] ?? title;
  const xp = message.match(/\+(\d+) XP/);
  let translatedMessage = message;
  if (xp && /Keep up your learning progress/i.test(message)) {
    translatedMessage = `ได้รับ ${xp[1]} XP รักษาความก้าวหน้าในการเรียนรู้ต่อไป`;
    if (/unlocked an achievement badge/i.test(message)) translatedMessage += " และคุณได้รับเหรียญตราความสำเร็จแล้ว";
  }
  return { title: translatedTitle, message: translatedMessage };
}


export default function ParentProgressPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const languagePreferenceKey = ["learning", "parent", "language-preference", user?.id] as const;
  const languagePreferenceQuery = useQuery({
    queryKey: languagePreferenceKey,
    queryFn: () => learningParentService.getLanguagePreference(),
    enabled: Boolean(user?.id),
  });
  const languageMutation = useMutation({
    mutationFn: (nextLanguage: Language) => learningParentService.setLanguagePreference(nextLanguage),
    onMutate: (nextLanguage) => {
      queryClient.setQueryData(languagePreferenceKey, nextLanguage);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: languagePreferenceKey });
    },
    onSuccess: (savedLanguage) => {
      queryClient.setQueryData(languagePreferenceKey, savedLanguage);
    },
  });
  const language: Language = languagePreferenceQuery.data ?? "en";
  const setLanguage = (nextLanguage: Language) => languageMutation.mutate(nextLanguage);
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{
    const initial=window.setTimeout(()=>setNow(Date.now()),0);
    const interval=window.setInterval(()=>setNow(Date.now()),60_000);
    return ()=>{window.clearTimeout(initial);window.clearInterval(interval);};
  },[]);
  const t=copy[language];
  const childrenQuery = useQuery({
    queryKey:["learning","parent","children",user?.id],
    queryFn:()=>learningParentService.listChildren(user!.id),
    enabled:Boolean(user?.id),
  });
  const overviewQuery = useQuery({
    queryKey:["learning","parent","overview",childrenQuery.data?.map(x=>x.studentUserId).join(",")],
    queryFn:async()=>Promise.all((childrenQuery.data??[]).map(x=>learningParentService.getOverview(x.studentUserId))),
    enabled:Boolean(childrenQuery.data?.length),
  });

  if(!user)return <div className="rounded-2xl border bg-white p-6">{t.signIn}</div>;
  if(childrenQuery.isPending)return <div className="space-y-4"><div className="h-32 animate-pulse rounded-2xl bg-slate-200"/><div className="h-64 animate-pulse rounded-2xl bg-slate-200"/></div>;
  if(childrenQuery.isError)return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20}/><div><p className="font-semibold">{t.load}</p><p className="mt-1 text-sm">{t.secure}</p></div></div>;
  if(!childrenQuery.data?.length)return <PortalEmpty t={t} language={language} setLanguage={setLanguage}/>;
  if(overviewQuery.isPending)return <div className="space-y-4"><div className="h-32 animate-pulse rounded-2xl bg-slate-200"/><div className="h-64 animate-pulse rounded-2xl bg-slate-200"/></div>;
  if(overviewQuery.isError)return <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800"><AlertCircle size={20}/><div><p className="font-semibold">{t.load}</p><p className="mt-1 text-sm">{t.secure}</p></div></div>;
  const children=overviewQuery.data??[];

  return <div className="mx-auto max-w-6xl space-y-6">
    <PortalHeader t={t} language={language} setLanguage={setLanguage}/>
    {languagePreferenceQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t.languageLoadError}</p>}
    {languageMutation.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t.languageSaveError}</p>}
    <div className="space-y-6">{children.map(child=><ChildCard key={child.student.id} child={child} t={t} now={now} language={language}/>)}</div>
  </div>;
}

function PortalHeader({t,language,setLanguage}:{t:Copy;language:Language;setLanguage:(v:Language)=>void}) {
  return <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-300">{t.portal}</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t.title}</h1><p className="mt-2 max-w-2xl text-sm text-slate-300">{t.intro}</p></div><div className="flex flex-col items-start gap-2 rounded-xl border border-white/20 p-2"><span className="px-1 text-xs text-slate-300">{t.language}</span><div className="flex items-center gap-2"><button type="button" aria-pressed={language==="en"} onClick={()=>setLanguage("en")} className={"rounded-lg px-3 py-1.5 text-sm "+(language==="en"?"bg-white text-slate-900":"text-white")}>English</button><button type="button" aria-pressed={language==="th"} onClick={()=>setLanguage("th")} className={"rounded-lg px-3 py-1.5 text-sm "+(language==="th"?"bg-white text-slate-900":"text-white")}>ไทย</button></div></div></div></section>;
}

function PortalEmpty({t,language,setLanguage}:{t:Copy;language:Language;setLanguage:(v:Language)=>void}) {
  return <div className="mx-auto max-w-6xl space-y-6"><PortalHeader t={t} language={language} setLanguage={setLanguage}/><section className="rounded-2xl border border-dashed bg-white p-10 text-center"><p className="font-semibold text-slate-900">{t.none}</p><p className="mt-2 text-sm text-slate-500">{t.noneHelp}</p></section></div>;
}

function csvCell(value: unknown) {
  const raw = value === null || value === undefined ? "" : String(value);
  // Prefix spreadsheet formula-like text before CSV quoting. Preserve ordinary
  // signed numeric values (for example, -2.5) as numbers.
  const isNumeric = /^-?\d+(?:\.\d+)?$/.test(raw.trim());
  // Skip leading ASCII whitespace/control characters before checking formula markers.
  let firstMeaningfulIndex = 0;
  while (firstMeaningfulIndex < raw.length) {
    const code = raw.charCodeAt(firstMeaningfulIndex);
    if (code > 0x20 && (code < 0x7f || code > 0x9f)) break;
    firstMeaningfulIndex += 1;
  }
  const firstMeaningfulCharacter = raw[firstMeaningfulIndex] ?? "";
  const hasFormulaPrefix = "=+-@".includes(firstMeaningfulCharacter);
  const safe = hasFormulaPrefix && !isNumeric ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function downloadChildProgressReport(child: LearningParentOverview, t: Copy) {
  const rows: string[][] = [
    [t.portal+" - "+t.title],
    [t.student, child.student.name],
    [t.generated, new Date().toISOString()],
    [],
    [t.assignments],
    [t.assignments, t.status, t.due],
    ...child.assignments.map(item => [item.title, progressStatusLabel(item.progressStatus, t), item.dueAt ?? ""]),
    [],
    [t.performance],
    [t.subjects, t.finalized, t.average, t.grade, t.generated],
    ...child.subjectGrades.map(item => [item.subjectName, item.termName, String(item.score), item.grade ?? "", item.finalizedAt ?? ""]),
    [],
    [t.objectives],
    [t.objective, t.average, t.masteryState],
    ...child.mastery.map(item => [item.objectiveName, String(item.score), item.state]),
    [],
    [t.title],
    [t.xp, String(child.xpTotal)],
    [t.streak+" ("+t.days+")", String(child.currentStreak)],
    [t.badges, String(child.badgesUnlocked.length)],
    [t.comments, String(child.comments.length)],
  ];
  const csv = "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = child.student.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "student";
  anchor.href = url;
  anchor.download = `ep-learning-progress-${safeName}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ChildCard({child,t,now,language}:{child:LearningParentOverview;t:Copy;now:number|null;language:Language}) {
  const locale = language === "th" ? "th-TH" : "en-US";
  const vocabularyQuery = useQuery({
    queryKey: ["learning", "parent", "vocabulary-summary", child.student.id],
    queryFn: () => learningParentService.getVocabularySummary(child.student.id),
  });
  const attendanceQuery = useQuery({
    queryKey: ["learning", "parent", "attendance-summary", child.student.id],
    queryFn: () => learningParentService.getAttendanceSummary(child.student.id),
  });
  const completed=child.assignments.filter(x=>x.progressStatus==="completed").length;
  const inProgress=child.assignments.filter(x=>x.progressStatus==="in_progress").length;
  const latestBySubject=new Map<string,number>(); for(const grade of child.subjectGrades){if(!latestBySubject.has(grade.subjectName))latestBySubject.set(grade.subjectName,grade.score);} const currentScores=[...latestBySubject.values()]; const average=currentScores.length?currentScores.reduce((s,x)=>s+x,0)/currentScores.length:null;
  const needsReview=child.mastery.filter(x=>x.state==="needs_review"||x.state==="developing").slice(0,5);
  const reminderCutoff=now===null?0:now+7*24*60*60*1000;
  const dueAlerts=now===null?[]:child.assignments.filter(item=>item.dueAt&&item.progressStatus!=="completed"&&new Date(item.dueAt).getTime()<=reminderCutoff).sort((a,b)=>new Date(a.dueAt!).getTime()-new Date(b.dueAt!).getTime()).slice(0,5);
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <div className="border-b border-slate-100 p-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-xl font-bold text-slate-900">{child.student.name}</h2><p className="text-sm text-slate-500">{child.student.email}</p></div><div className="flex flex-wrap items-center gap-3"><div className="rounded-xl bg-slate-50 px-4 py-3 text-sm"><span className="text-slate-500">{t.average}</span><p className="text-xl font-bold text-slate-900">{average===null?t.noGrades:average.toFixed(1)+"%"}</p></div><button type="button" onClick={() => downloadChildProgressReport(child, t)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">{t.downloadCsv}</button></div></div></div>
    <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={<BookOpen size={18}/>} label={t.assignments} value={String(child.assignments.length)} detail={completed+" "+t.completed+" · "+inProgress+" "+t.inProgress}/><Metric icon={<Zap size={18}/>} label={t.xp} value={String(child.xpTotal)} detail={t.rewardHistory}/><Metric icon={<TrendingUp size={18}/>} label={t.streak} value={child.currentStreak+" "+t.days} detail={t.streak}/><Metric icon={<Award size={18}/>} label={t.badges} value={String(child.badgesUnlocked.length)} detail={t.badgesUnlocked}/><Metric icon={<TrendingUp size={18}/>} label={t.subjects} value={String(new Set(child.subjectGrades.map(grade => grade.subjectName)).size)} detail={t.finalized}/><Metric icon={<Target size={18}/>} label={t.objectives} value={String(child.mastery.length)} detail={needsReview.length+" "+t.attention}/><Metric icon={<MessageSquare size={18}/>} label={t.comments} value={String(child.comments.length)} detail={t.recent}/></div>
    <section className="border-t border-slate-100 p-6"><div className="flex items-center gap-2"><CalendarDays size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.attendanceProgress}</h3></div>{attendanceQuery.isPending?<div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100"/>:attendanceQuery.isError?<p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.attendanceUnavailable}</p>:attendanceQuery.data.sessionsCount===0?<p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">{t.noAttendance}</p>:<div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Metric icon={<CalendarDays size={18}/>} label={t.attendanceSessions} value={String(attendanceQuery.data.sessionsCount)} detail={t.latestAttendance+": "+(attendanceQuery.data.latestAttendanceDate?new Date(attendanceQuery.data.latestAttendanceDate+"T00:00:00").toLocaleDateString(locale):"—")}/><Metric icon={<BookOpen size={18}/>} label={t.present} value={String(attendanceQuery.data.presentCount)} detail={t.attendanceProgress}/><Metric icon={<AlertCircle size={18}/>} label={t.absent} value={String(attendanceQuery.data.absentCount)} detail={t.attendanceProgress}/><Metric icon={<TrendingUp size={18}/>} label={t.late} value={String(attendanceQuery.data.lateCount)} detail={t.attendanceProgress}/><Metric icon={<CalendarDays size={18}/>} label={t.excused} value={String(attendanceQuery.data.excusedCount)} detail={t.attendanceProgress}/></div>}</section>
    <section className="border-t border-slate-100 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.vocabularyProgress}</h3>{vocabularyQuery.isPending?<div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100"/>:vocabularyQuery.isError?<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t.vocabularyUnavailable}</p>:<div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric icon={<BookOpen size={18}/>} label={t.vocabularyCount} value={String(vocabularyQuery.data.vocabularyCount)} detail={t.vocabularyProgress}/><Metric icon={<BookOpen size={18}/>} label={t.practicedCount} value={String(vocabularyQuery.data.practicedCount)} detail={t.reviewAttempts+": "+vocabularyQuery.data.reviewAttempts}/><Metric icon={<Target size={18}/>} label={t.knownCount} value={String(vocabularyQuery.data.knownCount)} detail={t.accuracy+": "+(vocabularyQuery.data.accuracyPercent===null?"—":vocabularyQuery.data.accuracyPercent+"%")}/><Metric icon={<TrendingUp size={18}/>} label={t.dueCount} value={String(vocabularyQuery.data.dueCount)} detail={t.vocabularyProgress}/></div>}</section>
    <section className="border-t border-indigo-100 bg-indigo-50/50 p-6"><div className="flex items-center gap-2"><Award size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.rewardHistory}</h3></div>{child.badgesUnlocked.length>0&&<div className="mt-3 flex flex-wrap gap-2">{child.badgesUnlocked.map(badge=><span key={badge} className="rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800">{parentSystemText(badge, language)}</span>)}</div>}{child.recentRewards.length?<div className="mt-3 grid gap-3 sm:grid-cols-2">{child.recentRewards.map(reward=><div key={reward.id} className="rounded-xl border border-indigo-100 bg-white p-3"><div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-800">{parentSystemText(reward.eventType.replaceAll("_"," "), language)}</p><span className="font-bold text-indigo-700">+{reward.xpDelta} XP</span></div><p className="mt-1 text-xs text-slate-500">{new Date(reward.occurredAt).toLocaleString(locale)}</p></div>)}</div>:<p className="mt-3 text-sm text-slate-500">{t.noRewards}</p>}</section>
    <section className="border-t border-slate-100 p-6">
      <div className="flex items-center gap-2"><Bell size={18}/><h3 className="text-lg font-semibold text-slate-900">{t.rewardNotifications}</h3></div>
      {child.recentRewardNotifications.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {child.recentRewardNotifications.map((notification) => <article key={notification.id} className={"rounded-xl border p-4 " + (notification.readAt ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/60")}>
          <div className="flex items-start justify-between gap-3"><p className="font-semibold text-slate-900">{parentNotificationText(notification.title, notification.message, language).title}</p><span className={"shrink-0 rounded-full px-2 py-1 text-xs font-semibold " + (notification.readAt ? "bg-slate-100 text-slate-600" : "bg-indigo-100 text-indigo-800")}>{notification.readAt ? t.read : t.unread}</span></div>
          <p className="mt-2 text-sm text-slate-600">{parentNotificationText(notification.title, notification.message, language).message}</p>
          <p className="mt-2 text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString(locale)}</p>
        </article>)}
      </div> : <p className="mt-3 text-sm text-slate-500">{t.noRewardNotifications}</p>}
    </section>
    {dueAlerts.length>0&&<section className="border-t border-amber-100 bg-amber-50 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.reminders}</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{dueAlerts.map(item=>{const overdue=now!==null&&new Date(item.dueAt!).getTime()<now;return <div key={item.id} className="rounded-xl border border-amber-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><p className="font-medium text-slate-800">{item.title}</p><span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${overdue?"bg-red-100 text-red-700":"bg-amber-100 text-amber-700"}`}>{overdue?t.overdue:t.dueSoon}</span></div><p className="mt-2 text-xs text-slate-500">{t.due} {new Date(item.dueAt!).toLocaleDateString(locale)}</p></div>;})}</div></section>}
    <div className="grid gap-6 p-6 lg:grid-cols-2">
      <section><h3 className="text-lg font-semibold text-slate-900">{t.performance}</h3><div className="mt-3 divide-y">{child.subjectGrades.slice(0,10).map((grade,i)=><div key={grade.termName+"-"+grade.subjectName+"-"+i} className="flex items-center justify-between gap-4 py-3"><div><p className="font-medium text-slate-800">{parentSystemText(grade.subjectName, language)}</p><p className="text-xs text-slate-500">{(language === "th" ? grade.termName.replace(/^Term\s+(\d+)$/i, "ภาคเรียนที่ $1") : grade.termName)} · {grade.finalizedAt?new Date(grade.finalizedAt).toLocaleDateString(locale):""}</p></div><div className="text-right"><p className="font-semibold text-slate-900">{grade.score.toFixed(1)}%</p><p className="text-xs text-slate-500">{grade.grade??"—"}</p></div></div>)}</div></section>
      <section><h3 className="text-lg font-semibold text-slate-900">{t.strengths}</h3>{child.mastery.length?<div className="mt-3 space-y-3">{child.mastery.slice(0,6).map(item=><div key={item.objectiveId} className="rounded-xl border border-slate-200 p-3"><div className="flex justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{item.objectiveName}</span><span className="font-semibold">{Math.round(item.score)}% · {parentSystemText(item.state.replaceAll("_"," "), language)}</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-900" style={{width:Math.max(0,Math.min(100,item.score))+"%"}}/></div></div>)}</div>:<p className="mt-3 text-sm text-slate-500">{t.masteryEmpty}</p>}</section>
    </div>
    <div className="grid gap-6 border-t border-slate-100 p-6 lg:grid-cols-2">
      <section><h3 className="text-lg font-semibold text-slate-900">{t.assignmentProgress}</h3>{child.assignments.length?<div className="mt-4 space-y-3">{child.assignments.slice(0,10).map(item=><AssignmentRow key={item.id} item={item} t={t} locale={locale}/>)}</div>:<div className="mt-4 rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">{t.noAssignments}</div>}</section>
      <section><h3 className="text-lg font-semibold text-slate-900">{t.teacherComments}</h3>{child.comments.length?<div className="mt-4 space-y-3">{child.comments.slice(0,5).map((comment,i)=><div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"><p>{comment.text}</p><p className="mt-2 text-xs text-slate-500">{[comment.subjectName ? parentSystemText(comment.subjectName, language) : "", parentTermText(comment.termName, language), new Date(comment.recordedAt).toLocaleDateString(locale)].filter(Boolean).join(" · ")}</p></div>)}</div>:<div className="mt-4 rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">{t.noComments}</div>}</section>
    </div>
    {child.recommendations.length>0&&<section className="border-t border-slate-100 bg-slate-50 p-6"><h3 className="text-lg font-semibold text-slate-900">{t.recommendationDetails}</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">{child.recommendations.slice(0,5).map(item=><div key={item.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><p className="font-semibold text-slate-800">{item.objectiveName??recommendationLabel(item.type,t)}</p><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{recommendationLabel(item.type,t)}</span></div>{item.reason&&<p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t.reason}:</span> {item.reason}</p>}<p className="mt-2 text-xs text-slate-400">{t.generated} {new Date(item.generatedAt).toLocaleDateString(locale)}</p></div>)}</div></section>}
  </section>;
}
function AssignmentRow({item,t,locale}:{item:LearningParentOverview["assignments"][number];t:Copy;locale:string}) {
  const status=item.progressStatus==="completed"?t.completedStatus:item.progressStatus==="in_progress"?t.inProgressStatus:t.notStartedStatus;
  const badge=item.progressStatus==="completed"?"bg-emerald-50 text-emerald-700":item.progressStatus==="in_progress"?"bg-amber-50 text-amber-700":"bg-slate-100 text-slate-600";
  return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="font-medium text-slate-800">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.dueAt?t.due+" "+new Date(item.dueAt).toLocaleDateString(locale):t.noDue}</p></div><span className={"shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold "+badge}>{status}</span></div></div>;
}
function progressStatusLabel(status:string,t:Copy){if(status==="completed")return t.completedStatus;if(status==="in_progress")return t.inProgressStatus;return t.notStartedStatus;}
function recommendationLabel(type:string,t:Copy){if(type==="practice")return t.recommendationPractice;if(type==="review")return t.recommendationReview;if(type==="extend")return t.recommendationExtend;return type.replaceAll("_"," ");}
function Metric({icon,label,value,detail}:{icon:ReactNode;label:string;value:string;detail:string}){return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-2 text-slate-500">{icon}<span className="text-sm">{label}</span></div><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>}


