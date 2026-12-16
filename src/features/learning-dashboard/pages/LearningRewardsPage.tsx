import { useMemo } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Bell, BookOpen, CheckCircle2, Flame, Gift, ShieldCheck, Star, Trophy, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningActivityService } from "@/features/learning-activity";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningAssessmentService } from "@/features/learning-assessment";
import { learningMasteryService } from "@/features/learning-mastery";
import { learningEnrollmentService } from "@/features/learning-enrollment";
import { calculateLearningStreak, getVerifiedLearningActivityTimestamps, LEARNING_REWARD_LEVELS, learningRewardsService } from "@/features/learning-rewards";
import { useTranslation } from "@/core/i18n/useTranslation";

function localDayKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function getCurrentWeekStart(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

function isWithinCurrentWeek(timestamp: string, weekStart: Date, now = new Date()) {
  const occurredAt = new Date(timestamp);
  return occurredAt >= weekStart && occurredAt <= now;
}


type RewardBadge = {
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  icon: typeof Award;
};

export default function LearningRewardsPage() {
  const { t, language } = useTranslation();
  const levelName = (name: string) => t("studentUi.levelName_" + name.toLowerCase());
  const levelDescription = (name: string) => t("studentUi.levelDescription_" + name.toLowerCase());
  const { user } = useAuth();
  const studentId = user?.id ?? "";

  const queryClient = useQueryClient();
  const shopQuery = useQuery({
    queryKey: ["learning", "reward-shop", studentId],
    queryFn: async () => {
      const memberships = await learningEnrollmentService.listUserClasses(studentId);
      const classIds = [...new Set(memberships.filter(item => item.membershipType === "student").map(item => item.classGroupId))];
      const [items, redemptions, notifications, challengesByClass] = await Promise.all([
        learningRewardsService.listShopItems(classIds, true),
        learningRewardsService.listStudentRedemptions(studentId),
        learningRewardsService.listNotifications(studentId),
        Promise.all(classIds.map(classGroupId => learningRewardsService.listClassChallenges(classGroupId))),
      ]);
      return { items, redemptions, notifications, challenges: challengesByClass.flat() };
    },
    enabled: Boolean(studentId),
  });
  const leaderboardQuery = useQuery({
    queryKey: ["learning", "class-leaderboards", studentId],
    queryFn: async () => {
      const memberships = await learningEnrollmentService.listUserClasses(studentId);
      const classIds = [...new Set(memberships.filter(item => item.membershipType === "student").map(item => item.classGroupId))];
      const rows = await Promise.all(classIds.map(classGroupId => learningRewardsService.listClassLeaderboard(classGroupId)));
      return rows.flat();
    },
    enabled: Boolean(studentId),
  });
  const schoolCompetitionsQuery = useQuery({
    queryKey: ["learning", "school-competitions", studentId],
    queryFn: async () => {
      const memberships = await learningEnrollmentService.listUserClasses(studentId);
      const studentMemberships = memberships.filter(item => item.membershipType === "student");
      const organizationIds = [...new Set(studentMemberships.map(item => item.organizationId))];
      const grouped = await Promise.all(organizationIds.map(async organizationId => {
        const competitions = await learningRewardsService.listSchoolCompetitions(organizationId);
        const now = Date.now();
        const activeCompetitions = competitions.filter(item =>
          item.status === "active"
          && new Date(item.starts_at).getTime() <= now
          && new Date(item.ends_at).getTime() >= now
        );
        const classGroupIds = [...new Set(
          studentMemberships.filter(item => item.organizationId === organizationId).map(item => item.classGroupId)
        )];
        return Promise.all(activeCompetitions.map(async competition => ({
          competition,
          standings: await learningRewardsService.listSchoolCompetitionStandings(competition.id),
          classGroupIds,
        })));
      }));
      return grouped.flat();
    },
    enabled: Boolean(studentId),
  });
  const teamChallengesQuery = useQuery({
    queryKey: ["learning", "team-challenges", studentId],
    queryFn: async () => {
      const memberships = await learningEnrollmentService.listUserClasses(studentId);
      const studentMemberships = memberships.filter(item => item.membershipType === "student");
      const classGroupIds = [...new Set(studentMemberships.map(item => item.classGroupId))];
      const byClass = await Promise.all(classGroupIds.map(async classGroupId => {
        const challenges = await learningRewardsService.listTeamChallenges(classGroupId);
        const now = Date.now();
        const currentChallenges = challenges.filter(item =>
          item.status === "active"
          && new Date(item.starts_at).getTime() <= now
          && new Date(item.ends_at).getTime() >= now
        );
        return Promise.all(currentChallenges.map(async challenge => ({
          classGroupId,
          className: challenge.class_name,
          challenge,
          standings: await learningRewardsService.listTeamChallengeStandings(challenge.id),
        })));
      }));
      return byClass.flat();
    },
    enabled: Boolean(studentId),
  });
  const redeemMutation = useMutation({
    mutationFn: (itemId: string) => learningRewardsService.redeemReward(itemId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["learning", "reward-shop", studentId] }),
        queryClient.invalidateQueries({ queryKey: ["learning", "rewards", studentId] }),
      ]);
    },
  });
  const dailyGoalMutation = useMutation({
    mutationFn: (goal: number) => learningRewardsService.setStudentDailyXpGoal(goal),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["learning", "rewards", studentId] });
    },
  });
  const readNotificationMutation = useMutation({
    mutationFn: (notificationId: string) => learningRewardsService.markNotificationRead(notificationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["learning", "reward-shop", studentId] }),
  });

  const query = useQuery({
    queryKey: ["learning", "rewards", studentId],
    queryFn: async () => {
      const [assignments, progress, attempts, results, mastery, activity, verifiedContentCompletions, rewardLedger, dailyXpGoal] = await Promise.all([
        learningAssignmentsService.listStudentAssignments(studentId),
        learningAssignmentsService.listProgress(studentId),
        learningAssessmentService.listAttempts(studentId),
        learningAssessmentService.listResults(studentId),
        learningMasteryService.listStudentMastery(studentId),
        learningActivityService.listRecentEvents(studentId, 250),
        learningActivityService.listValidatedContentCompletions(studentId),
        learningRewardsService.listStudentLedger(studentId),
        learningRewardsService.getStudentDailyXpGoal(),
      ]);

      return { assignments, progress, attempts, results, mastery, activity, verifiedContentCompletions, rewardLedger, dailyXpGoal };
    },
    enabled: Boolean(studentId),
  });

  const rewards = useMemo(() => {
    if (!query.data) return null;
    const { assignments, progress, attempts, results, mastery, activity, verifiedContentCompletions, rewardLedger, dailyXpGoal } = query.data;
    const completedAssignmentIds = new Set(
      progress.filter((item) => item.status === "completed").map((item) => item.assignmentId),
    );
    const passedAssessmentIds = new Set(
      results
        .filter((result) => result.passed === true)
        .map((result) => attempts.find((attempt) => attempt.id === result.attemptId)?.assessmentId)
        .filter((assessmentId): assessmentId is string => Boolean(assessmentId)),
    );
    const masteredObjectives = mastery.filter((item) => item.state === "mastered").length;
    const rewardedAssignmentIds = new Set(rewardLedger.filter((entry) => entry.eventType === "assignment_completed").map((entry) => entry.sourceId));
    const rewardedAssessmentIds = new Set(rewardLedger.filter((entry) => entry.eventType === "assessment_passed").map((entry) => entry.sourceId));
    const rewardedObjectiveIds = new Set(rewardLedger.filter((entry) => entry.eventType === "objective_mastered").map((entry) => entry.sourceId));
    const hasThreeDayStreakMilestone = rewardLedger.some(
      (entry) => entry.eventType === "streak_milestone" && Number(entry.metadata.milestone_days) >= 3,
    );
    const hasSevenDayStreakMilestone = rewardLedger.some(
      (entry) => entry.eventType === "streak_milestone" && Number(entry.metadata.milestone_days) >= 7,
    );
    const hasFourteenDayStreakMilestone = rewardLedger.some(
      (entry) => entry.eventType === "streak_milestone" && Number(entry.metadata.milestone_days) >= 14,
    );
    const hasThirtyDayStreakMilestone = rewardLedger.some(
      (entry) => entry.eventType === "streak_milestone" && Number(entry.metadata.milestone_days) >= 30,
    );
    const xp = rewardLedger.reduce((total, entry) => total + entry.xpDelta, 0);
    const nextLevelIndex = LEARNING_REWARD_LEVELS.findIndex((level) => level.minXp > xp);
    const currentLevel = LEARNING_REWARD_LEVELS[nextLevelIndex === -1 ? LEARNING_REWARD_LEVELS.length - 1 : nextLevelIndex - 1];
    const nextLevel = LEARNING_REWARD_LEVELS[nextLevelIndex] ?? null;
    const levelProgress = nextLevel
      ? Math.min(100, Math.round(((xp - currentLevel.minXp) / (nextLevel.minXp - currentLevel.minXp)) * 100))
      : 100;
    const verifiedActivityTimestamps = getVerifiedLearningActivityTimestamps(verifiedContentCompletions, rewardLedger);
    const streak = calculateLearningStreak(verifiedActivityTimestamps);
    const now = new Date();
    const calendarEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    calendarEnd.setDate(calendarEnd.getDate() + (6 - calendarEnd.getDay()));
    const calendarStart = new Date(calendarEnd);
    calendarStart.setDate(calendarStart.getDate() - 34);
    const activityByDay = new Map<string, number>();
    activity.forEach((event) => {
      const dayKey = localDayKey(new Date(event.occurredAt));
      activityByDay.set(dayKey, (activityByDay.get(dayKey) ?? 0) + 1);
    });
    const activityCalendar = Array.from({ length: 35 }, (_, index) => {
      const date = new Date(calendarStart);
      date.setDate(calendarStart.getDate() + index);
      const key = localDayKey(date);
      return {
        key,
        date,
        count: activityByDay.get(key) ?? 0,
        isToday: key === localDayKey(now),
      };
    });
    const weekStart = getCurrentWeekStart(now);
    const thisWeeksRewards = rewardLedger.filter((entry) => isWithinCurrentWeek(entry.occurredAt, weekStart, now));
    const previousWeekStart = new Date(weekStart);
    previousWeekStart.setDate(previousWeekStart.getDate() - 7);
    const previousWeeksRewards = rewardLedger.filter((entry) => {
      const occurredAt = new Date(entry.occurredAt);
      return occurredAt >= previousWeekStart && occurredAt < weekStart;
    });
    const xpByDay = new Map<string, number>();
    const xpByWeek = new Map<string, number>();
    rewardLedger.forEach((entry) => {
      const occurredAt = new Date(entry.occurredAt);
      const dayKey = localDayKey(occurredAt);
      xpByDay.set(dayKey, (xpByDay.get(dayKey) ?? 0) + entry.xpDelta);
      const weekStartForEntry = new Date(occurredAt.getFullYear(), occurredAt.getMonth(), occurredAt.getDate());
      weekStartForEntry.setDate(weekStartForEntry.getDate() - ((weekStartForEntry.getDay() + 6) % 7));
      const weekKey = localDayKey(weekStartForEntry);
      xpByWeek.set(weekKey, (xpByWeek.get(weekKey) ?? 0) + entry.xpDelta);
    });
    const todayXp = xpByDay.get(localDayKey(now)) ?? 0;
    const bestXpDay = [...xpByDay.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const bestXpWeek = [...xpByWeek.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const weeklyXp = thisWeeksRewards.reduce((total, entry) => total + entry.xpDelta, 0);
    const previousWeekXp = previousWeeksRewards.reduce((total, entry) => total + entry.xpDelta, 0);
    const weeklyXpChange = weeklyXp - previousWeekXp;
    const weeklyCompletedAssignments = new Set(
      thisWeeksRewards
        .filter((entry) => entry.eventType === "assignment_completed")
        .map((entry) => entry.sourceId),
    ).size;
    const weeklyPassedAssessments = new Set(
      results
        .filter((result) => result.passed === true && isWithinCurrentWeek(result.evaluatedAt, weekStart, now))
        .map((result) => attempts.find((attempt) => attempt.id === result.attemptId)?.assessmentId)
        .filter((assessmentId): assessmentId is string => Boolean(assessmentId)),
    ).size;
    const weeklyPracticeDays = new Set(
      verifiedActivityTimestamps
        .filter((timestamp) => isWithinCurrentWeek(timestamp, weekStart, now))
        .map((timestamp) => localDayKey(new Date(timestamp))),
    ).size;
    const completedWeeklyQuestCodes = new Set(
      thisWeeksRewards
        .filter((entry) => entry.eventType === "weekly_quest_completed")
        .map((entry) => entry.metadata.quest_code)
        .filter((questCode): questCode is string => typeof questCode === "string" && questCode.length > 0),
    );
    const questCodesByWeek = new Map<string, Set<string>>();
    rewardLedger
      .filter((entry) => entry.eventType === "weekly_quest_completed")
      .forEach((entry) => {
        const questCode = entry.metadata.quest_code;
        const weekStartValue = entry.metadata.week_start;
        if (typeof questCode !== "string" || typeof weekStartValue !== "string") return;
        const codes = questCodesByWeek.get(weekStartValue) ?? new Set<string>();
        codes.add(questCode);
        questCodesByWeek.set(weekStartValue, codes);
      });
    const weeklyChampionUnlocked = [...questCodesByWeek.values()].some((codes) => codes.size >= 3);
    const weeklyQuests = [
      {
        title: t("studentUi.questFinishTwoAssignments"),
        description: t("studentUi.questFinishTwoAssignmentsDescription"),
        progress: weeklyCompletedAssignments,
        target: 2,
        reward: "+25 XP",
      },
      {
        title: t("studentUi.questPassAssessment"),
        description: t("studentUi.questPassAssessmentDescription"),
        progress: weeklyPassedAssessments,
        target: 1,
        reward: "+25 XP",
      },
      {
        title: t("studentUi.questLearnThreeDays"),
        description: t("studentUi.questLearnThreeDaysDescription"),
        progress: weeklyPracticeDays,
        target: 3,
        reward: "+25 XP",
      },
    ];
    const badges: RewardBadge[] = [
      {
        title: t("studentUi.badgeFirstSteps"),
        description: t("studentUi.badgeFirstStepsDescription"),
        unlocked: rewardedAssignmentIds.size >= 1,
        progress: rewardedAssignmentIds.size,
        target: 1,
        icon: BookOpen,
      },
      {
        title: t("studentUi.badgeAssessmentAce"),
        description: t("studentUi.badgeAssessmentAceDescription"),
        unlocked: rewardedAssessmentIds.size >= 1,
        progress: rewardedAssessmentIds.size,
        target: 1,
        icon: Star,
      },
      {
        title: t("studentUi.badgeThreeDayStreak"),
        description: t("studentUi.badgeThreeDayStreakDescription"),
        unlocked: hasThreeDayStreakMilestone,
        progress: Math.max(streak, hasThreeDayStreakMilestone ? 3 : 0),
        target: 3,
        icon: Flame,
      },
      {
        title: t("studentUi.badgeMasteryBuilder"),
        description: t("studentUi.badgeMasteryBuilderDescription"),
        unlocked: rewardedObjectiveIds.size >= 3,
        progress: rewardedObjectiveIds.size,
        target: 3,
        icon: ShieldCheck,
      },
      {
        title: t("studentUi.badgeDedicatedLearner"),
        description: t("studentUi.badgeDedicatedLearnerDescription"),
        unlocked: rewardedAssignmentIds.size >= 5,
        progress: rewardedAssignmentIds.size,
        target: 5,
        icon: Trophy,
      },
      {
        title: t("studentUi.badgeWeeklyChampion"),
        description: t("studentUi.badgeWeeklyChampionDescription"),
        unlocked: weeklyChampionUnlocked,
        progress: Math.max(completedWeeklyQuestCodes.size, weeklyChampionUnlocked ? 3 : 0),
        target: 3,
        icon: Trophy,
      },
      {
        title: t("studentUi.badgeRisingStar"),
        description: t("studentUi.badgeRisingStarDescription"),
        unlocked: rewardedAssignmentIds.size >= 10,
        progress: rewardedAssignmentIds.size,
        target: 10,
        icon: BookOpen,
      },
      {
        title: t("studentUi.badgeQuizChampion"),
        description: t("studentUi.badgeQuizChampionDescription"),
        unlocked: rewardedAssessmentIds.size >= 5,
        progress: rewardedAssessmentIds.size,
        target: 5,
        icon: Star,
      },
      {
        title: t("studentUi.badgeMasteryExpert"),
        description: t("studentUi.badgeMasteryExpertDescription"),
        unlocked: rewardedObjectiveIds.size >= 10,
        progress: rewardedObjectiveIds.size,
        target: 10,
        icon: ShieldCheck,
      },
      {
        title: t("studentUi.badgeWeekWarrior"),
        description: t("studentUi.badgeWeekWarriorDescription"),
        unlocked: hasSevenDayStreakMilestone,
        progress: Math.max(streak, hasSevenDayStreakMilestone ? 7 : 0),
        target: 7,
        icon: Flame,
      },
      {
        title: t("studentUi.badgeFortnightFocus"),
        description: t("studentUi.badgeFortnightFocusDescription"),
        unlocked: hasFourteenDayStreakMilestone,
        progress: Math.max(streak, hasFourteenDayStreakMilestone ? 14 : 0),
        target: 14,
        icon: Flame,
      },
      {
        title: t("studentUi.badgeMonthlyMaster"),
        description: t("studentUi.badgeMonthlyMasterDescription"),
        unlocked: hasThirtyDayStreakMilestone,
        progress: Math.max(streak, hasThirtyDayStreakMilestone ? 30 : 0),
        target: 30,
        icon: Flame,
      },
    ];
    return {
      xp,
      currentLevel,
      nextLevel,
      levelProgress,
      streak,
      weeklyXp,
      todayXp,
      dailyXpGoal,
      bestXpDay,
      bestXpWeek,
      previousWeekXp,
      weeklyXpChange,
      activityCalendar,
      weeklyQuests,
      completedCount: completedAssignmentIds.size,
      passedCount: passedAssessmentIds.size,
      masteredObjectives,
      badges,
      availableAssignments: assignments.length,
      unlockedCount: badges.filter((badge) => badge.unlocked).length,
      recentActivityCount: activity.length,
      rewardEventCount: rewardLedger.length,
      recentRewards: rewardLedger.slice(0, 5),
    };
  }, [query.data, t]);

  if (!user) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6">{t("studentUi.rewardsSignIn")}</div>;
  }

  if (query.isPending) {
    return <div className="space-y-4"><div className="h-36 animate-pulse rounded-2xl bg-slate-200" /><div className="h-56 animate-pulse rounded-2xl bg-slate-200" /></div>;
  }

  if (query.isError || !rewards) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
        <p className="font-semibold">{t("studentUi.rewardsLoadError")}</p>
        <p className="mt-1 text-sm">{t("studentUi.rewardsLoadHelp")}</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 rounded-lg bg-white px-3 py-2 text-sm font-medium shadow-sm">{t("studentUi.tryAgain")}</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-slate-500">{t("studentUi.studentLearning")}</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{t("studentUi.rewardsTitle")}</h1>
        <p className="mt-2 text-sm text-slate-500">{t("studentUi.rewardsIntro")}</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric icon={<Zap size={20} />} label={t("studentUi.learningXp")} value={String(rewards.xp)} detail={t("studentUi.earnedFromEvidence")} />
        <Metric icon={<Star size={20} />} label={t("studentUi.xpThisWeek")} value={String(rewards.weeklyXp)} detail={`${rewards.weeklyXpChange >= 0 ? "+" : ""}${rewards.weeklyXpChange} XP ${t("studentUi.comparedWithLastWeek")}`} />
        <Metric icon={<Flame size={20} />} label={t("studentUi.learningStreak")} value={`${rewards.streak} ${rewards.streak === 1 ? "day" : "days"}`} detail={t("studentUi.consecutiveActivityDays")} />
        <Metric icon={<Trophy size={20} />} label={t("studentUi.badgesUnlocked")} value={`${rewards.unlockedCount} / ${rewards.badges.length}`} detail={t("studentUi.achievementsEarned")} />
      </section>

      <section aria-labelledby="daily-goal-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="daily-goal-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.todaysLearningGoal")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("studentUi.dailyGoalHelp")}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${rewards.todayXp >= rewards.dailyXpGoal ? "bg-emerald-100 text-emerald-800" : "bg-indigo-50 text-indigo-700"}`}>
            {rewards.todayXp >= rewards.dailyXpGoal ? t("studentUi.goalReached") : t("studentUi.dailyTarget")}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={t("studentUi.chooseDailyXpGoal")}>
          <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("studentUi.dailyTarget")}</span>
          {[20, 40, 60, 80].map((goal) => (
            <button
              key={goal}
              type="button"
              onClick={() => dailyGoalMutation.mutate(goal)}
              disabled={dailyGoalMutation.isPending || rewards.dailyXpGoal === goal}
              aria-pressed={rewards.dailyXpGoal === goal}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70 ${rewards.dailyXpGoal === goal ? "bg-indigo-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {goal} XP
            </button>
          ))}
        </div>
        {dailyGoalMutation.isError && <p role="alert" className="mt-2 text-sm text-red-700">{dailyGoalMutation.error instanceof Error ? dailyGoalMutation.error.message : t("studentUi.dailyGoalSaveError")}</p>}
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={t("studentUi.dailyXpGoalProgress")} aria-valuemin={0} aria-valuemax={rewards.dailyXpGoal} aria-valuenow={Math.min(rewards.todayXp, rewards.dailyXpGoal)}>
          <div className={`h-full rounded-full transition-[width] ${rewards.todayXp >= rewards.dailyXpGoal ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${Math.min(100, Math.round((rewards.todayXp / rewards.dailyXpGoal) * 100))}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-slate-600">
          <span>{rewards.todayXp} / {rewards.dailyXpGoal} {t("studentUi.xpEarnedToday")}</span>
          <span>{rewards.todayXp >= rewards.dailyXpGoal ? t("studentUi.keepStreakGoing") : `${rewards.dailyXpGoal - rewards.todayXp} XP ${t("studentUi.toGo")}`}</span>
        </div>
      </section>

      <section aria-labelledby="personal-bests-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div>
          <h2 id="personal-bests-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.personalBests")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("studentUi.personalBestsHelp")}</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-amber-50 p-4">
            <p className="text-sm font-medium text-amber-900">{t("studentUi.bestXpDay")}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{rewards.bestXpDay ? `+${rewards.bestXpDay[1]} XP` : "0 XP"}</p>
            <p className="mt-1 text-sm text-slate-600">{rewards.bestXpDay ? new Date(`${rewards.bestXpDay[0]}T12:00:00`).toLocaleDateString(language === "th" ? "th-TH" : "en-US", { year: "numeric", month: "short", day: "numeric" }) : t("studentUi.earnXpToSetRecord")}</p>
          </div>
          <div className="rounded-xl bg-indigo-50 p-4">
            <p className="text-sm font-medium text-indigo-900">{t("studentUi.bestXpWeek")}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{rewards.bestXpWeek ? `+${rewards.bestXpWeek[1]} XP` : "0 XP"}</p>
            <p className="mt-1 text-sm text-slate-600">{rewards.bestXpWeek ? t("studentUi.weekStarting") + " " + new Date(`${rewards.bestXpWeek[0]}T12:00:00`).toLocaleDateString() : t("studentUi.weeklyRecordWillAppear")}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="learning-activity-calendar-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="learning-activity-calendar-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.yourLearningActivity")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("studentUi.learningActivityCalendarHelp")}</p>
          </div>
          <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">{rewards.streak} {t("studentUi.dayCurrentStreak")}</span>
        </div>
        <div className="mt-5 grid grid-cols-7 gap-2" role="group" aria-label={t("studentUi.activityCalendarFiveWeeks")}>
          {[t("studentUi.weekdaySun"), t("studentUi.weekdayMon"), t("studentUi.weekdayTue"), t("studentUi.weekdayWed"), t("studentUi.weekdayThu"), t("studentUi.weekdayFri"), t("studentUi.weekdaySat")].map((day) => (
            <span key={day} className="text-center text-xs font-medium text-slate-500">{day}</span>
          ))}
          {rewards.activityCalendar.map((day) => {
            const intensity = day.count === 0 ? "bg-slate-100" : day.count === 1 ? "bg-emerald-200" : day.count <= 3 ? "bg-emerald-400" : "bg-emerald-700";
            return (
              <div
                key={day.key}
                title={`${day.date.toLocaleDateString(language === "th" ? "th-TH" : "en-US", { weekday: "long", month: "short", day: "numeric" })}: ${day.count} ${day.count === 1 ? t("studentUi.recordedActivity") : t("studentUi.recordedActivities")}`}
                aria-label={`${day.date.toLocaleDateString(language === "th" ? "th-TH" : "en-US", { weekday: "long", month: "long", day: "numeric" })}: ${day.count} ${day.count === 1 ? t("studentUi.recordedActivity") : t("studentUi.recordedActivities")}`}
                className={`flex aspect-square min-h-8 items-center justify-center rounded-lg border text-xs ${intensity} ${day.isToday ? "border-slate-900 ring-2 ring-slate-300" : "border-transparent"} ${day.count > 0 && day.count <= 3 ? "text-emerald-950" : day.count > 3 ? "text-white" : "text-slate-500"}`}
              >
                {day.date.getDate()}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{t("studentUi.activityCalendarHelp")}</p>
          <div className="flex items-center gap-1.5 text-xs text-slate-500" aria-label={t("studentUi.activityIntensityLegend")}>
            <span>{t("studentUi.less")}</span>
            <span className="h-3 w-3 rounded-sm bg-slate-100" />
            <span className="h-3 w-3 rounded-sm bg-emerald-200" />
            <span className="h-3 w-3 rounded-sm bg-emerald-400" />
            <span className="h-3 w-3 rounded-sm bg-emerald-700" />
            <span>{t("studentUi.more")}</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="learning-level-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-500">{t("studentUi.currentLevel")}</p>
            <h2 id="learning-level-heading" className="mt-1 text-xl font-bold text-slate-900">{levelName(rewards.currentLevel.name)}</h2>
            <p className="mt-1 text-sm text-slate-600">{levelDescription(rewards.currentLevel.name)}</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-900">{rewards.xp} XP</span>
        </div>
        {rewards.nextLevel ? (
          <div className="mt-5">
            <div
              role="progressbar"
              aria-label={t("studentUi.progressToNextLevel") + " " + rewards.nextLevel.name}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={rewards.levelProgress}
              className="h-3 overflow-hidden rounded-full bg-slate-100"
            >
              <div className="h-full rounded-full bg-amber-500 transition-[width]" style={{ width: `${rewards.levelProgress}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-slate-600">
              <span>{rewards.levelProgress}% {t("studentUi.toNextLevel")}</span>
              <span>{rewards.nextLevel.minXp - rewards.xp} XP {t("studentUi.toLevel")} {levelName(rewards.nextLevel.name)}</span>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm font-medium text-slate-700">{t("studentUi.highestLevelReached")}</p>
        )}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-800">{t("studentUi.levelJourney")}</h3>
          <p className="mt-1 text-xs text-slate-500">{t("studentUi.levelJourneyHelp")}</p>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {LEARNING_REWARD_LEVELS.map((level) => {
              const reached = rewards.xp >= level.minXp;
              const current = rewards.currentLevel.name === level.name;
              return (
                <li key={level.name} className={`rounded-xl border p-3 ${current ? "border-amber-300 bg-amber-50" : reached ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-slate-50"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{levelName(level.name)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${current ? "bg-amber-100 text-amber-900" : reached ? "bg-emerald-100 text-emerald-800" : "bg-white text-slate-500"}`}>
                      {current ? t("studentUi.current") : reached ? t("studentUi.reached") : t("studentUi.locked")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{level.minXp.toLocaleString()} {t("studentUi.xpRequired")}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section aria-labelledby="weekly-quests-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="weekly-quests-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.weeklyQuests")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("studentUi.weeklyQuestsHelp")}</p>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{t("studentUi.weeklyChallenge")}</span>
        </div>
        <div className="mt-5 grid gap-3 lg:grid-cols-3">
          {rewards.weeklyQuests.map((quest) => {
            const progress = Math.min(quest.progress, quest.target);
            const percent = Math.round((progress / quest.target) * 100);
            const complete = progress >= quest.target;
            return (
              <article key={quest.title} className={`rounded-xl border p-4 ${complete ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{quest.title}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${complete ? "bg-emerald-100 text-emerald-800" : "bg-white text-slate-600"}`}>
                    {complete ? t("studentUi.complete") : t("studentUi.inProgress")}
                  </span>
                </div>
                <p className="mt-2 min-h-10 text-sm text-slate-600">{quest.description}</p>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className={`h-full rounded-full transition-[width] ${complete ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${percent}%` }} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{progress} / {quest.target}</span>
                  <span>{quest.reward}</span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-amber-50 p-3 text-amber-700"><Award size={22} /></span>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t("studentUi.achievementCollection")}</h2>
            <p className="text-sm text-slate-500">{t("studentUi.badgeUnlockHelp")}</p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {rewards.badges.map((badge) => {
            const Icon = badge.icon;
            const progress = Math.min(badge.progress, badge.target);
            const progressPercent = Math.round((progress / badge.target) * 100);
            return (
              <article key={badge.title} className={`flex items-start gap-3 rounded-xl border p-4 ${badge.unlocked ? "border-amber-200 bg-amber-50/60" : "border-slate-200 bg-slate-50"}`}>
                <span className={`rounded-xl p-2 ${badge.unlocked ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-500"}`}><Icon size={21} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{badge.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge.unlocked ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-600"}`}>{badge.unlocked ? t("studentUi.unlocked") : t("studentUi.locked")}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{badge.description}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${badge.title} ${t("studentUi.progress")}`} aria-valuemin={0} aria-valuemax={badge.target} aria-valuenow={progress}>
                    <div className={`h-full rounded-full ${badge.unlocked ? "bg-amber-500" : "bg-indigo-500"}`} style={{ width: `${progressPercent}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{badge.unlocked ? t("studentUi.goalCompleted") : `${progress} ${t("studentUi.of")} ${badge.target} ${t("studentUi.towardThisBadge")}`}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="reward-notifications-heading" className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 sm:p-6">
        <div className="flex items-center gap-2"><Bell size={20} className="text-indigo-700"/><h2 id="reward-notifications-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.rewardCelebrations")}</h2></div>
        <p className="mt-1 text-sm text-slate-600">{t("studentUi.rewardCelebrationsHelp")}</p>
        {shopQuery.isPending ? <p className="mt-3 text-sm text-slate-500">{t("studentUi.loadingNotifications")}</p> : shopQuery.isError ? <p className="mt-3 text-sm text-red-700">{t("studentUi.notificationsLoadError")}</p> : !(shopQuery.data?.notifications ?? []).some(item => !item.read_at) ? <p className="mt-3 text-sm text-slate-500">{t("studentUi.allCaughtUp")}</p> : <ul className="mt-3 space-y-2">{(shopQuery.data?.notifications ?? []).filter(item => !item.read_at).slice(0,5).map(item => <li key={item.id} className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-white p-3"><span className="rounded-lg bg-indigo-100 p-2 text-indigo-700"><Award size={17}/></span><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{item.title}</p><p className="mt-1 text-sm text-slate-600">{item.message}</p><p className="mt-1 text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</p></div><button type="button" onClick={() => readNotificationMutation.mutate(item.id)} disabled={readNotificationMutation.isPending} aria-label={t("studentUi.markNotificationRead") + ": " + item.title} className="shrink-0 rounded-lg border px-2 py-1 text-xs font-semibold text-slate-600 disabled:opacity-50">{t("studentUi.read")}</button></li>)}</ul>}
      </section>

      <section aria-labelledby="class-challenges-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Trophy size={20} className="text-indigo-700"/><h2 id="class-challenges-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.classChallenges")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("studentUi.classChallengesHelp")}</p>
        {shopQuery.isPending ? <p className="mt-3 text-sm text-slate-500">{t("studentUi.loadingChallenges")}</p> : shopQuery.isError ? <p className="mt-3 text-sm text-red-700">{t("studentUi.challengesLoadError")}</p> : (() => {
          const now = new Date().getTime();
          const activeChallenges = (shopQuery.data?.challenges ?? []).filter(challenge =>
            challenge.status === "active"
            && new Date(challenge.starts_at).getTime() <= now
            && new Date(challenge.ends_at).getTime() >= now
          );
          return activeChallenges.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{activeChallenges.map(challenge => {
            const matchingRewards = query.data?.rewardLedger.filter(entry => entry.eventType === "challenge_completed" && entry.sourceId === challenge.id) ?? [];
            const completed = matchingRewards.length > 0;
            const evidence = (query.data?.rewardLedger ?? []).filter(entry => entry.classGroupId === challenge.class_group_id && entry.organizationId === challenge.organization_id && entry.occurredAt >= challenge.starts_at && entry.occurredAt <= challenge.ends_at);
            const progress = challenge.target_type === "assignments_completed" ? new Set(evidence.filter(entry => entry.eventType === "assignment_completed").map(entry => entry.sourceId)).size : evidence.filter(entry => entry.eventType !== "challenge_completed").reduce((sum, entry) => sum + entry.xpDelta, 0);
            const bounded = Math.min(progress, challenge.target_value);
            const percent = Math.round((bounded / challenge.target_value) * 100);
            return <article key={challenge.id} className={"rounded-xl border p-4 " + (completed ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-slate-50")}><div className="flex items-start justify-between gap-2"><h3 className="font-semibold text-slate-900">{challenge.title}</h3><span className="shrink-0 rounded-full bg-white px-2 py-1 text-xs font-semibold text-indigo-700">+{challenge.bonus_xp} XP</span></div><p className="mt-2 text-sm text-slate-600">{challenge.description || (challenge.target_value + " " + (challenge.target_type === "assignments_completed" ? t("studentUi.completedAssignments") : t("studentUi.xpEarned")))}</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={challenge.title + " " + t("studentUi.progress")} aria-valuemin={0} aria-valuemax={challenge.target_value} aria-valuenow={bounded}><div className={"h-full rounded-full " + (completed ? "bg-emerald-500" : "bg-indigo-500")} style={{width:percent+"%"}}/></div><div className="mt-2 flex justify-between gap-2 text-xs text-slate-500"><span>{completed ? t("studentUi.completed") : bounded + " / " + challenge.target_value}</span><span>{t("studentUi.ends")} {new Date(challenge.ends_at).toLocaleDateString()}</span></div></article>;
          })}</div> : <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("studentUi.noActiveClassChallenges")}</p>;
        })()}
      </section>

      <section aria-labelledby="team-challenges-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Users size={20} className="text-indigo-700"/><h2 id="team-challenges-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.teamChallenges")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("studentUi.teamChallengesHelp")}</p>
        {teamChallengesQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("studentUi.loadingTeamChallenges")}</p> : teamChallengesQuery.isError ? <p className="mt-4 text-sm text-red-700">{t("studentUi.teamChallengesLoadError")}</p> : !(teamChallengesQuery.data ?? []).length ? <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("studentUi.noTeamChallengeYet")}</p> : <div className="mt-4 space-y-4">
          {(teamChallengesQuery.data ?? []).map(({className, challenge, standings}) => {
            const visible = standings.slice(0, 5);
            const ownTeam = standings.find(row => row.is_current_user_team);
            if (ownTeam && !visible.some(row => row.team_id === ownTeam.team_id)) visible.push(ownTeam);
            return <article key={challenge.id} className="overflow-hidden rounded-xl border border-slate-200">
              <div className="bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{className}</p>
                <h3 className="mt-1 font-semibold text-slate-900">{challenge.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{challenge.description || t("studentUi.classTeamChallenge")}</p>
                <p className="mt-1 text-xs text-slate-500">{t("studentUi.target")}: {challenge.target_value} {challenge.target_type === "xp_earned" ? t("studentUi.xpPerTeam") : t("studentUi.completedAssignmentsPerTeam")} · +{challenge.bonus_xp} XP {t("studentUi.xpForContributors")} · {t("studentUi.ends")} {new Date(challenge.ends_at).toLocaleDateString()}</p>
              </div>
              {visible.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">{t("studentUi.rank")}</th><th className="px-4 py-3">{t("studentUi.team")}</th><th className="px-4 py-3">{t("studentUi.progress")}</th><th className="px-4 py-3">{t("studentUi.status")}</th></tr></thead><tbody className="divide-y divide-slate-100">{visible.map(row=><tr key={row.team_id} className={row.is_current_user_team ? "bg-indigo-50/70" : ""}><td className="px-4 py-3 font-semibold tabular-nums">#{row.rank}</td><td className="px-4 py-3 font-medium text-slate-900">{row.team_name}{row.is_current_user_team ? " · " + t("studentUi.yourTeam") : ""}</td><td className="min-w-40 px-4 py-3"><div className="text-xs text-slate-600">{row.progress_value} / {row.target_value} ({row.progress_percent}%)</div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{width:row.progress_percent+"%"}}/></div></td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${row.has_met_target ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.has_met_target ? t("studentUi.targetReached") : t("studentUi.inProgress")}</span></td></tr>)}</tbody></table></div> : <p className="p-4 text-sm text-slate-500">{t("studentUi.teacherSettingUpTeams")}</p>}
            </article>;
          })}
        </div>}
      </section>

      <section aria-labelledby="school-competitions-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Trophy size={20} className="text-indigo-700"/><h2 id="school-competitions-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.schoolWideCompetitions")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("studentUi.schoolCompetitionsHelp")}</p>
        {schoolCompetitionsQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("studentUi.loadingSchoolCompetitions")}</p> : schoolCompetitionsQuery.isError ? <p className="mt-4 text-sm text-red-700">{t("studentUi.schoolCompetitionsLoadError")}</p> : !(schoolCompetitionsQuery.data ?? []).length ? <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("studentUi.noSchoolCompetitions")}</p> : <div className="mt-4 space-y-4">
          {(schoolCompetitionsQuery.data ?? []).map(({competition, standings, classGroupIds}) => {
            const visible = standings.slice(0, 5);
            const ownClasses = standings.filter(row => classGroupIds.includes(row.class_group_id));
            for (const ownClass of ownClasses) {
              if (!visible.some(row => row.class_group_id === ownClass.class_group_id)) visible.push(ownClass);
            }
            return <article key={competition.id} className="overflow-hidden rounded-xl border border-slate-200">
              <div className="bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-900">{competition.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{competition.description || t("studentUi.schoolWideLearningChallenge")}</p>
                <p className="mt-1 text-xs text-slate-500">{t("studentUi.target")}: {competition.target_value} {competition.target_type === "xp_earned" ? t("studentUi.xpPerClass") : t("studentUi.completedAssignmentsPerClass")} · +{competition.bonus_xp} XP {t("studentUi.xpForContributors")} · {t("studentUi.ends")} {new Date(competition.ends_at).toLocaleDateString()}</p>
              </div>
              {visible.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">{t("studentUi.rank")}</th><th className="px-4 py-3">{t("studentUi.class")}</th><th className="px-4 py-3">{t("studentUi.progress")}</th><th className="px-4 py-3">{t("studentUi.status")}</th></tr></thead><tbody className="divide-y divide-slate-100">{visible.map(row => {
                const isOwnClass = classGroupIds.includes(row.class_group_id);
                return <tr key={row.class_group_id} className={isOwnClass ? "bg-indigo-50/70" : ""}>
                  <td className="px-4 py-3 font-semibold tabular-nums">#{row.rank}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{row.class_name}{isOwnClass ? " · " + t("studentUi.yourClass") : ""}</td>
                  <td className="min-w-40 px-4 py-3"><div className="text-xs text-slate-600">{row.progress_value} / {row.target_value} ({row.progress_percent}%)</div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{width:row.progress_percent+"%"}}/></div></td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${row.has_met_target ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{row.has_met_target ? t("studentUi.targetReached") : t("studentUi.inProgress")}</span></td>
                </tr>;
              })}</tbody></table></div> : <p className="p-4 text-sm text-slate-500">{t("studentUi.standingsWillAppear")}</p>}
            </article>;
          })}
        </div>}
      </section>

      <section aria-labelledby="class-leaderboard-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Trophy size={20} className="text-indigo-700"/><h2 id="class-leaderboard-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.classXpStandings")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("studentUi.classXpStandingsHelp")}</p>
        <p className="mt-2 text-xs text-slate-500">{t("studentUi.classXpScope")}</p>
        {leaderboardQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("studentUi.loadingClassStandings")}</p> : leaderboardQuery.isError ? <p className="mt-4 text-sm text-red-700">{t("studentUi.classStandingsLoadError")}</p> : (() => {
          const allRows = leaderboardQuery.data ?? [];
          const classIds = [...new Set(allRows.map(row => row.class_group_id))];
          return classIds.length ? <div className="mt-4 grid gap-4 lg:grid-cols-2">{classIds.map(classId => {
            const rows = allRows.filter(row => row.class_group_id === classId);
            const visible = rows.slice(0, 5);
            const own = rows.find(row => row.is_current_user);
            if (own && !visible.some(row => row.is_current_user)) visible.push(own);
            return <section key={classId} className="rounded-xl border border-slate-200 p-4" aria-label={rows[0]?.class_name + " " + t("studentUi.classXpStandings")}>
              <h3 className="font-semibold text-slate-900">{rows[0]?.class_name ?? t("studentUi.yourClass")}</h3>
              <ol className="mt-3 space-y-2">
                {visible.map((row, index) => <li key={row.rank + "-" + index} className={"flex items-center gap-3 rounded-lg px-3 py-2 " + (row.is_current_user ? "bg-indigo-50 ring-1 ring-indigo-200" : "bg-slate-50")}>
                  <span className="w-7 text-sm font-bold tabular-nums text-slate-500">#{row.rank}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{row.display_name}{row.is_current_user ? " (" + t("studentUi.you") + ")" : ""}</span>
                  <span className="text-sm font-semibold tabular-nums text-indigo-700">{row.xp_total} XP</span>
                </li>)}
              </ol>
            </section>;
          })}</div> : <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("studentUi.classStandingsHidden")}</p>;
        })()}
      </section>

      <section aria-labelledby="reward-shop-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><Gift size={20}/><h2 id="reward-shop-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.classRewardShop")}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{t("studentUi.classRewardShopHelp")}</p>
        {redeemMutation.isError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{redeemMutation.error instanceof Error ? redeemMutation.error.message : t("studentUi.rewardRequestFailed")}</p>}
        {shopQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("studentUi.loadingClassRewards")}</p> : shopQuery.isError ? <p className="mt-4 text-sm text-red-700">{t("studentUi.rewardShopLoadError")}</p> : !(shopQuery.data?.items ?? []).some(item => item.status === "active") ? <p className="mt-4 rounded-xl border border-dashed p-5 text-sm text-slate-500">{t("studentUi.noClassRewardsYet")}</p> : <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{shopQuery.data.items.filter(item => item.status === "active").map(item => {
          const classXp = query.data?.rewardLedger.filter(entry => entry.organizationId === item.organization_id).reduce((sum, entry) => sum + entry.xpDelta, 0) ?? 0;
          const committed = shopQuery.data?.redemptions.filter(entry => entry.organization_id === item.organization_id && entry.status !== "rejected").reduce((sum, entry) => sum + entry.cost_xp, 0) ?? 0;
          const balance = Math.max(0, classXp - committed);
          const stockAvailable = item.quantity_remaining === null || item.quantity_remaining > 0;
          return <article key={item.id} className="flex flex-col rounded-xl border border-slate-200 p-4"><div className="flex items-start justify-between gap-2"><h3 className="font-semibold text-slate-900">{item.name}</h3><span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800">{item.cost_xp} XP</span></div><p className="mt-2 flex-1 text-sm text-slate-600">{item.description || t("studentUi.rewardOfferedByTeacher")}</p><p className="mt-3 text-xs text-slate-500">{t("studentUi.yourSchoolBalance")}: {balance} XP {item.quantity_remaining !== null ? "· " + item.quantity_remaining + " " + t("studentUi.left") : ""}</p><button type="button" onClick={() => redeemMutation.mutate(item.id)} disabled={redeemMutation.isPending || balance < item.cost_xp || !stockAvailable} className="mt-3 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">{!stockAvailable ? t("studentUi.outOfStock") : balance < item.cost_xp ? t("studentUi.keepEarningXp") : t("studentUi.requestReward")}</button></article>;
        })}</div>}
        {(shopQuery.data?.redemptions ?? []).length > 0 && <div className="mt-5 border-t pt-4"><h3 className="font-semibold text-slate-900">{t("studentUi.yourRewardRequests")}</h3><ul className="mt-2 divide-y">{shopQuery.data?.redemptions.slice(0,6).map(entry => { const item = shopQuery.data?.items.find(candidate => candidate.id === entry.item_id); return <li key={entry.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span>{item?.name ?? t("studentUi.reward")} · {entry.cost_xp} XP</span><span className={"rounded-full px-2 py-1 text-xs font-semibold capitalize " + (entry.status === "fulfilled" ? "bg-emerald-50 text-emerald-700" : entry.status === "rejected" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800")}>{entry.status === "fulfilled" ? t("studentUi.fulfilled") : entry.status === "rejected" ? t("studentUi.rejected") : t("studentUi.pending")}</span></li>; })}</ul></div>}
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 size={15}/> {t("studentUi.xpDeductionSecurity")}</div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-900">{t("studentUi.howXpEarned")}</h2>
        <div className="mt-4 divide-y divide-slate-100">
          <RewardRule title={t("studentUi.assignmentCompleted")} points="+20 XP" detail={t("studentUi.assignmentCompletedDetail")} />
          <RewardRule title={t("studentUi.assessmentPassed")} points="+15 XP" detail={t("studentUi.assessmentPassedDetail")} />
          <RewardRule title={t("studentUi.objectiveMastered")} points="+10 XP" detail={t("studentUi.objectiveMasteredDetail")} />
          <RewardRule title={t("studentUi.weeklyQuestCompleted")} points="+25 XP" detail={t("studentUi.weeklyQuestCompletedDetail")} />
          <RewardRule title={t("studentUi.threeDayStreak")} points="+20 XP" detail={t("studentUi.threeDayStreakDetail")} />
          <RewardRule title={t("studentUi.sevenDayStreak")} points="+50 XP" detail={t("studentUi.sevenDayStreakDetail")} />
          <RewardRule title={t("studentUi.fourteenDayStreak")} points="+100 XP" detail={t("studentUi.fourteenDayStreakDetail")} />
          <RewardRule title={t("studentUi.thirtyDayStreak")} points="+200 XP" detail={t("studentUi.thirtyDayStreakDetail")} />
          <RewardRule title={t("studentUi.classChallengeCompleted")} points="5–100 XP" detail={t("studentUi.classChallengeCompletedDetail")} />
          <RewardRule title={t("studentUi.teamChallengeCompleted")} points="5–100 XP" detail={t("studentUi.teamChallengeCompletedDetail")} />
          <RewardRule title={t("studentUi.schoolCompetitionCompleted")} points="5–100 XP" detail={t("studentUi.schoolCompetitionCompletedDetail")} />
        </div>
        <p className="mt-4 text-xs text-slate-500">{t("studentUi.xpLedgerHelp")}</p>
      </section>

      <section aria-labelledby="recent-xp-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="recent-xp-heading" className="text-lg font-semibold text-slate-900">{t("studentUi.recentXpActivity")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("studentUi.recentXpActivityHelp")}</p>
          </div>
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{rewards.rewardEventCount} {t("studentUi.totalEvents")}</span>
        </div>
        {rewards.recentRewards.length ? (
          <ul className="mt-4 divide-y divide-slate-100">
            {rewards.recentRewards.map((entry) => {
              const assignment = entry.eventType === "assignment_completed";
              const mastery = entry.eventType === "objective_mastered";
              const weeklyQuest = entry.eventType === "weekly_quest_completed";
              const streakMilestone = entry.eventType === "streak_milestone";
              const challenge = entry.eventType === "challenge_completed";
              return (
                <li key={entry.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className={`rounded-xl p-2 ${assignment ? "bg-sky-50 text-sky-700" : mastery ? "bg-emerald-50 text-emerald-700" : weeklyQuest ? "bg-violet-50 text-violet-700" : streakMilestone ? "bg-rose-50 text-rose-700" : challenge ? "bg-indigo-50 text-indigo-700" : "bg-amber-50 text-amber-700"}`}>
                    {assignment ? <BookOpen size={18} aria-hidden="true" /> : mastery ? <ShieldCheck size={18} aria-hidden="true" /> : weeklyQuest ? <Award size={18} aria-hidden="true" /> : streakMilestone ? <Flame size={18} aria-hidden="true" /> : challenge ? <Trophy size={18} aria-hidden="true" /> : <Star size={18} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{assignment ? t("studentUi.assignmentCompletedEvent") : mastery ? t("studentUi.objectiveMasteredEvent") : weeklyQuest ? t("studentUi.weeklyQuestCompletedEvent") : streakMilestone ? `${Number(entry.metadata.milestone_days) || 0} ${t("studentUi.dayStreakMilestone")}` : challenge ? t("studentUi.classChallengeCompletedEvent") : t("studentUi.assessmentPassedEvent")}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {new Date(entry.occurredAt).toLocaleDateString(language === "th" ? "th-TH" : "en-US", { year: "numeric", month: "short", day: "numeric" })}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-emerald-700">+{entry.xpDelta} XP</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{t("studentUi.xpActivityEmpty")}</p>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <SummaryCard label={t("studentUi.assignmentsCompleted")} value={String(rewards.completedCount)} detail={`${t("studentUi.of")} ${rewards.availableAssignments} ${t("studentUi.availableAssignments")}`} />
        <SummaryCard label={t("studentUi.assessmentsPassed")} value={String(rewards.passedCount)} detail={t("studentUi.distinctAssessmentsPassed")} />
        <SummaryCard label={t("studentUi.objectivesMastered")} value={String(rewards.masteredObjectives)} detail={t("studentUi.currentMasteryRecords")} />
        <SummaryCard label={t("studentUi.recentLearningEvents")} value={String(rewards.recentActivityCount)} detail={t("studentUi.recentEventsLoaded")} />
      </section>

      <div className="flex flex-wrap gap-3">
        <Link to="/learning/progress" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t("studentUi.viewLearningProgress")}</Link>
        <Link to="/learning/assignments" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">{t("studentUi.continueLearning")}</Link>
      </div>
    </div>
  );
}

function Metric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2 text-slate-500">{icon}<span className="text-sm font-medium">{label}</span></div><p className="mt-3 text-3xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;
}

function RewardRule({ title, points, detail }: { title: string; points: string; detail: string }) {
  return <div className="flex items-start justify-between gap-4 py-3 first:pt-0"><div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 text-sm text-slate-500">{detail}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-700">{points}</span></div>;
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;
}
