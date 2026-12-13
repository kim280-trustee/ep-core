import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, RefreshCw, Sparkles, Target, Trophy } from "lucide-react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningActivityService } from "@/features/learning-activity";
import { learningAssessmentService } from "@/features/learning-assessment";
import { learningRewardsService } from "@/features/learning-rewards";
import type { LearningBadgeCode } from "@/features/learning-rewards";
import type { LearningActivityEvent } from "@/features/learning-activity";

type Achievement = {
  id: LearningBadgeCode;
  title: string;
  description: string;
  progress: number;
  goal: number;
  awardedAt: string | null;
};

function localDayKey(value: string | Date): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isValidatedCompletion(event: LearningActivityEvent): boolean {
  return event.activityType === "content_viewed"
    && event.metadata["completion"] === "completed"
    && event.metadata["source"] === "validated_completion_rpc"
    && Boolean(event.contentItemId);
}

async function getAchievementSummary(studentUserId: string) {
  const [events, attempts, results, awards] = await Promise.all([
    learningActivityService.listValidatedContentCompletions(studentUserId),
    learningAssessmentService.listAttempts(studentUserId),
    learningAssessmentService.listResults(studentUserId),
    learningRewardsService.syncStudentBadgeAwards(),
  ]);

  const completions = events.filter(isValidatedCompletion);
  const lessonIds = new Set(completions.map((event) => event.contentItemId!).filter(Boolean));
  const resultByAttempt = new Map(results.map((result) => [result.attemptId, result]));
  const evaluatedAttempts = attempts.filter((attempt) =>
    attempt.status === "evaluated" && resultByAttempt.has(attempt.id),
  );
  const assessmentIds = new Set(evaluatedAttempts.map((attempt) => attempt.assessmentId));
  const evidenceCount = lessonIds.size + assessmentIds.size;
  const badgeProgress: Omit<Achievement, "awardedAt">[] = [
    { id: "first_steps", title: "First Steps", description: "Complete your first lesson or evaluated assessment.", progress: Math.min(evidenceCount, 1), goal: 1 },
    { id: "content_explorer", title: "Content Explorer", description: "Complete three different lessons.", progress: Math.min(lessonIds.size, 3), goal: 3 },
    { id: "assessment_achiever", title: "Assessment Achiever", description: "Finish three different evaluated assessments.", progress: Math.min(assessmentIds.size, 3), goal: 3 },
    { id: "learning_champion", title: "Learning Champion", description: "Build a record of ten distinct learning completions.", progress: Math.min(evidenceCount, 10), goal: 10 },
  ];
  const awardsByCode = new Map(awards.map((award) => [award.badgeCode, award]));
  const badges: Achievement[] = badgeProgress.map((badge) => {
    const award = awardsByCode.get(badge.id);
    return {
      ...badge,
      progress: award ? badge.goal : badge.progress,
      awardedAt: award?.awardedAt ?? null,
    };
  });

  const today = localDayKey(new Date());
  const todaysLessons = new Set(completions
    .filter((event) => localDayKey(event.occurredAt) === today)
    .map((event) => event.contentItemId!)
    .filter(Boolean));
  const todaysAssessments = new Set(evaluatedAttempts
    .filter((attempt) => localDayKey(resultByAttempt.get(attempt.id)!.evaluatedAt) === today)
    .map((attempt) => attempt.assessmentId));

  return {
    badges,
    todayActivities: todaysLessons.size + todaysAssessments.size,
    dailyGoal: 3,
  };
}

export default function StudentLearningAchievements() {
  const { user } = useAuth();
  const { language } = useTranslation();
  const th = language === "th";
  const query = useQuery({
    queryKey: ["learning", "student-achievements", user?.id],
    queryFn: () => getAchievementSummary(user!.id),
    enabled: Boolean(user?.id),
  });

  if (!user || query.isPending) return null;

  if (query.isError) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-white p-5" role="alert">
        <p className="font-semibold text-slate-900">{th ? "ไม่สามารถโหลดความสำเร็จในการเรียนรู้ได้" : "Learning achievements could not be loaded."}</p>
        <p className="mt-1 text-sm text-slate-600">{th ? "กิจกรรมการเรียนรู้ของคุณยังใช้งานได้ แต่อาจต้องปรับปรุงฐานข้อมูลประวัติเหรียญตรา" : "Your learning activity is still available. Badge history may need a database update."}</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold">
          <RefreshCw size={15} /> Try again
        </button>
      </section>
    );
  }

  const { badges, todayActivities, dailyGoal } = query.data;
  const earned = badges.filter((badge) => Boolean(badge.awardedAt)).length;
  const questProgress = Math.min(todayActivities, dailyGoal);

  return (
    <section aria-labelledby="student-achievements-heading" className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-violet-700"><Sparkles size={16} /> {th ? "หมุดหมายการเรียนรู้" : "Learning milestones"}</p>
          <h2 id="student-achievements-heading" className="mt-1 text-xl font-bold text-slate-900">{th ? "ความสำเร็จของคุณ" : "Your achievements"}</h2>
          <p className="mt-1 text-sm text-slate-600">{th ? "เหรียญตราที่ได้รับจะบันทึกจากการเรียนบทเรียนที่เสร็จสมบูรณ์และผลการประเมินที่ตรวจสอบแล้ว" : "Earned badges are saved against verified lesson completions and evaluated assessment results."}</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-sm font-bold text-violet-800"><Award size={16} /> {earned}/{badges.length} {th ? "ได้รับแล้ว" : "earned"}</span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {badges.map((badge, index) => {
          const isEarned = Boolean(badge.awardedAt);
          const Icon = index === 0 ? Sparkles : index === 1 ? CheckCircle2 : index === 2 ? Target : Trophy;
          return (
            <article key={badge.id} className={`rounded-xl border p-4 ${isEarned ? "border-emerald-200 bg-emerald-50/70" : "border-slate-200 bg-slate-50"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded-lg p-2 ${isEarned ? "bg-white text-emerald-700" : "bg-white text-slate-500"}`}><Icon size={18} /></span>
                {isEarned && <span className="text-xs font-bold text-emerald-700">{th ? "ได้รับแล้ว" : "Earned"}</span>}
              </div>
              <h3 className="mt-3 font-bold text-slate-900">{th ? ({ first_steps: "ก้าวแรก", content_explorer: "นักสำรวจเนื้อหา", assessment_achiever: "ผู้พิชิตแบบประเมิน", learning_champion: "แชมป์การเรียนรู้" } as Record<string,string>)[badge.id] : badge.title}</h3>
              <p className="mt-1 min-h-10 text-xs leading-5 text-slate-600">{th ? ({ first_steps: "เรียนบทเรียนแรกหรือทำแบบประเมินที่ได้รับการตรวจแล้วให้เสร็จ", content_explorer: "เรียนบทเรียนที่แตกต่างกันให้ครบสามบท", assessment_achiever: "ทำแบบประเมินที่แตกต่างกันให้ครบสามรายการ", learning_champion: "สะสมผลงานการเรียนรู้ที่แตกต่างกันให้ครบสิบรายการ" } as Record<string,string>)[badge.id] : badge.description}</p>
              {isEarned && badge.awardedAt && <p className="mt-2 text-xs text-emerald-800">{th ? "ได้รับเมื่อ " : "Awarded "}{new Intl.DateTimeFormat(th ? "th-TH" : "en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(badge.awardedAt))}</p>}
              <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-600"><span>{th ? "ความคืบหน้า" : "Progress"}</span><span>{badge.progress}/{badge.goal}</span></div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full ${isEarned ? "bg-emerald-500" : "bg-violet-500"}`} style={{ width: `${Math.min(100, badge.progress / badge.goal * 100)}%` }} /></div>
            </article>
          );
        })}
      </div>

      <div className="mt-5 rounded-xl bg-violet-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-semibold text-slate-900">{th ? "ภารกิจการเรียนรู้ประจำวัน" : "Daily learning quest"}</p><p className="mt-1 text-sm text-slate-600">{th ? "เรียนบทเรียนที่แตกต่างกันหรือทำแบบประเมินที่ตรวจแล้วให้ครบสามรายการในวันนี้" : "Complete three distinct lessons or evaluated assessments today."}</p></div>
          <span className="text-sm font-bold text-violet-800">{questProgress}/{dailyGoal}</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-violet-500" style={{ width: `${questProgress / dailyGoal * 100}%` }} /></div>
        {questProgress >= dailyGoal && <p className="mt-2 text-sm font-semibold text-emerald-700">{th ? "ทำภารกิจประจำวันสำเร็จแล้ว" : "Daily quest completed."}</p>}
      </div>
    </section>
  );
}
