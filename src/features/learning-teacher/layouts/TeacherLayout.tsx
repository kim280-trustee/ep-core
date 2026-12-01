import { BookOpen, BookOpenCheck, FileQuestion, FileText, Languages, LayoutDashboard, PlusCircle, GraduationCap, Sparkles, Bell, Target, CalendarDays, ClipboardCheck } from "lucide-react";
import { Navigate, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";
import { LearningPortalShell, type LearningPortalNavigationGroup } from "@/features/learning-shared/components/LearningPortalShell";
import { learningTeacherService } from "../services/learning-teacher.service";

export default function TeacherLayout() {
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  const teacherAccess = useQuery({
    queryKey: ["learning", "teacher-access", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id) && !loading,
    staleTime: 60_000,
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6" role="status" aria-live="polite">
        <div className="mx-auto h-24 max-w-7xl animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (teacherAccess.isPending) {
    return (
      <div className="min-h-screen bg-slate-50 p-6" role="status" aria-live="polite">
        <div className="mx-auto h-24 max-w-7xl animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (teacherAccess.isError || !teacherAccess.data?.length) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">
            {teacherAccess.isError ? "Teacher access could not be loaded" : "No active teaching classes"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {teacherAccess.isError
              ? "Your teacher membership was verified, but the class list could not be loaded. Please try again."
              : "Your account does not currently have an active teaching class. Contact your school administrator if this is unexpected."}
          </p>
          {teacherAccess.isError && (
            <button type="button" onClick={() => void teacherAccess.refetch()} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
              Try again
            </button>
          )}
        </section>
      </main>
    );
  }

  const primaryClassId = teacherAccess.data[0]?.classGroup.id;
  const classLinks = primaryClassId ? [
    { to: "/teacher/classes/" + primaryClassId, label: t("learning.classOverview") },
    { to: "/teacher/classes/" + primaryClassId + "/assignments/history", label: t("learning.assignmentHistory") },
    { to: "/teacher/classes/" + primaryClassId + "/parents", label: t("learning.parents") },
    { to: "/teacher/classes/" + primaryClassId + "/gradebook", label: t("learning.gradebook") },
    { to: "/teacher/classes/" + primaryClassId + "/gradebook/reports", label: t("learning.gradebookReports") },
    { to: "/teacher/classes/" + primaryClassId + "/gradebook/settings", label: t("learning.gradebookSettings") },
    { to: "/teacher/classes/" + primaryClassId + "/gamification", label: t("learning.classGamification") },
    { to: "/teacher/classes/" + primaryClassId + "/live-games", label: t("liveGames.navigation") },
  ] : [];

  const navigationGroups: LearningPortalNavigationGroup[] = [
    {
      items: [
        { to: "/teacher", label: t("learning.dashboard"), icon: LayoutDashboard, end: true },
      ],
    },
    {
      label: t("learning.teaching"),
      items: [
        { to: "/teacher/workload", label: t("teacherWorkload.title"), icon: ClipboardCheck },
        { to: "/teacher/leave", label: t("teacherLeave.title"), icon: CalendarDays },
        { to: "/teacher/content", label: t("learning.contentLibrary"), icon: FileText },
        { to: "/teacher/lesson-plans", label: t("learning.lessonPlanning"), icon: BookOpenCheck },
        { to: "/teacher/vocabulary", label: t("learning.vocabulary"), icon: Languages },
        { to: "/calendar", label: t("learning.schoolCalendar"), icon: CalendarDays },
        { to: "/teacher/vocabulary/assignments/new", label: t("learning.vocabularyAssignment"), icon: BookOpenCheck },
        { to: "/notifications", label: t("learning.notifications"), icon: Bell },
        { to: "/marketplace", label: t("learning.extraClasses"), icon: GraduationCap },
        { to: "/teacher/authoring", label: t("learning.authoring"), icon: BookOpen },
        { to: "/teacher/ai-assistant", label: t("learning.aiAssistant"), icon: Sparkles },
        { to: "/teacher/interventions", label: t("learning.studentSupport"), icon: Target },
        { to: "/teacher/question-bank", label: t("learning.questionBank"), icon: FileQuestion },
        { to: "/teacher/assessments", label: t("assessmentBuilder.title"), icon: ClipboardCheck },
        { to: "/teacher/live-games", label: t("liveGames.navigation"), icon: GraduationCap },
      ],
    },
    {
      label: t("learning.assignments"),
      items: [
        { to: "/teacher/assignments/new", label: t("learning.createAssignment"), icon: PlusCircle },
      ],
    },
    ...(classLinks.length ? [{ label: t("learning.academic"), items: classLinks }] : []),
    {
      label: t("learning.myClasses"),
      items: teacherAccess.data.slice(0, 8).map((item) => ({
        to: "/teacher/classes/" + item.classGroup.id,
        label: item.classGroup.name,
      })),
    },
  ];

  return (
    <LearningPortalShell
      portalTitle={t("learning.teacherWorkspace")}
      navigationLabel="Teacher portal navigation"
      navigationGroups={navigationGroups}
      headerExtras={<LearningLanguageSelector compact />}
    >
      <Outlet />
    </LearningPortalShell>
  );
}
